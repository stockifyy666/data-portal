import { NextResponse }          from 'next/server'
import { withCache, cacheGet, cacheSet, TTL_SECONDS } from '@/lib/redis/cache'

// Live / per-user data: always run on request, never prerender at build time
export const dynamic = 'force-dynamic'

// ── IMF DataMapper helper ─────────────────────────────────────────────────────
// Fast, no-auth, returns annual data for Pakistan.
// Response: { values: { [indicator]: { PAK: { "2023": 4.6, "2022": 6.1, ... } } } }
async function fetchIMF(
  indicator: string,
  scale: (v: number) => number = v => v,
): Promise<{ value: number; change: number; date: string }> {
  const url = `https://www.imf.org/external/datamapper/api/v1/${indicator}/PAK`
  const res = await fetch(url, {
    next: { revalidate: 0 },
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) throw new Error(`IMF ${indicator} HTTP ${res.status}`)
  const json = await res.json()
  const yearMap: Record<string, number> = json?.values?.[indicator]?.PAK ?? {}
  const currentYear = new Date().getFullYear()
  const entries = Object.entries(yearMap)
    .filter(([y, v]) => Number(y) <= currentYear - 1 && v !== null && v !== undefined && !isNaN(Number(v)))
    .sort(([a], [b]) => Number(b) - Number(a))  // newest first, past years only
  if (!entries.length) throw new Error(`IMF no data for ${indicator}`)
  const [latestYear, latestRaw] = entries[0]
  const prevRaw = entries[1]?.[1]
  const val = +scale(Number(latestRaw)).toFixed(3)
  // Annual IMF data: don't compute % change of a rate — it's misleading (e.g. inflation 23%→4.5% shows -80%)
  return { value: val, change: 0, date: latestYear }
}

async function fetchUsdPkr(): Promise<{ value: number; change: number }> {
  // open.er-api.com — free, no API key, updates hourly
  const res = await fetch('https://open.er-api.com/v6/latest/USD', {
    next: { revalidate: 0 },
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`exchange-rate API ${res.status}`)
  const json = await res.json()
  const rate: number = json?.rates?.PKR
  if (!rate) throw new Error('PKR rate missing from response')

  // Approximate 24h change — the free tier doesn't give previous close
  // so we fetch yesterday's snapshot from the same API
  let change = 0
  try {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const ymd = yesterday.toISOString().slice(0, 10)
    const prev = await fetch(`https://open.er-api.com/v6/history/USD/${ymd}`, {
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(6000),
    })
    if (prev.ok) {
      const pj = await prev.json()
      const prevRate: number = pj?.rates?.PKR
      if (prevRate) change = +((((rate - prevRate) / prevRate) * 100).toFixed(2))
    }
  } catch { /* change stays 0 */ }

  return { value: +rate.toFixed(2), change }
}

async function fetchYahooFuture(ticker: string): Promise<{ value: number; change: number }> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`
  const res = await fetch(url, {
    next: { revalidate: 0 },
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`Yahoo Finance ${ticker} ${res.status}`)
  const json   = await res.json()
  const meta   = json?.chart?.result?.[0]?.meta
  const closes: number[] = json?.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? []
  const current = meta?.regularMarketPrice ?? closes[closes.length - 1]
  const prev    = closes.filter(Boolean).slice(-2)[0] ?? current
  if (!current) throw new Error(`${ticker} price missing`)
  const change = prev ? +((((current - prev) / prev) * 100).toFixed(2)) : 0
  return { value: +current.toFixed(2), change }
}

// ── World Bank helper (backup for indicators IMF doesn't cover) ───────────────
async function fetchWorldBank(
  indicator: string,
  scale: (v: number) => number = v => v,
): Promise<{ value: number; change: number; date: string }> {
  // mrnev=2 = 2 most-recent NON-EMPTY values (skips null years)
  const url = `https://api.worldbank.org/v2/country/PK/indicator/${indicator}?format=json&mrnev=2`
  const res = await fetch(url, {
    next: { revalidate: 0 },
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) throw new Error(`World Bank ${indicator} HTTP ${res.status}`)
  const json = await res.json()
  if (!Array.isArray(json) || !Array.isArray(json[1])) {
    throw new Error(`World Bank unexpected response for ${indicator}`)
  }
  const rows: Array<{ value: number | null; date: string }> = json[1]
  const valid = rows.filter(r => r.value !== null && r.value !== undefined)
  if (!valid.length) throw new Error(`World Bank no data for ${indicator}`)
  const [latest, previous] = valid
  const val    = +scale(latest.value!).toFixed(3)
  const prevVal = previous ? scale(previous.value!) : val
  const change  = prevVal !== 0 ? +((((val - prevVal) / Math.abs(prevVal)) * 100).toFixed(2)) : 0
  return { value: val, change, date: latest.date }
}

// ── Annual indicator with fallbacks ───────────────────────────────────────────
// IMF DataMapper now answers 403 to our servers, so: IMF → World Bank → last good value.
// A total failure is remembered for 30 min so each page view doesn't retry both sources.
type Annual = { value: number; change: number; date: string; stale?: boolean }
// Thrown during the 30-min pause: already logged when it failed, so not logged again
class Paused extends Error {}
async function annual(key: string, imf: string, wb: string, wbScale: (v: number) => number = v => v): Promise<Annual> {
  const lastKey = `${key}:last`, failKey = `${key}:fail`
  const last = await cacheGet<Annual>(lastKey)
  if (await cacheGet<number>(failKey)) {
    if (last) return { ...last, stale: true }
    throw new Paused(`${key}: sources unavailable (retrying later)`)
  }
  let v: Annual
  try {
    v = await fetchIMF(imf)
  } catch (e1) {
    try {
      // Rates: a % change of a % is misleading, same as the IMF path
      // World Bank often answers a one-off 502 / slow response: try once more after a pause
      const wbOnce = () => fetchWorldBank(wb, wbScale)
      const r = await wbOnce().catch(async () => { await new Promise(res => setTimeout(res, 1500)); return wbOnce() })
      v = { ...r, change: 0 }
    } catch (e2) {
      await cacheSet(failKey, 1, 30 * 60)
      const msg = `${e1 instanceof Error ? e1.message : e1}; ${e2 instanceof Error ? e2.message : e2}`
      if (last) { console.warn(`[macro API] ${key}: using last good value (${msg})`); return { ...last, stale: true } }
      throw new Error(msg)
    }
  }
  await cacheSet(lastKey, v, 120 * 24 * 60 * 60)   // keep ~4 months as the fallback
  return v
}

export async function GET() {
  const TTL    = TTL_SECONDS.MARKET_STATUS
  const TTL_1D = 86400

  // All 6 annual indicators from IMF DataMapper (no World Bank dependency — WB is unreliable in this env)
  // IMF WEO codes for Pakistan:
  //   NGDP_RPCH  = Real GDP growth rate (%)
  //   PCPIPCH    = CPI Inflation (annual average %)
  //   BCA        = Current account balance (USD billions)
  //   FIDR       = Financial institutions deposit rate (% — closest IMF proxy to SBP policy rate)
  //   RA         = Reserve assets, total incl gold (USD billions)
  //   BM_TRF     = Net secondary income / personal transfers (USD billions) — remittances proxy

  const [usdPkr, brent, wti, gdpGrowth, inflation, currentAcct, gold] =
    await Promise.allSettled([
      withCache('macro:usdpkr', TTL, fetchUsdPkr),
      withCache('macro:brent',  TTL, () => fetchYahooFuture('BZ=F')),
      withCache('macro:wti',    TTL, () => fetchYahooFuture('CL=F')),
      // IMF code → World Bank code (current account: WB is in USD, IMF in USD billions)
      withCache('macro:imf2:gdp',         TTL_1D, () => annual('macro:annual:gdp',         'NGDP_RPCH', 'NY.GDP.MKTP.KD.ZG')),
      withCache('macro:imf2:inflation',   TTL_1D, () => annual('macro:annual:inflation',   'PCPIPCH',   'FP.CPI.TOTL.ZG')),
      withCache('macro:imf2:currentacct', TTL_1D, () => annual('macro:annual:currentacct', 'BCA',       'BN.CAB.XOKA.CD', v => v / 1e9)),
      withCache('macro:gold',   TTL, () => fetchYahooFuture('GC=F')),   // gold, USD per troy ounce
    ])

  function val<T>(r: PromiseSettledResult<T>, label: string): T | null {
    if (r.status === 'fulfilled') return r.value
    if (r.reason instanceof Paused) return null
    console.error(`[macro API] ${label}:`, r.reason instanceof Error ? r.reason.message : r.reason)
    return null
  }

  return NextResponse.json({
    usdPkr:      val(usdPkr,      'usdPkr'),
    brent:       val(brent,       'brent'),
    wti:         val(wti,         'wti'),
    gdpGrowth:   val(gdpGrowth,   'gdpGrowth'),
    inflation:   val(inflation,   'inflation'),
    currentAcct: val(currentAcct, 'currentAcct'),
    gold:        val(gold,        'gold'),
    policyRate:  null,
    ncpi:        null,
    spi:         null,
    csGdp:       null,
    fetchedAt:   new Date().toISOString(),
  })
}

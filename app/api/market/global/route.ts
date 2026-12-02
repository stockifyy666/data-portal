// International markets ticker: metals, crypto, oil and FX from Yahoo Finance.
//   GET /api/market/global → { items: [{ key, label, price, change, changePct, prefix, dp }] }
// One shared Redis entry refreshed at most once a minute, so Yahoo is hit
// ~11 times/min at peak regardless of how many users are online.
// Not Capital Stake data — no API quota is used.

import { NextResponse } from 'next/server'
import { withCache } from '@/lib/redis/cache'

export const dynamic = 'force-dynamic'

const MARKETS = [
  { key: 'gold',    label: 'GOLD',     ticker: 'GC=F',     prefix: '$', dp: 2 },
  { key: 'silver',  label: 'SILVER',   ticker: 'SI=F',     prefix: '$', dp: 2 },
  { key: 'btc',     label: 'BITCOIN',  ticker: 'BTC-USD',  prefix: '$', dp: 0 },
  { key: 'eth',     label: 'ETHEREUM', ticker: 'ETH-USD',  prefix: '$', dp: 2 },
  { key: 'sol',     label: 'SOLANA',   ticker: 'SOL-USD',  prefix: '$', dp: 2 },
  { key: 'wti',     label: 'WTI',      ticker: 'CL=F',     prefix: '$', dp: 2 },
  { key: 'brent',   label: 'BRENT',    ticker: 'BZ=F',     prefix: '$', dp: 2 },
  { key: 'usdpkr',  label: 'USD/PKR',  ticker: 'USDPKR=X', prefix: '',  dp: 2 },
  { key: 'eurpkr',  label: 'EUR/PKR',  ticker: 'EURPKR=X', prefix: '',  dp: 2 },
  { key: 'eurusd',  label: 'EUR/USD',  ticker: 'EURUSD=X', prefix: '',  dp: 4 },
] as const

type Item = { key: string; label: string; price: number; change: number; changePct: number; prefix: string; dp: number }

async function quote(m: typeof MARKETS[number]): Promise<Item> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(m.ticker)}?interval=1d&range=1d`
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error(`${m.ticker} ${res.status}`)
  const json   = await res.json()
  const r      = json?.chart?.result?.[0]
  const price  = r?.meta?.regularMarketPrice as number | undefined
  if (!price) throw new Error(`${m.ticker} price missing`)
  // With range=1d, chartPreviousClose is the previous session's close (Yahoo's multi-day
  // history for PKR pairs is unreliable, so we don't derive it from daily bars).
  const prev   = (r?.meta?.chartPreviousClose ?? r?.meta?.previousClose ?? price) as number
  const change = price - prev
  return { key: m.key, label: m.label, price, change, changePct: prev ? change / prev : 0, prefix: m.prefix, dp: m.dp }
}

// Coal: no free live/delayed feed exists (exchange data is paid), so we show the
// monthly Australian Newcastle benchmark (IMF via FRED, free, no key), cached 12 h.
// Change = vs the previous month. Label carries the month so it isn't read as live.
async function coal(): Promise<Item | null> {
  try {
    return await withCache('global:coal:v1', 12 * 3600, async () => {
      const res = await fetch('https://fred.stlouisfed.org/graph/fredgraph.csv?id=PCOALAUUSDM&cosd=2024-01-01', {
        cache: 'no-store', headers: { 'User-Agent': 'curl/8' }, signal: AbortSignal.timeout(10000),
      })
      if (!res.ok) throw new Error(`FRED ${res.status}`)
      const rows = (await res.text()).trim().split(/\r?\n/).slice(1)
        .map(l => l.split(',')).filter(([, v]) => v && v !== '.' && !isNaN(+v))
      if (rows.length < 2) throw new Error('FRED coal: not enough data')
      const [d, v] = rows[rows.length - 1], [, pv] = rows[rows.length - 2]
      const price = +v, prev = +pv, change = price - prev
      const mon = new Date(d + 'T00:00:00Z').toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }).toUpperCase()
      return { key: 'coal', label: `COAL (${mon})`, price, change, changePct: prev ? change / prev : 0, prefix: '$', dp: 2 }
    })
  } catch { return null }
}

export async function GET() {
  try {
    const coalP = coal()   // runs alongside the Yahoo fetch
    const items = await withCache('global:ticker:v5', 60, async () => {
      const res = await Promise.allSettled(MARKETS.map(quote))
      const ok  = res.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []))
      if (!ok.length) throw new Error('No international prices available')
      return ok
    })
    const c = await coalP
    // Build a new list — never mutate the cached array (it's reused across requests,
    // which is what made COAL appear twice)
    const out = items.filter(x => x.key !== 'coal')
    if (c) {
      const i = out.findIndex(x => x.key === 'brent')
      out.splice(i >= 0 ? i + 1 : out.length, 0, c)
    }
    return NextResponse.json({ items: out }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return NextResponse.json({ items: [], error: 'Global prices temporarily unavailable' }, { status: 502 })
  }
}

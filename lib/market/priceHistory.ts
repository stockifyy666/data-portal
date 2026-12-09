// Daily price history for stocks and indices, kept in Supabase (migration 018).
//
//   1. First request for a symbol: ONE Capital Stake call (/3.0/market/eod) fetches the
//      full daily history and stores it. Every later request reads Supabase only.
//   2. /api/sync/price-history merges each trading day's close after the market closes
//      (from the quotes and tickers feeds the app already has: ~0–2 Capital Stake calls a day).
//   3. If a symbol is several days behind (the job didn't run), it is topped up with one
//      EOD call, at most every 12 hours.
//   4. Today's live price is added on top from the cached quotes/tickers (never stored
//      until the day is final), so the chart is current during market hours.
// Server only.

import { createServiceClient }    from '@/lib/supabase/service'
import { csUatGet }               from '@/lib/capitalstake/client'
import { CS_ENDPOINTS }           from '@/lib/capitalstake/endpoints'
import { cacheGet, CACHE_KEYS }   from '@/lib/redis/cache'
import { trackChartAPICall }      from '@/lib/utils/rateLimit'
import type { RawQuote }          from '@/types/capitalstake'

export type DailyClose = { d: string; c: number }   // d = YYYY-MM-DD (PKT)
export type DayRow = { symbol: string; d: string; open: number | null; high: number | null; low: number | null; close: number; volume: number | null }

const PKT_MS = 5 * 3600 * 1000
const TOPUP_AFTER_DAYS = 4            // calendar days behind before an EOD top-up
const TOPUP_COOLDOWN_MS = 12 * 3600 * 1000

/** Today's date in PKT, YYYY-MM-DD */
export const todayPKT = (at = Date.now()) => new Date(at + PKT_MS).toISOString().slice(0, 10)

/** True once today's session is over (or there is no session today), so today's close is final */
export function todayIsFinal(at = Date.now()): boolean {
  const p = new Date(at + PKT_MS)
  const day = p.getUTCDay(), mins = p.getUTCHours() * 60 + p.getUTCMinutes()
  if (day === 0 || day === 6) return true
  return mins >= (day === 5 ? 16 * 60 + 45 : 15 * 60 + 45)
}

/** PKT trading day of one candle, whatever time field the API used */
function candleDate(r: Record<string, unknown>): string | null {
  const t = r.time ?? r.t ?? r.timestamp ?? r.date
  if (typeof t === 'number' && Number.isFinite(t)) return new Date((t < 1e12 ? t * 1000 : t) + PKT_MS).toISOString().slice(0, 10)
  if (typeof t === 'string' && /^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10)
  return null
}
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : null }

/** Full daily history from Capital Stake, final days only (one row per day) */
export async function fetchEod(symbol: string): Promise<DayRow[]> {
  const url = CS_ENDPOINTS.CHART_EOD(symbol)
  await trackChartAPICall(url)
  const res = await csUatGet<{ status: string; data: unknown[] }>(url)
  const today = todayPKT(), final = todayIsFinal()
  const days = new Map<string, DayRow>()
  for (const x of Array.isArray(res?.data) ? res.data : []) {
    if (!x || typeof x !== 'object') continue
    const r = x as Record<string, unknown>
    const d = candleDate(r), close = num(r.close ?? r.c)
    if (!d || close == null || close <= 0) continue
    if (d > today || (d === today && !final)) continue          // today's candle is still moving
    days.set(d, { symbol, d, open: num(r.open ?? r.o), high: num(r.high ?? r.h), low: num(r.low ?? r.l), close, volume: num(r.volume ?? r.v) })
  }
  return [...days.values()].sort((a, b) => a.d.localeCompare(b.d))
}

/** Upsert day rows in chunks and move the symbol's last_date forward */
export async function saveRows(rows: DayRow[], opts: { backfill?: boolean } = {}) {
  if (!rows.length) return
  const sb = createServiceClient()
  for (let i = 0; i < rows.length; i += 1000) {
    const { error } = await sb.from('price_history').upsert(rows.slice(i, i + 1000), { onConflict: 'symbol,d' })
    if (error) throw new Error(`price_history upsert: ${error.message}`)
  }
  const bySym = new Map<string, { first: string; last: string }>()
  for (const r of rows) {
    const m = bySym.get(r.symbol)
    if (!m) bySym.set(r.symbol, { first: r.d, last: r.d })
    else { if (r.d < m.first) m.first = r.d; if (r.d > m.last) m.last = r.d }
  }
  const now = new Date().toISOString()
  const { data: existing } = await sb.from('price_history_symbols').select('symbol, first_date, last_date').in('symbol', [...bySym.keys()])
  const prev = new Map((existing ?? []).map(e => [e.symbol as string, e as { first_date: string | null; last_date: string | null }]))
  const meta = [...bySym.entries()].map(([symbol, m]) => {
    const p = prev.get(symbol)
    return {
      symbol, checked_at: now,
      first_date: p?.first_date && p.first_date < m.first ? p.first_date : m.first,
      last_date:  p?.last_date  && p.last_date  > m.last  ? p.last_date  : m.last,
      ...(opts.backfill ? { backfilled_at: now } : {}),
    }
  })
  const { error } = await sb.from('price_history_symbols').upsert(meta, { onConflict: 'symbol' })
  if (error) throw new Error(`price_history_symbols upsert: ${error.message}`)
}

/** Read every stored close for a symbol, oldest first (PostgREST pages at 1,000 rows) */
async function readCloses(symbol: string): Promise<DailyClose[]> {
  const sb = createServiceClient()
  const out: DailyClose[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('price_history').select('d, close')
      .eq('symbol', symbol).order('d', { ascending: true }).range(from, from + 999)
    if (error) throw new Error(`price_history read: ${error.message}`)
    for (const r of data ?? []) out.push({ d: String(r.d), c: Number(r.close) })
    if (!data || data.length < 1000) break
  }
  return out
}

// One backfill per symbol at a time, even if many people open it at once
const inflight = new Map<string, Promise<void>>()
function once(symbol: string, job: () => Promise<void>) {
  const running = inflight.get(symbol)
  if (running) return running
  const p = job().finally(() => inflight.delete(symbol))
  inflight.set(symbol, p)
  return p
}

/** Make sure the symbol's history is stored and not days behind */
async function ensureStored(symbol: string) {
  const sb = createServiceClient()
  const { data: meta, error } = await sb.from('price_history_symbols')
    .select('last_date, checked_at').eq('symbol', symbol).maybeSingle()
  if (error) throw new Error(`price_history_symbols read: ${error.message}`)

  if (!meta) {
    await once(symbol, async () => {
      const rows = await fetchEod(symbol)
      if (!rows.length) throw new Error(`no EOD history for ${symbol}`)
      await saveRows(rows, { backfill: true })
    })
    return
  }

  const behindDays = meta.last_date ? (Date.parse(todayPKT()) - Date.parse(String(meta.last_date))) / 86_400_000 : Infinity
  const cooled = Date.now() - Date.parse(String(meta.checked_at)) > TOPUP_COOLDOWN_MS
  if (behindDays >= TOPUP_AFTER_DAYS && cooled) {
    await once(symbol, async () => {
      const last = String(meta.last_date ?? '')
      const rows = (await fetchEod(symbol)).filter(r => r.d > last)
      if (rows.length) await saveRows(rows)
      else await sb.from('price_history_symbols').update({ checked_at: new Date().toISOString() }).eq('symbol', symbol)
    }).catch(err => console.warn('[priceHistory] top-up failed', symbol, err instanceof Error ? err.message : err))
  }
}

const INDEX_CODES = new Set(['KSE100', 'KSE30', 'KMI30', 'ALLSHR', 'KMIALLSHR'])
type Ticker = { m: string; s: string; c: number; o?: number; h?: number; l?: number; v?: number }

/** Today's live value from the caches the app already fills (no Capital Stake call) */
async function liveToday(symbol: string): Promise<number | null> {
  if (INDEX_CODES.has(symbol)) {
    const wd = new Date(Date.now() + PKT_MS).getUTCDay()
    if (wd === 0 || wd === 6) return null                       // tickers keep Friday's value over the weekend
    const t = (await cacheGet<Ticker[]>(CACHE_KEYS.tickers()))?.find(x => x.m === 'IDX' && x.s === symbol)
    return t && t.c > 0 ? t.c : null
  }
  const q = (await cacheGet<RawQuote[]>(CACHE_KEYS.allQuotesUAT()))?.find(x => x.symbol === symbol)
  return q && q.close > 0 && String(q.date ?? '').startsWith(todayPKT()) ? q.close : null
}

/** Daily closes for a stock or index: stored history plus today's live point */
export async function getCloses(symbol: string): Promise<DailyClose[]> {
  const sym = symbol.toUpperCase()
  await ensureStored(sym)
  const closes = await readCloses(sym)
  const today = todayPKT()
  if (closes.length && closes[closes.length - 1].d < today) {
    const live = await liveToday(sym)
    if (live != null) closes.push({ d: today, c: live })
  }
  return closes
}

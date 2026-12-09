// WEEKDAY sync: merge today's close into Supabase `price_history` (migration 018).
// Schedule (vercel.json): "15 12 * * 1-5" = Mon–Fri 12:15 UTC = 5:15 PM PKT,
// after the close (Friday's session ends 4:30 PM).
//   • Only symbols whose history is already stored are updated (they were back-filled
//     the first time someone opened them; see lib/market/priceHistory.ts).
//   • Uses the all-quotes and tickers feeds: 0 Capital Stake calls if they are cached, else 2.
//   • Holidays: no quote is dated today, so nothing is written.
// Auth: Authorization: Bearer <CRON_SECRET>  or  ?secret=<CRON_SECRET>

import { NextRequest, NextResponse } from 'next/server'
import { cronUnauthorized }          from '@/lib/utils/cronAuth'
import { createServiceClient }       from '@/lib/supabase/service'
import { getAllQuotes }              from '@/lib/market/quotes'
import { csUatGet }                  from '@/lib/capitalstake/client'
import { CS_ENDPOINTS }              from '@/lib/capitalstake/endpoints'
import { withCache, CACHE_KEYS }     from '@/lib/redis/cache'
import { trackChartAPICall }         from '@/lib/utils/rateLimit'
import { PSX_TTL }                   from '@/lib/utils/marketHours'
import { saveRows, todayPKT, todayIsFinal, type DayRow } from '@/lib/market/priceHistory'

export const dynamic     = 'force-dynamic'
export const maxDuration = 60

type Ticker = { m: string; s: string; c: number; o?: number; h?: number; l?: number; v?: number }

export async function GET(req: NextRequest) {
  const denied = cronUnauthorized(req)
  if (denied) return denied

  try {
    const today = todayPKT()
    const wd = new Date(Date.now() + 5 * 3600 * 1000).getUTCDay()
    if (wd === 0 || wd === 6) return NextResponse.json({ ok: true, skipped: 'weekend' })
    if (!todayIsFinal()) return NextResponse.json({ ok: true, skipped: 'market still open' })

    // Symbols whose history we keep
    const sb = createServiceClient()
    const tracked: string[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('price_history_symbols').select('symbol').range(from, from + 999)
      if (error) throw new Error(error.message)
      tracked.push(...(data ?? []).map(r => String(r.symbol)))
      if (!data || data.length < 1000) break
    }
    if (!tracked.length) return NextResponse.json({ ok: true, updated: 0, note: 'no stored symbols yet' })
    const want = new Set(tracked)

    const [quotes, tickers] = await Promise.all([
      getAllQuotes(),
      withCache<Ticker[]>(CACHE_KEYS.tickers(), PSX_TTL.TICKERS(), async () => {
        await trackChartAPICall('GET /3.0/market/tickers')
        const res = await csUatGet<{ status: string; data: Ticker[] }>(CS_ENDPOINTS.TICKERS)
        return res.data ?? []
      }),
    ])

    const rows: DayRow[] = []
    // Stocks: only quotes dated today (a stock that didn't trade keeps no row for today)
    for (const q of quotes) {
      if (!want.has(q.symbol) || !(q.close > 0) || !String(q.date ?? '').startsWith(today)) continue
      rows.push({ symbol: q.symbol, d: today, open: q.open ?? null, high: q.high ?? null, low: q.low ?? null, close: q.close, volume: q.volume ?? null })
    }
    // Indices: only if the market traded today (at least one quote is dated today)
    if (rows.length || quotes.some(q => String(q.date ?? '').startsWith(today))) {
      for (const t of tickers) {
        if (t.m !== 'IDX' || !want.has(t.s) || !(t.c > 0)) continue
        rows.push({ symbol: t.s, d: today, open: t.o ?? null, high: t.h ?? null, low: t.l ?? null, close: t.c, volume: t.v ?? null })
      }
    }

    await saveRows(rows)
    console.log('[Sync] price-history', { date: today, tracked: tracked.length, updated: rows.length })
    return NextResponse.json({ ok: true, date: today, tracked: tracked.length, updated: rows.length })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[Sync] price-history failed:', msg)
    return NextResponse.json({ ok: false, error: msg }, { status: 500 })
  }
}

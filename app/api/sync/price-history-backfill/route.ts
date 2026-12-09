// ONE-TIME back-fill: store the full daily history of every PSX stock and the main
// indices in Supabase `price_history` (migration 018). Run it yourself; it is not scheduled.
//
//   GET /api/sync/price-history-backfill?secret=<CRON_SECRET>            → next 40 symbols
//   GET /api/sync/price-history-backfill?secret=<CRON_SECRET>&limit=60   → batch size (max 80)
//
// Each run stores the next batch of symbols that aren't stored yet, then reports how many
// remain. Call it again until "remaining" is 0 (about 14 runs for ~560 symbols).
// Safe to repeat: stored symbols are skipped, so nothing is fetched twice.
//
// Capital Stake: 1 EOD call per symbol, about 4 a second (limit is 5/s), ~560 in total.
// After this, /api/sync/price-history (daily, after close) keeps every symbol current.

import { NextRequest, NextResponse } from 'next/server'
import { cronUnauthorized }          from '@/lib/utils/cronAuth'
import { createServiceClient }       from '@/lib/supabase/service'
import { getAllQuotes }              from '@/lib/market/quotes'
import { isRightSymbol }             from '@/lib/utils/rights'
import { fetchEod, saveRows }        from '@/lib/market/priceHistory'

export const dynamic     = 'force-dynamic'
export const maxDuration = 300

const INDICES = ['KSE100', 'KMI30', 'ALLSHR', 'KSE30', 'KMIALLSHR']
const GAP_MS  = 260                       // ≈ 4 calls a second, under the 5/s limit
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export async function GET(req: NextRequest) {
  const denied = cronUnauthorized(req)
  if (denied) return denied

  const limit = Math.min(80, Math.max(1, Number(req.nextUrl.searchParams.get('limit')) || 40))

  try {
    // Every symbol we want: indices first, then all listed stocks (rights issues skipped)
    const quotes = await getAllQuotes()
    const all = [...new Set([...INDICES, ...quotes.map(q => q.symbol).filter(s => s && !isRightSymbol(s)).sort()])]

    // Already stored
    const sb = createServiceClient()
    const done = new Set<string>()
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('price_history_symbols').select('symbol').range(from, from + 999)
      if (error) throw new Error(error.message)
      for (const r of data ?? []) done.add(String(r.symbol))
      if (!data || data.length < 1000) break
    }

    const todo  = all.filter(s => !done.has(s))
    const batch = todo.slice(0, limit)
    const stored: string[] = [], empty: string[] = [], failed: { symbol: string; error: string }[] = []

    for (const sym of batch) {
      const t0 = Date.now()
      try {
        const rows = await fetchEod(sym)
        if (rows.length) { await saveRows(rows, { backfill: true }); stored.push(sym) }
        else empty.push(sym)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (/\(404\)/.test(msg)) empty.push(sym)                  // Capital Stake has no history for it
        else {
          failed.push({ symbol: sym, error: msg })
          // Token refused / paused: stop this run rather than burn through the batch
          if (/\b(401|403)\b/.test(msg)) break
        }
      }
      const wait = GAP_MS - (Date.now() - t0)
      if (wait > 0) await sleep(wait)
    }

    // Mark symbols with no history as checked, so later runs don't retry them
    if (empty.length) {
      const now = new Date().toISOString()
      await sb.from('price_history_symbols').upsert(empty.map(symbol => ({ symbol, backfilled_at: now, checked_at: now })), { onConflict: 'symbol' })
    }

    const remaining = todo.length - stored.length - empty.length
    console.log('[Sync] price-history-backfill', { stored: stored.length, empty: empty.length, failed: failed.length, remaining })
    return NextResponse.json({
      ok: true, total: all.length, alreadyStored: done.size,
      stored: stored.length, noHistory: empty, failed, remaining,
      next: remaining > 0 ? 'Call this URL again to continue' : 'Done: every symbol is stored',
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[Sync] price-history-backfill failed:', msg)
    return NextResponse.json({ ok: false, error: msg }, { status: 500 })
  }
}

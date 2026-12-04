// EVERY-2-HOURS sync: news for every sector → Supabase `news` (scope 'sector').
// One call per sector (~35) × 12 runs/day ≈ 420 calls/day.
// Company news pages filter these by symbol — no per-company news calls.
// Auth: Authorization: Bearer <CRON_SECRET>  or  ?secret=<CRON_SECRET>

import { NextRequest, NextResponse } from 'next/server'
import { cronUnauthorized }          from '@/lib/utils/cronAuth'
import { paced }                     from '@/lib/utils/syncRunner'
import { fetchAndSaveSectorNews, getAllStocks, sectorCodes } from '@/lib/news/sectorNews'
import { CapitalStakeError }     from '@/lib/capitalstake/client'

// Timeouts / 5xx / network errors mean the news endpoint itself is down: every other
// sector would fail the same way and still count against the daily call limit.
const isOutage = (e: unknown) => e instanceof CapitalStakeError && (e.status === 0 || e.status >= 500)

// Live / per-user data: always run on request, never prerender at build time
export const dynamic = 'force-dynamic'

export const maxDuration = 120

export async function GET(req: NextRequest) {
  const denied = cronUnauthorized(req)
  if (denied) return denied

  const start = Date.now()
  try {
    const codes = sectorCodes(await getAllStocks())
    if (!codes.length) return NextResponse.json({ ok: true, sectors: 0 })

    // Probe with the first sector; if the endpoint is down, stop after this one call
    try { await fetchAndSaveSectorNews(codes[0]) }
    catch (e) {
      if (isOutage(e)) {
        const out = { ok: false, aborted: 'news endpoint unavailable', sectors: codes.length, started: 1,
                      duration: `${((Date.now() - start) / 1000).toFixed(1)}s` }
        console.warn('[Sync] sector-news', out)
        return NextResponse.json(out)
      }
    }

    // The rest, paced; stop starting new calls once two of them hit an outage
    let outages = 0
    const { results, started } = await paced(
      codes.slice(1).map(code => () => fetchAndSaveSectorNews(code).then(() => true)
        .catch(e => { if (isOutage(e)) outages++; return false })),
      { deadlineMs: start + 100_000, stop: () => outages >= 2 }
    )
    const ok  = results.filter(Boolean).length
    const out = { ok: true, sectors: codes.length, started: started + 1, saved: ok, failed: started - ok,
                  aborted: outages >= 2 ? 'news endpoint unavailable' : undefined,
                  duration: `${((Date.now() - start) / 1000).toFixed(1)}s` }
    console.log('[Sync] sector-news', out)
    return NextResponse.json(out)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[Sync] sector-news error:', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

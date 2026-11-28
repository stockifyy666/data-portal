// MANUAL market refresh (no cron schedule):
//   Re-fetches the stocks list, all quotes and the tickers feed from Capital Stake
//   and overwrites their Redis caches, so every page shows the latest values at once.
//   3 CS calls per run.
// Auth: Authorization: Bearer <CRON_SECRET>  or  ?secret=<CRON_SECRET>

import { NextRequest, NextResponse } from 'next/server'
import { csUatGet }                  from '@/lib/capitalstake/client'
import { CS_ENDPOINTS }              from '@/lib/capitalstake/endpoints'
import { cacheSet, CACHE_KEYS, TTL_SECONDS } from '@/lib/redis/cache'
import { PSX_TTL }                   from '@/lib/utils/marketHours'
import { trackChartAPICall }         from '@/lib/utils/rateLimit'
import { cronUnauthorized }          from '@/lib/utils/cronAuth'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const JOBS = [
  { name: 'stocks',  url: CS_ENDPOINTS.STOCKS_LIST, key: CACHE_KEYS.allStocks(),    ttl: () => TTL_SECONDS.STOCKS_LIST },
  { name: 'quotes',  url: CS_ENDPOINTS.QUOTES_LIST, key: CACHE_KEYS.allQuotesUAT(), ttl: () => PSX_TTL.QUOTES() },
  { name: 'tickers', url: CS_ENDPOINTS.TICKERS,     key: CACHE_KEYS.tickers(),      ttl: () => PSX_TTL.TICKERS() },
] as const

export async function GET(req: NextRequest) {
  const denied = cronUnauthorized(req)
  if (denied) return denied

  const start = Date.now()
  const results = await Promise.all(JOBS.map(async j => {
    try {
      await trackChartAPICall(`${j.url} [manual sync]`)
      const res  = await csUatGet<{ data: unknown[] }>(j.url)
      const data = Array.isArray(res?.data) ? res.data : []
      // Only overwrite the cache with a real response, never with an empty one
      if (data.length > 0) await cacheSet(j.key, data, j.ttl())
      return { name: j.name, ok: data.length > 0, count: data.length }
    } catch (err) {
      return { name: j.name, ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }))

  return NextResponse.json({
    ok: results.every(r => r.ok),
    results,
    duration: `${((Date.now() - start) / 1000).toFixed(1)}s`,
  })
}

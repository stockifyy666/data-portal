// All PSX quotes (latest price, open, high, low, volume…) from the shared Redis cache,
// filled from Capital Stake only when the cache is empty. One call serves every page.
// Server only.
import { cacheGet, cacheSet, CACHE_KEYS } from '@/lib/redis/cache'
import { csUatGet }                       from '@/lib/capitalstake/client'
import { CS_ENDPOINTS }                   from '@/lib/capitalstake/endpoints'
import { trackChartAPICall }              from '@/lib/utils/rateLimit'
import { PSX_TTL }                        from '@/lib/utils/marketHours'
import type { RawQuote }                  from '@/types/capitalstake'

export async function getAllQuotes(): Promise<RawQuote[]> {
  const cached = await cacheGet<RawQuote[]>(CACHE_KEYS.allQuotesUAT())
  if (cached) return cached
  await trackChartAPICall('GET /3.0/market/quotes')
  const res = await csUatGet<{ status: string; data: RawQuote[] }>(CS_ENDPOINTS.QUOTES_LIST)
  const data = res.data ?? []
  if (data.length > 0) await cacheSet(CACHE_KEYS.allQuotesUAT(), data, PSX_TTL.QUOTES())
  return data
}

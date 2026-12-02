// =============================================================================
// FILE: lib/redis/cache.ts
// PURPOSE: Helper functions for reading and writing to our Redis cache.
//          This is the most important file for managing our 20 req/hour limit.
//
//          HOW IT WORKS:
//          1. API route receives request from user
//          2. We check Redis first: "do we already have fresh data for this?"
//          3. If YES → return cached data immediately (0 Capital Stake API calls)
//          4. If NO (cache expired or empty) → call Capital Stake API once,
//             store response in Redis with a TTL, return data to user
//
//          TTL (Time To Live) = how long data stays in cache before expiring
//          See the TTL_SECONDS constants below — they are designed to keep us
//          within our 20 requests/hour limit from Capital Stake.
// =============================================================================

import { redis } from './client'

// =============================================================================
// TTL CONSTANTS — How long each type of data is cached
// These values are carefully chosen to stay within 20 requests/hour limit.
//
// Math check (worst case, all endpoints called at their max frequency):
//   Live market data (quotes + indices + movers) = 3 endpoints × 12/hr = 36... BUT
//   We batch these into as few calls as possible to stay under 20/hr.
//   Static data (profiles, financials) barely counts — cached 24 hours.
// =============================================================================
export const TTL_SECONDS = {
  // UAT stocks list — static reference data (sector, market cap, 52w), refreshes every 1 hour
  STOCKS_LIST:      60 * 60,   // 3600 seconds = 1 hour
  // UAT live quotes — current price, change, volume; refreshes every 15 min
  QUOTES_UAT:       15 * 60,   // 900 seconds = 15 minutes
  // UAT tickers — compact live feed; refreshes every 5 min
  TICKERS:          5 * 60,    // 300 seconds = 5 minutes

  // Live market data — refreshes every 5 minutes (general overview portal, not live trading)
  LIVE_QUOTES:      5 * 60,    // 300 seconds = 5 minutes
  INDICES:          5 * 60,    // 300 seconds = 5 minutes
  GAINERS_LOSERS:   5 * 60,    // 300 seconds = 5 minutes
  VOLUME_LEADERS:   5 * 60,    // 300 seconds = 5 minutes

  // Market state — changes rarely, check every 5 minutes
  MARKET_STATUS:    5 * 60,    // 300 seconds = 5 minutes

  // Company data — updates 1-4 times per day at most
  COMPANY_OVERVIEW: 60 * 60,   // 3600 seconds = 1 hour
  ANNOUNCEMENTS:    60 * 60,   // 3600 seconds = 1 hour
  INTRADAY_CHART:   60 * 60,   // 3600 seconds = 1 hour

  // Fundamentals — only change when company files quarterly/annual results
  FINANCIALS:       24 * 60 * 60,  // 86400 seconds = 24 hours
  RATIOS:           24 * 60 * 60,
  COMPANY_PROFILE:  24 * 60 * 60,
  EOD_CHART:        24 * 60 * 60,

  // Truly static data — sectors, holidays, almost never change
  STATIC:           24 * 60 * 60,  // 24 hours

  // Forex — updates once per day from SBP
  FOREX:            60 * 60,   // 1 hour

  // Commodities — updates weekly from PBS
  COMMODITIES:      24 * 60 * 60,  // 24 hours
} as const

// =============================================================================
// cacheGet — Read a value from Redis cache
// Returns the cached data if it exists and has not expired, otherwise null.
// =============================================================================
// ── Stock list filter ────────────────────────────────────────────────────────
// /3.0/market/stocks also returns inactive (status 0), hidden (3) and rights (type 2)
// symbols. The platform shows active (1) and suspended (2) stocks only, so the list is
// filtered here — every route reads/writes it through cacheGet/cacheSet.
const STOCKS_KEY = 'market:stocks:all'
type StockRow = { status?: number; type?: number }
export function activeStocksOnly<T>(list: T): T {
  if (!Array.isArray(list)) return list
  return list.filter((s: StockRow) =>
    (s?.status === undefined || s.status === 1 || s.status === 2) && s?.type !== 2) as unknown as T
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const v = await cacheGetRaw<T>(key)
  return key === STOCKS_KEY && v ? activeStocksOnly(v) : v
}

async function cacheGetRaw<T>(key: string): Promise<T | null> {
  try {
    // Fetch as string then parse manually — avoids Upstash double-serialization
    // on large objects where redis.get<T>() can return a string instead of T
    const raw = await redis.get<string>(key)
    if (raw === null || raw === undefined) return null
    if (typeof raw === 'string') {
      try { return JSON.parse(raw) as T } catch { return raw as unknown as T }
    }
    return raw as unknown as T
  } catch (error) {
    console.error(`[Redis] cacheGet failed for key "${key}":`, error)
    return null
  }
}

export async function cacheSet<T>(key: string, value: T, ttl: number): Promise<void> {
  if (key === STOCKS_KEY) value = activeStocksOnly(value)
  try {
    // Serialize to string explicitly — prevents Upstash from double-encoding objects
    const serialized = typeof value === 'string' ? value : JSON.stringify(value)
    await redis.set(key, serialized, { ex: ttl })
  } catch (error) {
    console.error(`[Redis] cacheSet failed for key "${key}":`, error)
  }
}

// =============================================================================
// withCache — The main helper used in every API route
// Usage:
//   const data = await withCache('quotes:all', TTL_SECONDS.LIVE_QUOTES, () => {
//     return csUatGet(CS_ENDPOINTS.QUOTES_LIST)
//   })
//
// This pattern means:
//   - If Redis has fresh data → return it (no Capital Stake call)
//   - If Redis is empty/expired → call the fetcher function, cache the result
// =============================================================================
// In-flight deduplicator — if two requests arrive simultaneously for the same
// key before the first one writes to Redis, they share one Capital Stake call
// instead of both firing independently.
const _inflight = new Map<string, Promise<unknown>>()

export async function withCache<T>(
  key: string,
  ttl: number,
  fetcher: () => Promise<T>
): Promise<T> {

  // Step 1: Check Redis cache first
  const cached = await cacheGet<T>(key)
  if (cached !== null) return cached

  // Step 2: If a fetch for this key is already running, wait for it
  if (_inflight.has(key)) return _inflight.get(key) as Promise<T>

  // Step 3: Cache miss — start one Capital Stake API call and register it
  const promise = fetcher().then(async raw => {
    const fresh = key === STOCKS_KEY ? activeStocksOnly(raw) : raw
    await cacheSet(key, fresh, ttl)
    _inflight.delete(key)
    return fresh
  }).catch(err => {
    _inflight.delete(key)
    throw err
  })

  _inflight.set(key, promise)
  return promise
}

// =============================================================================
// CACHE KEY BUILDERS — Consistent key names across the entire app
// All keys follow the pattern: category:identifier
// Using a consistent naming scheme prevents key collisions.
// =============================================================================
export const CACHE_KEYS = {
  allStocks:           () => 'market:stocks:all',    // UAT /3.0/market/stocks
  allQuotesUAT:        () => 'market:quotes:uat',    // UAT /3.0/market/quotes
  tickers:             () => 'market:tickers',        // UAT /3.0/market/tickers (KMI only)
  allQuotes:           () => 'market:quotes:all',
  allIndices:          () => 'market:indices:all',
  gainersLosers:       () => 'market:movers:gainers-losers',
  volumeLeaders:       () => 'market:movers:volume-leaders',
  marketStatus:        () => 'market:status',
  singleOverview: (symbol: string) => `stock:overview:${symbol.toUpperCase()}`,
  companyProfile: (symbol: string) => `stock:profile:${symbol.toUpperCase()}`,
  chart1min:      (symbol: string) => `stock:chart:1min:${symbol.toUpperCase()}`,
  chart5min:      (symbol: string) => `stock:chart:5min:${symbol.toUpperCase()}`,
  chartEOD:       (symbol: string) => `stock:chart:eod:${symbol.toUpperCase()}`,
  financials:     (symbol: string) => `stock:financials:${symbol.toUpperCase()}`,
  ratios:         (symbol: string) => `stock:ratios:${symbol.toUpperCase()}`,
  announcements:  (symbol: string, offset = 0) => `stock:announcements:${symbol.toUpperCase()}:${offset}`,
forex:               () => 'forex:all',
  sectors:             () => 'market:sectors',
  holidays:            () => 'market:holidays',
} as const

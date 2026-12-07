// Capital Stake UAT API client (uat.csapis.com).
// All requests use the UAT bearer token — no session cookies needed.
// SERVER ONLY: never import from a 'use client' file.

import { redis } from '@/lib/redis/client'

// Thrown for any Capital Stake failure. Its message is safe to show users: it never
// contains the request URL, host or Capital Stake's own error text. The full details
// go to the server log only (Vercel logs), never into an API response.
export class CapitalStakeError extends Error {
  constructor(public status: number) {
    super(`Market data provider error (${status || 'unavailable'})`)
    this.name = 'CapitalStakeError'
  }
}

// Path only (e.g. /3.0/market/quotes) for logs — no host, no query string
function pathOf(url: string) {
  try { return new URL(url).pathname } catch { return '(invalid url)' }
}
// Path + query, used as the key for the last good copy of a response
function keyOf(url: string) {
  try { const u = new URL(url); return u.pathname + u.search } catch { return url }
}

// ── Outage handling ──────────────────────────────────────────────────────────
// When Capital Stake refuses our token (401/403) it refuses every endpoint at once, usually
// for a few minutes. Without a pause, every page load and every 1-minute poll kept calling it,
// each one failing, logging an error and showing users "Market data provider error (403)".
//  1. Pause: after a 401/403, skip Capital Stake for PAUSE_SECONDS (one log line, not hundreds).
//  2. Last good copy: live market responses are kept for STALE_SECONDS; while Capital Stake
//     is refusing or down, that copy is served instead of an error.
// Per environment: preview and production share Redis, and a preview with a bad token
// must not pause production
const PAUSE_KEY      = `cs:auth-paused:${process.env.VERCEL_ENV ?? 'local'}`
const PAUSE_SECONDS  = 120
const STALE_PREFIX   = 'cs:last:'
const STALE_SECONDS  = 6 * 3600
const STALE_MAX_SIZE = 800_000                  // Upstash value limit is 1 MB; skip anything near it
const KEEP_STALE     = /^\/3\.0\/market\//      // live market data only (quotes, tickers, indices, intraday…)

async function lastGood<T>(url: string): Promise<T | null> {
  try { return await redis.get<T>(STALE_PREFIX + keyOf(url)) } catch { return null }
}
async function keepGood(url: string, data: unknown) {
  if (!KEEP_STALE.test(pathOf(url))) return
  try {
    const body = JSON.stringify(data)
    if (body.length < STALE_MAX_SIZE) await redis.set(STALE_PREFIX + keyOf(url), data, { ex: STALE_SECONDS })
  } catch { /* best effort */ }
}

/** Fall back to the last good copy, else throw. */
async function failWith<T>(url: string, status: number): Promise<T> {
  const stale = await lastGood<T>(url)
  if (stale) return stale
  throw new CapitalStakeError(status)
}

// GET any uat.csapis.com endpoint
export async function csUatGet<T = unknown>(url: string): Promise<T> {
  // Paused after a recent 401/403: don't call, don't log again
  try { if (await redis.get(PAUSE_KEY)) return failWith<T>(url, 403) } catch { /* Redis down: just call */ }

  const rawToken =
    process.env.CAPITAL_STAKE_BEARER_TOKEN!
  let res: Response
  try {
    res = await fetch(url, {
      method:  'GET',
      headers: { 'Authorization': `Bearer ${rawToken}`, 'Accept': 'application/json' },
      cache:   'no-store',
    })
  } catch (e) {
    console.error('[CapitalStake] network error', pathOf(url), e instanceof Error ? e.message : e)
    return failWith<T>(url, 0)
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      // Only the first request to hit the refusal logs it and starts the pause
      let first = true
      try { first = (await redis.set(PAUSE_KEY, res.status, { nx: true, ex: PAUSE_SECONDS })) === 'OK' } catch { /* ignore */ }
      if (first) console.error(`[CapitalStake] HTTP ${res.status} ${res.statusText} ${pathOf(url)}: token refused, pausing calls for ${PAUSE_SECONDS}s` +
        (process.env.VERCEL_ENV ? ` (env: ${process.env.VERCEL_ENV}${rawToken ? '' : ', CAPITAL_STAKE_BEARER_TOKEN is not set'})` : ''))
    } else {
      console.error('[CapitalStake] HTTP', res.status, res.statusText, pathOf(url))
    }
    return failWith<T>(url, res.status)
  }
  const data = await res.json()
  if (data.status === 'error') {
    // "no documents in result" / "no data for symbol" = CS simply has nothing for this
    // symbol (ETFs, preference shares, …). Report it as 404 so the syncs remember it as
    // empty and stop asking every night; it is not a real failure, so log it as a warning.
    const msg = String(data.message ?? '')
    if (/no documents|no data/i.test(msg)) {
      console.warn('[CapitalStake] no data', pathOf(url), msg)
      throw new CapitalStakeError(404)
    }
    console.error('[CapitalStake] API error', pathOf(url), msg)
    return failWith<T>(url, 502)
  }
  await keepGood(url, data)
  return data as T
}

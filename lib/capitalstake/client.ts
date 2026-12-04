// Capital Stake UAT API client (uat.csapis.com).
// All requests use the UAT bearer token — no session cookies needed.
// SERVER ONLY: never import from a 'use client' file.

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

// GET any uat.csapis.com endpoint
export async function csUatGet<T = unknown>(url: string): Promise<T> {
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
    throw new CapitalStakeError(0)
  }
  if (!res.ok) {
    console.error('[CapitalStake] HTTP', res.status, res.statusText, pathOf(url))
    throw new CapitalStakeError(res.status)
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
    throw new CapitalStakeError(502)
  }
  return data as T
}

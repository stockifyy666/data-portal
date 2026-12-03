// =============================================================================
// FILE: lib/utils/marketHours.ts
// PURPOSE: PSX (Pakistan Stock Exchange) trading hours helper.
//          Used to set dynamic Redis TTLs — shorter during market hours for
//          live prices, longer off-hours to avoid wasting Capital Stake quota.
//
// PSX Schedule (all times PKT = UTC+5):
//   Mon–Thu : 09:30 – 15:30  (continuous session)
//   Friday  : 09:15 – 12:00  (morning session)
//             12:00 – 14:30  (Jumu'ah / Friday prayer break — market CLOSED)
//             14:30 – 16:30  (afternoon session)
//   Sat–Sun : CLOSED
// =============================================================================

/** PSX operates on Pakistan Standard Time (UTC+5, no DST) */
const PKT_OFFSET_MS = 5 * 60 * 60 * 1000

/** Returns current time in PKT */
function nowPKT(at = Date.now()): Date {
  return new Date(at + PKT_OFFSET_MS)
}

/**
 * Returns true if PSX is currently in a live trading session.
 * Accounts for the Friday Jumu'ah break.
 */
export function isPSXOpen(at = Date.now()): boolean {
  const pkt  = nowPKT(at)
  const day  = pkt.getUTCDay()   // 0=Sun, 1=Mon … 5=Fri, 6=Sat
  const hour = pkt.getUTCHours()
  const min  = pkt.getUTCMinutes()
  const hm   = hour * 60 + min   // minutes since midnight PKT

  // Weekends
  if (day === 0 || day === 6) return false

  // Friday: 09:15–12:00, Jumu'ah break, 14:30–16:30
  if (day === 5) {
    const OPEN        = 9 * 60 + 15   // 555
    const BREAK_START = 12 * 60       // 720
    const BREAK_END   = 14 * 60 + 30  // 870
    const CLOSE       = 16 * 60 + 30  // 990
    if (hm < OPEN || hm >= CLOSE) return false
    if (hm >= BREAK_START && hm < BREAK_END) return false
    return true
  }

  // Mon–Thu: 09:30 (570) – 15:30 (930)
  const OPEN  = 9 * 60 + 30
  const CLOSE = 15 * 60 + 30
  return hm >= OPEN && hm < CLOSE
}

/**
 * Seconds until PSX next opens (0 if open now). Steps in 5-min increments,
 * looking at most 4 days ahead (covers weekends + the Friday break).
 */
export function secondsUntilOpen(at = Date.now()): number {
  if (isPSXOpen(at)) return 0
  const STEP = 5 * 60 * 1000
  const start = Math.ceil(at / STEP) * STEP
  for (let t = start; t < at + 4 * 86_400_000; t += STEP) {
    if (isPSXOpen(t)) return Math.ceil((t - at) / 1000)
  }
  return 12 * 3600
}

/**
 * TTL for live price data (tickers / quotes / indices).
 *
 * Market open : 60s — refresh every minute.
 * Closed      : until the next open — the last prices stay in Redis and no
 *               API call is made after close (the first request after close
 *               fetches the closing prices once, then they're held overnight).
 */
function liveTTL(at = Date.now()): number {
  if (isPSXOpen(at)) return 60
  // PSX settles official closing prices in the minutes after a session ends.
  // For the first hour after any close, keep refreshing every 5 min so the
  // final closing prices land in Redis instead of the pre-close snapshot.
  if (minutesSinceClose(at) <= SETTLE_MIN) return 5 * 60
  return Math.max(60, secondsUntilOpen(at))
}

const SETTLE_MIN = 60

/** Minutes since the market was last open (Infinity if not within 2 h). */
export function minutesSinceClose(at = Date.now()): number {
  if (isPSXOpen(at)) return 0
  for (let m = 1; m <= 120; m++) if (isPSXOpen(at - m * 60_000)) return m
  return Infinity
}

export const PSX_TTL = {
  TICKERS: liveTTL,
  QUOTES:  liveTTL,
} as const

/**
 * Stock list (/3.0/market/stocks) is fetched once a day: it stays cached until the next
 * 08:30 PKT, an hour before PSX opens. The first request after that fetches the new day's
 * list (yesterday's close, 52-week range, shares, status/type), which then lasts until the
 * following morning.
 */
export const STOCKS_REFRESH_PKT = { hour: 8, min: 30 }
export function stocksListTTL(at = Date.now()): number {
  const pkt  = nowPKT(at)
  const next = new Date(pkt)
  next.setUTCHours(STOCKS_REFRESH_PKT.hour, STOCKS_REFRESH_PKT.min, 0, 0)
  if (next.getTime() <= pkt.getTime()) next.setUTCDate(next.getUTCDate() + 1)
  return Math.max(60, Math.round((next.getTime() - pkt.getTime()) / 1000))
}

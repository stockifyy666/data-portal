'use client'

// Re-runs `load` every `everyMs` (default 60 s) while PSX is open — or in the first
// hour after a close, when final closing prices are still settling — and only while
// the tab is visible. Also reloads straight away when the tab comes back into view.
// The server caches prices for 60 s in Redis, so polling adds no Capital Stake calls.

import { useEffect, useRef } from 'react'
import { isPSXOpen, minutesSinceClose } from '@/lib/utils/marketHours'

export const MARKET_POLL_MS = 60_000

export function marketIsLive(at = Date.now()) {
  return isPSXOpen(at) || minutesSinceClose(at) <= 60
}

export function useMarketPoll(load: () => void, everyMs = MARKET_POLL_MS) {
  const fn = useRef(load)
  fn.current = load

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible' && marketIsLive()) fn.current()
    }
    const onVis = () => { if (document.visibilityState === 'visible') tick() }
    const id = setInterval(tick, everyMs)
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [everyMs])
}

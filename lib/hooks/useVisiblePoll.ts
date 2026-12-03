'use client'

// Calls `load` now, then every `everyMs` — but only while the tab is visible.
// Hidden tab (another tab selected, window minimised): the timer stops, so no requests.
// Back in view: reloads straight away if a refresh was missed, then resumes the timer.
// For price widgets that only need to refresh during market hours, use useMarketPoll.

import { useEffect, useRef, type DependencyList } from 'react'

export function useVisiblePoll(load: () => void, everyMs: number, deps: DependencyList = []) {
  const fn = useRef(load)
  fn.current = load

  useEffect(() => {
    let id: ReturnType<typeof setInterval> | null = null
    let last = 0
    const run   = () => { last = Date.now(); fn.current() }
    const start = () => { if (id == null) id = setInterval(run, everyMs) }
    const stop  = () => { if (id != null) { clearInterval(id); id = null } }
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - last >= everyMs) run()
        start()
      } else stop()
    }

    run()                                                  // first load, even if opened in the background
    if (document.visibilityState === 'visible') start()
    document.addEventListener('visibilitychange', onVis)
    return () => { stop(); document.removeEventListener('visibilitychange', onVis) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [everyMs, ...deps])
}

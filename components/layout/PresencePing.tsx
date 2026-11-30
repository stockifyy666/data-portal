'use client'

// Sends a presence heartbeat every 60 s while the tab is visible,
// and right away when the tab comes back into view.

import { useEffect } from 'react'

const EVERY_MS = 60_000

export default function PresencePing() {
  useEffect(() => {
    let last = 0
    const ping = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - last < 20_000) return
      last = Date.now()
      fetch('/api/presence', { method: 'POST', keepalive: true }).catch(() => {})
    }
    ping()
    const t = setInterval(ping, EVERY_MS)
    document.addEventListener('visibilitychange', ping)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', ping) }
  }, [])
  return null
}

'use client'

// Registers /sw.js so the portal can be installed as an app (Android "Install app",
// iPhone "Add to Home Screen"). Production only, so local development is never served by it.
import { useEffect } from 'react'

export default function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {})
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
  }, [])
  return null
}

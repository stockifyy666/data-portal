'use client'

// Cloudflare Turnstile bot check for the auth forms (sign up, sign in, forgot password).
// Supabase Auth verifies the token server-side once "Captcha protection" is on in its dashboard.
// Hidden unless Cloudflare wants the visitor to tick a box ("interaction-only").
// Each token works once, so forms call reset() after every attempt.
// No site key set → renders nothing and forms send no token.

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''
export const BOT_CHECK_ERROR = 'Could not load the bot check. Refresh the page and try again.'

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  reset: (id: string) => void
  remove: (id: string) => void
}
declare global { interface Window { turnstile?: TurnstileApi } }

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let scriptPromise: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (window.turnstile) return Promise.resolve()
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = SCRIPT_SRC
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => { scriptPromise = null; reject(new Error('Turnstile failed to load')) }
      document.head.appendChild(s)
    })
  }
  return scriptPromise
}

export type TurnstileHandle = { reset: () => void }

export const Turnstile = forwardRef<TurnstileHandle, {
  onToken: (token: string | null) => void
  onError?: () => void
}>(function Turnstile({ onToken, onError }, ref) {
  const boxRef = useRef<HTMLDivElement>(null)
  const idRef  = useRef<string | null>(null)
  // Keep the latest callbacks without re-rendering the widget
  const cb = useRef({ onToken, onError })
  cb.current = { onToken, onError }

  useImperativeHandle(ref, () => ({
    reset() {
      cb.current.onToken(null)
      if (idRef.current && window.turnstile) window.turnstile.reset(idRef.current)
    },
  }), [])

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return
    let cancelled = false
    loadScript().then(() => {
      if (cancelled || !boxRef.current || !window.turnstile) return
      idRef.current = window.turnstile.render(boxRef.current, {
        sitekey:    TURNSTILE_SITE_KEY,
        appearance: 'interaction-only',
        theme:      document.documentElement.classList.contains('dark') ? 'dark' : 'light',
        size:       'flexible',
        callback:           (t: string) => cb.current.onToken(t),
        'expired-callback': () => cb.current.onToken(null),
        'error-callback':   () => { cb.current.onToken(null); cb.current.onError?.() },
      })
    }).catch(() => cb.current.onError?.())
    return () => {
      cancelled = true
      if (idRef.current && window.turnstile) window.turnstile.remove(idRef.current)
      idRef.current = null
    }
  }, [])

  if (!TURNSTILE_SITE_KEY) return null
  return <div ref={boxRef} className="a-captcha" />
})

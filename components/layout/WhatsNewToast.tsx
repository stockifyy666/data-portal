'use client'

// Small "what's new" popup, bottom-right, for 5 seconds — on every page load/refresh
// and whenever the dashboard is opened. Edit the text below to announce something else.

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { MessageCircleReply, X } from 'lucide-react'

const SHOW = 5000

export default function WhatsNewToast() {
  const [open, setOpen] = useState(false)

  const pathname = usePathname()
  const first = useRef(true)

  // Show on every page load / refresh, and whenever the user opens the dashboard
  useEffect(() => {
    if (!first.current && pathname !== '/dashboard') return
    if (pathname.startsWith('/feedback')) return
    setOpen(false)
    // first.current flips only once it is shown (React dev mode runs effects twice)
    const t1 = setTimeout(() => { first.current = false; setOpen(true) }, 1200)
    const t2 = setTimeout(() => setOpen(false), 1200 + SHOW)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [pathname])

  if (!open || typeof document === 'undefined') return null
  return createPortal(
    <div role="status"
      className="fixed z-[60] bottom-4 right-4 left-4 sm:left-auto sm:w-[340px] rounded-xl shadow-2xl overflow-hidden animate-[whatsnew-in_.35s_ease-out]"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }}>
      <div className="flex items-start gap-3 p-3.5">
        <span className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center" style={{ background: 'rgba(254,165,0,0.14)', color: '#FEA500' }}>
          <MessageCircleReply size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>New: replies to your feedback</p>
          <p className="text-[12px] mt-0.5 leading-snug" style={{ color: 'var(--text-secondary)' }}>
            You can now see our responses and reply back in{' '}
            <Link href="/feedback?tab=mine" onClick={() => setOpen(false)} className="font-semibold hover:underline" style={{ color: '#FEA500' }}>My feedback</Link>.
          </p>
        </div>
        <button onClick={() => setOpen(false)} aria-label="Close" className="p-1 -m-1 rounded-md" style={{ color: 'var(--text-muted)' }}>
          <X size={15} />
        </button>
      </div>
      {/* 5-second countdown bar */}
      <div className="h-[3px]" style={{ background: 'var(--bg-hover)' }}>
        <div className="h-full" style={{ background: '#FEA500', animation: `whatsnew-bar ${SHOW}ms linear forwards` }} />
      </div>
      <style>{`@keyframes whatsnew-bar { from { width: 100% } to { width: 0% } }
        @keyframes whatsnew-in { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: none } }`}</style>
    </div>,
    document.body,
  )
}

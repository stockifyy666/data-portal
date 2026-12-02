'use client'

// Small "what's new" popup, bottom-right — on every page load/refresh and whenever the
// dashboard is opened. Currently: heads-up about the next update.
// Edit the text below to announce something else.

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { createPortal } from 'react-dom'
import { Briefcase, X } from 'lucide-react'

const SHOW = 8000

const POINTS = [
  'Add your holdings and see live P&L',
  'More PSX data across the portal',
]

export default function WhatsNewToast() {
  const [open,   setOpen]   = useState(false)
  const [paused, setPaused] = useState(false)

  const pathname = usePathname()
  const first = useRef(true)

  // Show on every page load / refresh, and whenever the user opens the dashboard.
  // It closes when the countdown bar runs out (so hovering can pause it).
  useEffect(() => {
    if (!first.current && pathname !== '/dashboard') return
    setOpen(false)
    // first.current flips only once it is shown (React dev mode runs effects twice)
    const t1 = setTimeout(() => { first.current = false; setPaused(false); setOpen(true) }, 1200)
    return () => clearTimeout(t1)
  }, [pathname])

  if (!open || typeof document === 'undefined') return null
  return createPortal(
    <div role="status"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      className="wn-glow fixed z-[60] bottom-4 right-4 left-4 sm:left-auto sm:w-[340px] rounded-xl overflow-hidden"
      style={{ background: 'var(--bg-card)', border: '1px solid rgba(254,165,0,0.55)' }}>
      <div className="flex items-start gap-3 p-4">
        <span className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center" style={{ background: '#FEA500', boxShadow: '0 0 14px rgba(254,165,0,0.45)' }}>
          <Briefcase size={17} color="#fff" strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: '#D98E00' }}>Coming soon</p>
          <p className="text-[14px] font-bold leading-snug mt-0.5" style={{ color: 'var(--text-primary)' }}>
            Your own portfolio tracker
          </p>
          <ul className="mt-2 space-y-1">
            {POINTS.map(text => (
              <li key={text} className="flex gap-2 text-[12.5px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                <span className="mt-[7px] w-1 h-1 rounded-full shrink-0" style={{ background: '#FEA500' }} />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <button onClick={() => setOpen(false)} aria-label="Close" className="p-1 -m-1 rounded-md hover:bg-[var(--bg-hover)]" style={{ color: 'var(--text-secondary)' }}>
          <X size={15} />
        </button>
      </div>
      {/* Countdown — closes the card when it runs out; pauses while hovered */}
      <div className="h-[2px]" style={{ background: 'var(--bg-hover)' }}>
        <div className="h-full" onAnimationEnd={() => setOpen(false)}
          style={{ background: '#FEA500', animation: `whatsnew-bar ${SHOW}ms linear forwards`, animationPlayState: paused ? 'paused' : 'running' }} />
      </div>
      <style>{`@keyframes whatsnew-bar { from { width: 100% } to { width: 0% } }
        @keyframes whatsnew-in { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
        /* soft gold glow that slowly breathes */
        @keyframes wn-glow {
          0%, 100% { box-shadow: 0 0 0 1px rgba(254,165,0,0.10), 0 0 18px -4px rgba(254,165,0,0.35), 0 12px 32px -12px rgba(0,0,0,0.35) }
          50%      { box-shadow: 0 0 0 1px rgba(254,165,0,0.18), 0 0 28px -2px rgba(254,165,0,0.55), 0 12px 32px -12px rgba(0,0,0,0.35) }
        }
        .wn-glow { animation: whatsnew-in .3s ease-out, wn-glow 3s ease-in-out .3s infinite }
        @media (prefers-reduced-motion: reduce) {
          .wn-glow { animation: none !important; box-shadow: 0 0 20px -4px rgba(254,165,0,0.45), 0 12px 32px -12px rgba(0,0,0,0.35) }
        }`}</style>
    </div>,
    document.body,
  )
}

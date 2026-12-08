'use client'

// Trash button for a record (sale, split, dividend). First click asks, second click deletes (the ask clears after 4 s).
import { useState, useEffect } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { FOCUS } from '@/lib/ui/editorial'

export default function DeleteButton({ symbol, what, hint, onDelete }: {
  symbol: string; what: string; hint?: string; onDelete: () => Promise<void>
}) {
  const [asking, setAsking] = useState(false)
  const [busy,   setBusy]   = useState(false)
  useEffect(() => {
    if (!asking) return
    const t = setTimeout(() => setAsking(false), 4000)
    return () => clearTimeout(t)
  }, [asking])

  async function click() {
    if (!asking) { setAsking(true); return }
    setBusy(true)
    try { await onDelete() } catch { /* the hook shows the error */ }
    finally { setBusy(false); setAsking(false) }
  }

  return asking ? (
    <button type="button" onClick={click} disabled={busy} title={hint}
      className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-lg text-[13px] whitespace-nowrap bg-[#dc2626] text-white hover:bg-[#c42020] transition-colors duration-150 ${FOCUS} disabled:opacity-70`}>
      {busy ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> : <Trash2 size={16} strokeWidth={1.5} />} Delete {what}?
    </button>
  ) : (
    <button type="button" onClick={click} aria-label={`Delete ${symbol} ${what}`} title={`Delete ${what}`}
      className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[#dc2626] hover:bg-[var(--bg-card)] transition-colors duration-150 ${FOCUS}`}>
      <Trash2 size={16} strokeWidth={1.5} />
    </button>
  )
}

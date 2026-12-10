'use client'

// Confirm popup for wiping a whole portfolio (holdings, buys, sales, splits, dividends, cash).
// Used by the user's own Portfolio page and by admins on a user's detail page.
// The red button only unlocks after typing RESET, since this cannot be undone.
import { useEffect, useState } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { serif, FOCUS, PANEL } from '@/lib/ui/editorial'

const WORD = 'RESET'

export default function ResetPortfolioDialog({ open, onClose, onConfirm, owner }: {
  open: boolean
  onClose: () => void
  onConfirm: () => Promise<void>   // throw to show the message in the popup
  owner?: string                   // admin view: whose portfolio (email); omitted = "your"
}) {
  const [typed, setTyped] = useState('')
  const [busy,  setBusy]  = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { if (open) { setTyped(''); setError(''); setBusy(false) } }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onClose])

  if (!open) return null
  const ready = typed.trim().toUpperCase() === WORD

  async function confirm() {
    if (!ready || busy) return
    setBusy(true); setError('')
    try { await onConfirm() }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not reset the portfolio'); setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50" onClick={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="reset-pf-title" onClick={e => e.stopPropagation()}
        className={`${PANEL} w-full max-w-md p-6 flex flex-col gap-5 text-left`}>
        <div className="flex items-start justify-between gap-3">
          <h2 id="reset-pf-title" className={`${serif.className} text-[22px] leading-tight text-[var(--text-primary)]`}>Reset portfolio</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close"
            className={`w-8 h-8 -mr-1 -mt-1 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] ${FOCUS}`}>
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
          <p>
            This deletes {owner ? <><span className="font-medium text-[var(--text-primary)] break-all">{owner}</span>&rsquo;s</> : 'your'} whole
            portfolio: holdings, buy and sell records, splits, dividends and all cash activity. Cash goes back to Rs 0.
          </p>
          <p className="mt-3 text-[#dc2626]">This cannot be undone.</p>
        </div>

        <label className="flex flex-col gap-2 text-[13px] text-[var(--text-secondary)]">
          <span>Type <span className="font-mono font-medium text-[var(--text-primary)]">{WORD}</span> to confirm</span>
          <input value={typed} onChange={e => setTyped(e.target.value)} autoFocus autoComplete="off" spellCheck={false}
            onKeyDown={e => { if (e.key === 'Enter') confirm() }}
            className={`h-10 px-3 rounded-lg text-[14px] font-mono bg-transparent border border-[var(--bg-border)] text-[var(--text-primary)] ${FOCUS}`} />
        </label>

        {error && <p className="text-[13px] text-[#dc2626] rounded-lg border border-[#dc2626]/25 bg-[#dc2626]/5 px-3 py-2">{error}</p>}

        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} disabled={busy}
            className={`h-9 px-4 rounded-lg text-[14px] border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}>
            Cancel
          </button>
          <button type="button" onClick={confirm} disabled={!ready || busy}
            className={`h-9 px-4 inline-flex items-center gap-2 rounded-lg text-[14px] font-medium bg-[#dc2626] text-white hover:bg-[#b91c1c] transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed ${FOCUS}`}>
            <RotateCcw size={16} strokeWidth={1.5} /> {busy ? 'Resetting' : 'Reset portfolio'}
          </button>
        </div>
      </div>
    </div>
  )
}

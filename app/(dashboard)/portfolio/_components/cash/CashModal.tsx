'use client'

// Deposit / Withdraw popup for the demo cash account
import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2 } from 'lucide-react'
import { serif, RAISED, EASE, FOCUS } from '@/lib/ui/editorial'
import type { CashKind, OnCash } from '../types'
import { fmtCash, compact } from '../format'
import { MODAL_ANIM, PRIMARY, QUIET_BTN } from '../styles'
import { Field, Row } from '../ui'
import FormError from '../transaction/FormError'

const PRESETS = [100_000, 500_000, 1_000_000, 5_000_000]

export default function CashModal({ initialKind, cash, onClose, onCash }: {
  initialKind: CashKind; cash: number; onClose: () => void; onCash: OnCash
}) {
  const [kind,   setKind]   = useState<CashKind>(initialKind)
  const [amount, setAmount] = useState('')
  const [saving, setSaving] = useState(false)
  const [err,    setErr]    = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const a = parseFloat(amount)
  const valid = a > 0
  const after = valid ? (kind === 'deposit' ? cash + a : cash - a) : cash

  const [shown, setShown] = useState(false)
  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
    const t = setTimeout(() => inputRef.current?.focus(), 60)
    return () => { cancelAnimationFrame(r); clearTimeout(t) }
  }, [])
  const close = useCallback(() => { setShown(false); setTimeout(onClose, MODAL_ANIM) }, [onClose])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) { setErr('Enter an amount above zero'); return }
    if (kind === 'withdraw' && a > cash) { setErr(`You can withdraw up to ${fmtCash(cash)}`); return }
    setSaving(true); setErr('')
    try { await onCash(kind, a); close() }
    catch (e: any) { setErr(e.message ?? 'Failed to save'); setSaving(false) }
  }

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-start justify-center p-4 pt-[8vh] sm:pt-[12vh]"
      style={{ background: shown ? 'rgba(8,10,16,0.5)' : 'rgba(8,10,16,0)', transition: `background ${MODAL_ANIM}ms ease` }}
      onClick={close}>
      <form role="dialog" aria-modal="true" noValidate onSubmit={onSubmit} onClick={e => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl shadow-[0_24px_64px_-16px_rgba(0,0,0,0.35)] overflow-hidden"
        style={{
          background: 'var(--bg-card)', border: '1px solid var(--bg-border)',
          opacity: shown ? 1 : 0, transform: shown ? 'translateY(0)' : 'translateY(-8px)',
          transition: `opacity ${MODAL_ANIM}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${MODAL_ANIM}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }}>
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div>
            <h2 className={`${serif.className} text-[22px] leading-tight font-normal text-[var(--text-primary)]`}>
              {kind === 'deposit' ? 'Deposit Cash' : 'Withdraw Cash'}
            </h2>
            <p className="text-[13px] mt-1 text-[var(--text-secondary)]">Practice money for your demo account</p>
          </div>
          <button type="button" onClick={close} aria-label="Close"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors duration-150 ${FOCUS}`}>
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg-hover)]" role="tablist">
            {(['deposit', 'withdraw'] as const).map(k => {
              const on = k === kind
              return (
                <button key={k} type="button" role="tab" aria-selected={on} onClick={() => { setKind(k); setErr('') }}
                  className={`h-8 rounded-lg text-[13px] transition-colors duration-150 ${EASE} ${FOCUS} ${on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}` : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                  {k === 'deposit' ? 'Deposit' : 'Withdraw'}
                </button>
              )
            })}
          </div>

          <Field ref={inputRef} label="Amount" suffix="Rs" type="number" min="0" step="1000" inputMode="decimal"
            value={amount} onChange={e => { setAmount(e.target.value); setErr('') }} placeholder="e.g. 1000000" />

          <div className="flex flex-wrap gap-2">
            {kind === 'deposit'
              ? PRESETS.map(v => (
                  <button key={v} type="button" onClick={() => { setAmount(String(v)); setErr('') }}
                    className={`h-8 px-3 rounded-lg text-[13px] tabular-nums transition-colors duration-150 ${QUIET_BTN}`}>
                    + {compact(v, 0)}
                  </button>
                ))
              : cash > 0 && (
                  <button type="button" onClick={() => { setAmount(String(cash)); setErr('') }}
                    className={`h-8 px-3 rounded-lg text-[13px] transition-colors duration-150 ${QUIET_BTN}`}>
                    Withdraw all
                  </button>
                )}
          </div>

          <FormError err={err} />

          <div className="rounded-xl px-4 py-3 text-[13px] space-y-2 bg-[var(--bg-hover)]">
            <Row label="Current balance" value={fmtCash(cash)} />
            {valid && <Row label={kind === 'deposit' ? 'Deposit' : 'Withdrawal'} value={`${kind === 'deposit' ? '+' : '−'} ${fmtCash(a)}`}
              color={kind === 'deposit' ? '#16a34a' : '#dc2626'} />}
            <Row strong label="New balance" value={fmtCash(after)} color={after < 0 ? '#dc2626' : undefined} />
          </div>
        </div>

        <div className="flex gap-3 px-5 py-4 border-t border-[var(--bg-border)]">
          <button type="button" onClick={close} className={`flex-1 h-10 text-sm rounded-xl transition-colors duration-150 ${QUIET_BTN}`}>Cancel</button>
          <button type="submit" disabled={saving}
            className={`flex-1 h-10 text-sm rounded-xl font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-70 ${PRIMARY}`}>
            {saving ? <><Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> Saving…</> : kind === 'deposit' ? 'Deposit' : 'Withdraw'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

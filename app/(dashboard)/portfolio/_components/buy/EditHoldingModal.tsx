'use client'

// Edit a holding: quantity, average price and buy date
import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2, Pencil } from 'lucide-react'
import { serif, FOCUS } from '@/lib/ui/editorial'
import type { EnrichedHolding, OnEditHolding } from '../types'
import { fmtCash, todayStr } from '../format'
import { MODAL_ANIM, PRIMARY, QUIET_BTN, UP, DOWN } from '../styles'
import { Field, Row, Change } from '../ui'
import FormError from '../transaction/FormError'

export default function EditHoldingModal({ h, cash, onClose, onSave }: {
  h: EnrichedHolding; cash: number; onClose: () => void; onSave: OnEditHolding
}) {
  const [qty,    setQty]    = useState(String(h.quantity))
  const [avg,    setAvg]    = useState(h.average_price.toFixed(2))
  const [date,   setDate]   = useState(new Date(h.updated_at).toLocaleDateString('en-CA'))
  const [saving, setSaving] = useState(false)
  const [err,    setErr]    = useState('')
  const firstRef = useRef<HTMLInputElement>(null)

  const q = parseFloat(qty), a = parseFloat(avg)
  const oldCost = h.quantity * h.average_price
  const newCost = q > 0 && a > 0 ? q * a : null
  const diff = newCost != null ? newCost - oldCost : 0

  const [shown, setShown] = useState(false)
  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
    const t = setTimeout(() => firstRef.current?.focus(), 60)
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
    if (!(q > 0)) { setErr('Enter a valid quantity'); return }
    if (!(a > 0)) { setErr('Enter a valid average price'); return }
    if (!date || date > todayStr()) { setErr('Choose a date that is not in the future'); return }
    setSaving(true); setErr('')
    try { await onSave(h.id, q, a, date); close() }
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
          <div className="min-w-0">
            <h2 className={`${serif.className} text-[22px] leading-tight font-normal text-[var(--text-primary)]`}>Edit {h.symbol}</h2>
            <p className="text-[13px] mt-1 truncate text-[var(--text-secondary)]">{h.name}</p>
          </div>
          <button type="button" onClick={close} aria-label="Close"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors duration-150 ${FOCUS}`}>
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
            <Field ref={firstRef} label="Quantity" type="number" min="1" step="1" inputMode="numeric"
              value={qty} onChange={e => { setQty(e.target.value); setErr('') }} />
            <Field label="Average price" suffix="Rs" type="number" min="0" step="0.01" inputMode="decimal"
              value={avg} onChange={e => { setAvg(e.target.value); setErr('') }} />
          </div>
          <Field label="Buy date" type="date" max={todayStr()} value={date} onChange={e => setDate(e.target.value)} />

          <FormError err={err} />

          {newCost != null && (
            <div className="rounded-xl px-4 py-3 text-[13px] space-y-2 bg-[var(--bg-hover)]">
              <Row label="Quantity" value={<Change from={h.quantity.toLocaleString()} to={q.toLocaleString()} />} />
              <Row label="Cost" value={<Change from={fmtCash(oldCost)} to={fmtCash(newCost)} />} />
              {Math.abs(diff) >= 0.01 && (
                <Row strong label={diff > 0 ? 'Taken from cash' : 'Returned to cash'}
                  value={`${diff > 0 ? '−' : '+'} ${fmtCash(Math.abs(diff))}`} color={diff > 0 ? DOWN : UP} />
              )}
              {diff > cash + 0.005 && <p className="text-[12px] text-[#dc2626]">You have {fmtCash(cash)} in cash</p>}
              <p className="text-[11px] text-[var(--text-secondary)]">Holdings added before the cash account started don&apos;t change your cash</p>
            </div>
          )}
        </div>

        <div className="flex gap-3 px-5 py-4 border-t border-[var(--bg-border)]">
          <button type="button" onClick={close} className={`flex-1 h-10 text-sm rounded-xl transition-colors duration-150 ${QUIET_BTN}`}>Cancel</button>
          <button type="submit" disabled={saving}
            className={`flex-1 h-10 text-sm rounded-xl font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-70 ${PRIMARY}`}>
            {saving ? <><Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> Saving…</> : <><Pencil size={16} strokeWidth={1.5} /> Save changes</>}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

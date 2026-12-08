'use client'

// Dividend: cash received per share, less withholding tax. Holdings are unchanged.
import { useState, type RefObject } from 'react'
import { ACCENT } from '@/lib/ui/editorial'
import type { Picked, OnDividend } from '../types'
import { fmtPKR, todayStr } from '../format'
import { Field, Row } from '../ui'
import { TX_FORM_ID, num, type SubmitFn } from './config'
import FormError from './FormError'

export default function DividendForm({ pick, firstRef, date, setDate, err, submit, onDividend }: {
  pick: Picked; firstRef: RefObject<HTMLInputElement>
  date: string; setDate: (d: string) => void
  err: string; submit: SubmitFn; onDividend: OnDividend
}) {
  const held = pick.holding
  const [dps,    setDps]    = useState('')
  const [shares, setShares] = useState(held ? String(held.quantity) : '')
  const [taxPct, setTaxPct] = useState('15')

  const d = num(dps), s = num(shares), t = num(taxPct) || 0
  const preview = d > 0 && s > 0 ? (() => {
    const gross = d * s, tax = gross * (t / 100)
    return { gross, tax, net: gross - tax, yieldOnCost: held && held.average_price > 0 ? (d / held.average_price) * 100 : null }
  })() : null

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    submit(() => {
      if (!d || d <= 0)     return 'Enter the dividend per share'
      if (!s || s <= 0)     return 'Enter the number of shares'
      if (t < 0 || t > 100) return 'Tax must be between 0 and 100%'
      return () => onDividend(pick.symbol, held?.id ?? null, d, s, t, date)
    })
  }

  const muted = { color: 'var(--text-secondary)' }

  return (
    <form id={TX_FORM_ID} onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
        <Field ref={firstRef} label="Dividend per share" suffix="Rs" type="number" min="0.01" step="0.01" inputMode="decimal"
          value={dps} onChange={e => setDps(e.target.value)} placeholder="e.g. 5.00" />
        <Field label="Shares eligible" type="number" min="1" step="1" inputMode="numeric"
          value={shares} onChange={e => setShares(e.target.value)}
          placeholder="e.g. 1000"
          hint={held
            ? <>You hold <button type="button" className={`font-medium underline underline-offset-2 decoration-[var(--bg-border)] ${ACCENT}`} onClick={() => setShares(String(held.quantity))}>{held.quantity.toLocaleString()}</button></>
            : 'Shares you got the dividend on'} />
      </div>
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
        <Field label="Withholding tax" suffix="%" type="number" min="0" max="100" step="0.5" inputMode="decimal"
          value={taxPct} onChange={e => setTaxPct(e.target.value)} placeholder="15"
          hint="15% filer · 30% non-filer" />
        <Field label="Payment date" type="date" max={todayStr()} value={date} onChange={e => setDate(e.target.value)} />
      </div>

      <FormError err={err} />

      {preview && (
        <div className="rounded-xl px-4 py-3 text-[13px] space-y-2" style={{ background: 'var(--bg-hover)' }}>
          <Row label="Gross dividend" value={fmtPKR(preview.gross)} />
          {preview.tax > 0 && <Row label={`Withholding tax (${t}%)`} value={`− ${fmtPKR(preview.tax)}`} color="#dc2626" />}
          <Row strong label="Net received" value={fmtPKR(preview.net)} color="#16a34a" />
          {!held && (
            <p className="text-[11px]" style={muted}>
              <span className="font-medium" style={{ color: 'var(--text-primary)' }}>{pick.symbol}</span> is not in your holdings: recorded in the Dividend tab only.
            </p>
          )}
          {preview.yieldOnCost != null && (
            <p className="text-[11px]" style={muted}>
              Yield on your cost: <span className="tabular-nums font-medium" style={{ color: 'var(--text-primary)' }}>{preview.yieldOnCost.toFixed(2)}%</span>
            </p>
          )}
        </div>
      )}
    </form>
  )
}

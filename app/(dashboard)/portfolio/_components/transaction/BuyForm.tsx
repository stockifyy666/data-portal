'use client'

// Buy: quantity, price, commission and date → adds to (or tops up) a holding
import { useState, useEffect, type RefObject } from 'react'
import type { Picked, OnBuy } from '../types'
import { fmtPKR, fmtCash, todayStr } from '../format'
import { Field, Row } from '../ui'
import { CommissionField, type Commission } from './commission'
import { TX_FORM_ID, num, type SubmitFn } from './config'
import FormError from './FormError'

export default function BuyForm({ pick, cash, firstRef, date, setDate, comm, err, submit, onBuy }: {
  pick: Picked; cash: number; firstRef: RefObject<HTMLInputElement>
  date: string; setDate: (d: string) => void
  comm: Commission; err: string; submit: SubmitFn; onBuy: OnBuy
}) {
  const [qty,   setQty]   = useState('')
  const [price, setPrice] = useState(pick.price > 0 ? pick.price.toFixed(2) : '')

  const q = num(qty), p = num(price)
  useEffect(() => { comm.autoMode(p, pick.symbol) }, [p, pick.symbol]) // eslint-disable-line react-hooks/exhaustive-deps
  const preview = q > 0 && p > 0 ? (() => {
    const investment = q * p, commRs = comm.commFor(q, p), total = investment + commRs
    return { investment, commRs, total, effective: total / q }
  })() : null

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    submit(() => {
      if (comm.invalid)   return comm.invalid
      if (!q || q <= 0)   return 'Enter a valid quantity'
      if (!p || p <= 0)   return 'Enter a valid buy price'
      if (q * p + comm.commFor(q, p) > cash + 0.005) return cash <= 0
        ? 'Your cash balance is empty. Deposit demo cash first'
        : `Not enough cash: you have ${fmtCash(cash)}`
      return () => onBuy(pick.symbol, q, p, comm.commFor(q, p), date)
    })
  }

  return (
    <form id={TX_FORM_ID} onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
        <Field ref={firstRef} label="Quantity" type="number" min="1" step="1" inputMode="numeric"
          value={qty} onChange={e => setQty(e.target.value)} placeholder="e.g. 500" />
        <Field label="Buy price" suffix="Rs" type="number" min="0.01" step="0.01" inputMode="decimal"
          value={price} onChange={e => setPrice(e.target.value)} placeholder="e.g. 265.00" />
      </div>
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
        <CommissionField c={comm} side="buy" />
        <Field label="Buy date" type="date" max={todayStr()} value={date} onChange={e => setDate(e.target.value)} />
      </div>

      <p className="text-[12px] -mt-1 text-[var(--text-secondary)]">
        Cash available <span className="tabular-nums text-[var(--text-primary)]">{fmtCash(cash)}</span>
        {q > 0 && p > 0 && cash > 0 && <> · up to <span className="tabular-nums text-[var(--text-primary)]">{Math.floor(cash / (p + comm.commFor(1, p))).toLocaleString('en-US')}</span> shares</>}
      </p>

      <FormError err={err} />

      {preview && (
        <div className="rounded-xl px-4 py-3 text-[13px] space-y-2" style={{ background: 'var(--bg-hover)' }}>
          <Row label="Investment" value={fmtPKR(preview.investment)} />
          {preview.commRs > 0 && <Row label={`Commission (${comm.label})`} value={`+ ${fmtPKR(preview.commRs)}`} color="#dc2626" />}
          <Row strong label="Total cost" value={fmtPKR(preview.total)} />
          <Row label="Cash after buying" value={fmtCash(cash - preview.total)} color={cash - preview.total < 0 ? '#dc2626' : undefined} />
          {preview.commRs > 0 && (
            <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Effective avg: <span className="tabular-nums font-medium" style={{ color: 'var(--text-primary)' }}>Rs {preview.effective.toFixed(2)}/share</span>
            </p>
          )}
        </div>
      )}
    </form>
  )
}

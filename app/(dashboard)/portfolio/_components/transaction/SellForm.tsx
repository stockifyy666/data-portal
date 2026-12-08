'use client'

// Sell: part or all of a holding → records the sale and reduces the holding
import { useState, useEffect, type RefObject } from 'react'
import { formatPrice } from '@/lib/utils/format'
import { ACCENT } from '@/lib/ui/editorial'
import type { EnrichedHolding, OnSell } from '../types'
import { fmtPKR, todayStr } from '../format'
import { Field, Row } from '../ui'
import { CommissionField, type Commission } from './commission'
import { TX_FORM_ID, num, type SubmitFn } from './config'
import FormError from './FormError'

export default function SellForm({ held, price: lastPrice, firstRef, date, setDate, comm, err, submit, onSell }: {
  held: EnrichedHolding; price: number; firstRef: RefObject<HTMLInputElement>
  date: string; setDate: (d: string) => void
  comm: Commission; err: string; submit: SubmitFn; onSell: OnSell
}) {
  const [qty,   setQty]   = useState(String(held.quantity))
  const [price, setPrice] = useState(lastPrice > 0 ? lastPrice.toFixed(2) : '')

  const q = num(qty), sp = num(price)
  useEffect(() => { comm.autoMode(sp, held.symbol) }, [sp, held.symbol]) // eslint-disable-line react-hooks/exhaustive-deps
  const preview = q > 0 && sp > 0 ? (() => {
    const cost = q * held.average_price, gross = q * sp, commRs = comm.commFor(q, sp)
    const pnl = gross - commRs - cost
    return { cost, gross, commRs, pnl, ret: cost > 0 ? (pnl / cost) * 100 : 0 }
  })() : null

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    submit(() => {
      if (comm.invalid)        return comm.invalid
      if (!q || q <= 0)        return 'Enter a valid quantity'
      if (q > held.quantity)   return `You hold ${held.quantity.toLocaleString()} shares`
      if (!sp || sp <= 0)      return 'Enter a valid sell price'
      return () => onSell(held.id, q, sp, comm.commFor(q, sp), date)
    })
  }

  return (
    <form id={TX_FORM_ID} onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
        <Field ref={firstRef} label="Quantity" type="number" min="1" max={held.quantity} step="1" inputMode="numeric"
          value={qty} onChange={e => setQty(e.target.value)}
          hint={<>Max <button type="button" className={`font-medium underline underline-offset-2 decoration-[var(--bg-border)] ${ACCENT}`} onClick={() => setQty(String(held.quantity))}>{held.quantity.toLocaleString()}</button></>} />
        <Field label="Sell price" suffix="Rs" type="number" min="0.01" step="0.01" inputMode="decimal"
          value={price} onChange={e => setPrice(e.target.value)} placeholder="e.g. 280.00"
          hint={held.ltp > 0 ? <>LTP {formatPrice(held.ltp)}</> : undefined} />
      </div>
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
        <CommissionField c={comm} side="sell" />
        <Field label="Sell date" type="date" max={todayStr()} value={date} onChange={e => setDate(e.target.value)} />
      </div>

      <FormError err={err} />

      {preview && (
        <div className="rounded-xl px-4 py-3 text-[13px] space-y-2" style={{ background: 'var(--bg-hover)' }}>
          <Row label="Cost basis" value={fmtPKR(preview.cost)} />
          <Row label="Gross proceeds" value={fmtPKR(preview.gross)} />
          {preview.commRs > 0 && <Row label={`Commission (${comm.label})`} value={`− ${fmtPKR(preview.commRs)}`} color="#dc2626" />}
          <Row strong label="Realized P&L"
            color={preview.pnl >= 0 ? '#16a34a' : '#dc2626'}
            value={<>{preview.pnl >= 0 ? '+' : ''}{fmtPKR(preview.pnl)} <span className="text-[10px] font-medium">({preview.pnl >= 0 ? '+' : ''}{preview.ret.toFixed(2)}%)</span></>} />
        </div>
      )}
    </form>
  )
}

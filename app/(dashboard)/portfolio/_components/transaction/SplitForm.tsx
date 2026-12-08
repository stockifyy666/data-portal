'use client'

// Split (or reverse split): more / fewer shares at a proportional average; total cost unchanged.
// Works for stocks you don't hold too (recorded only).
import { useState, type RefObject } from 'react'
import { ArrowRight, Split, Merge, Layers, Tag, Wallet } from 'lucide-react'
import { EASE, FOCUS } from '@/lib/ui/editorial'
import type { Picked, OnSplit } from '../types'
import { fmtPKR, todayStr } from '../format'
import { Field, Row, Change } from '../ui'
import { TX_FORM_ID, SPLIT_PRESETS, num, type SubmitFn } from './config'
import FormError from './FormError'

export default function SplitForm({ pick, firstRef, date, setDate, err, submit, onSplit }: {
  pick: Picked; firstRef: RefObject<HTMLInputElement>
  date: string; setDate: (d: string) => void
  err: string; submit: SubmitFn; onSplit: OnSplit
}) {
  const held = pick.holding
  const [ratioOld,    setRatioOld]    = useState('1')
  const [ratioNew,    setRatioNew]    = useState('2')
  const [splitShares, setSplitShares] = useState('')   // stock not in holdings: shares you had (optional)

  const a = num(ratioOld), b = num(ratioNew)
  const preview = a > 0 && b > 0 ? (() => {
    const f = b / a
    if (held) return { before: held.quantity, after: held.quantity * f, avgBefore: held.average_price, avgAfter: held.average_price / f, cost: held.quantity * held.average_price }
    const had = num(splitShares)
    return { before: had > 0 ? had : null, after: had > 0 ? had * f : null, avgBefore: null, avgAfter: null, cost: null }
  })() : null

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    submit(() => {
      if (!a || !b || a <= 0 || b <= 0) return 'Enter both sides of the split ratio'
      if (a === b)                      return 'The ratio must change the share count'
      const had = num(splitShares)
      if (!held && splitShares && !(had > 0)) return 'Enter the shares you had, or leave it empty'
      return () => onSplit(pick.symbol, held?.id ?? null, a, b, held ? null : (had > 0 ? had : null), date)
    })
  }

  const dateField = <Field label="Split date (ex-date)" type="date" max={todayStr()} value={date} onChange={e => setDate(e.target.value)} />
  const muted = { color: 'var(--text-secondary)' }

  return (
    <form id={TX_FORM_ID} onSubmit={onSubmit} className="space-y-4">
      <div>
        <p className="text-[13px] mb-2" style={muted}>Common ratios</p>
        <div className="flex flex-wrap gap-1.5">
          {SPLIT_PRESETS.map(([pa, pb]) => {
            const on = a === pa && b === pb
            return (
              <button key={`${pa}-${pb}`} type="button" onClick={() => { setRatioOld(String(pa)); setRatioNew(String(pb)) }}
                title={pb > pa ? `Every ${pa} share${pa > 1 ? 's' : ''} becomes ${pb}` : `Every ${pa} shares merge into ${pb}`}
                aria-pressed={on}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[13px] tabular-nums border transition-colors duration-150 ${EASE} ${FOCUS} ${on ? 'bg-[var(--bg-card)] border-[#986300] dark:border-[#FEA500] text-[var(--text-primary)] font-medium' : 'bg-[var(--bg-hover)] border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-card)]'}`}>
                {pb < pa ? <Merge size={14} strokeWidth={1.5} className="text-[var(--text-secondary)]" /> : <Split size={14} strokeWidth={1.5} className="text-[var(--text-secondary)]" />}
                {pa}
                <ArrowRight size={12} strokeWidth={1.5} className="text-[var(--text-secondary)]" />
                {pb}
                {pb < pa && <span className="text-[var(--text-secondary)]">Reverse</span>}
              </button>
            )
          })}
        </div>
      </div>
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
        <Field ref={firstRef} label="Old shares" type="number" min="1" step="1" inputMode="numeric"
          value={ratioOld} onChange={e => setRatioOld(e.target.value)} placeholder="1" />
        <Field label="New shares" type="number" min="1" step="1" inputMode="numeric"
          value={ratioNew} onChange={e => setRatioNew(e.target.value)} placeholder="2"
          hint={`Every ${ratioOld || '?'} share${a === 1 ? '' : 's'} become${a === 1 ? 's' : ''} ${ratioNew || '?'}`} />
      </div>
      {held ? dateField : (
        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
          <Field label="Shares you had" type="number" min="1" step="1" inputMode="numeric" placeholder="Optional"
            value={splitShares} onChange={e => setSplitShares(e.target.value)} hint="Before the split · optional" />
          {dateField}
        </div>
      )}

      <FormError err={err} />

      {preview && (
        <div className="rounded-xl px-4 py-3 text-[13px] space-y-2" style={{ background: 'var(--bg-hover)' }}>
          {preview.before != null && preview.after != null && (
            <Row label={<span className="inline-flex items-center gap-1.5"><Layers size={12} style={muted} />Shares</span>}
              value={<Change from={preview.before.toLocaleString()} to={(+preview.after.toFixed(4)).toLocaleString()} />} />
          )}
          {preview.avgBefore != null && preview.avgAfter != null && (
            <Row label={<span className="inline-flex items-center gap-1.5"><Tag size={12} style={muted} />Avg price</span>}
              value={<Change from={`Rs ${preview.avgBefore.toFixed(2)}`} to={`Rs ${preview.avgAfter.toFixed(2)}`} />} />
          )}
          {preview.cost != null ? (
            <Row strong label={<span className="inline-flex items-center gap-1.5"><Wallet size={12} style={muted} />Total cost <span className="font-medium" style={muted}>(unchanged)</span></span>}
              value={fmtPKR(preview.cost)} />
          ) : (
            <p className="text-[11px] leading-relaxed" style={muted}>
              <span className="font-medium" style={{ color: 'var(--text-primary)' }}>{pick.symbol}</span> is not in your holdings, so this split is only recorded in the Split tab. Your Buy tab won&apos;t change.
            </p>
          )}
        </div>
      )}
    </form>
  )
}

'use client'

// Commission for Buy and Sell: % of trade value, or Rs per share.
// Default: Rs/share for stocks priced Rs 20 or less, % above that. Once you pick a mode
// yourself for a stock, that choice stays (also when switching between Buy and Sell).
import { useState, useRef, useCallback } from 'react'

/** Price at or below which commission defaults to Rs per share */
export const PER_SHARE_MAX_PRICE = 20
import { Field } from '../ui'
import { num } from './config'

export function useCommission() {
  const [mode,     setModeRaw]  = useState<'pct' | 'share'>('pct')
  const symbolRef = useRef<string | null>(null)   // stock the form is showing
  const manualRef = useRef<string | null>(null)   // stock you last picked a mode for yourself
  const setMode = useCallback((m: 'pct' | 'share') => { manualRef.current = symbolRef.current; setModeRaw(m) }, [])
  /** Pick the default mode for this price, unless you already chose one for this stock */
  const autoMode = useCallback((price: number, symbol: string) => {
    symbolRef.current = symbol
    if (manualRef.current === symbol || !(price > 0)) return
    setModeRaw(price <= PER_SHARE_MAX_PRICE ? 'share' : 'pct')
  }, [])
  const [pct,      setPct]      = useState('0.15')
  const [perShare, setPerShare] = useState('0.03')
  const pctN = num(pct) || 0, shareN = num(perShare) || 0

  return {
    mode, setMode, autoMode,
    value:    mode === 'pct' ? pct : perShare,
    setValue: mode === 'pct' ? setPct : setPerShare,
    /** Commission in Rs for q shares at price p */
    commFor:  (q: number, p: number) => mode === 'pct' ? q * p * (pctN / 100) : q * shareN,
    label:    mode === 'pct' ? `${pctN}%` : `Rs ${shareN.toFixed(2)}/share`,
    /** Error message, or '' when the value is fine */
    invalid:  mode === 'pct' ? (pctN > 5 ? 'Commission looks too high (max 5%)' : '') : (shareN < 0 ? 'Enter a valid commission per share' : ''),
  }
}
export type Commission = ReturnType<typeof useCommission>

export function CommissionField({ c, side }: { c: Commission; side: 'buy' | 'sell' }) {
  const pct = c.mode === 'pct'
  const effect = side === 'buy' ? 'added to your cost' : 'taken from proceeds'
  const toggle = (
    <span className="inline-flex p-0.5 rounded-md" style={{ background: 'var(--bg-hover)' }}>
      {([['pct', '%'], ['share', 'Rs/share']] as const).map(([m, t]) => {
        const on = c.mode === m
        return (
          <button key={m} type="button" onClick={() => c.setMode(m)} aria-pressed={on}
            className={`px-1.5 h-[18px] leading-[18px] rounded text-[11px] transition-colors duration-150 ${on ? 'bg-[var(--bg-card)] text-[var(--text-primary)] font-medium shadow-[inset_0_0_0_1px_var(--bg-border)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>{t}</button>
        )
      })}
    </span>
  )
  return (
    <Field label="Commission" suffix={pct ? '%' : 'Rs'} type="number" min="0" inputMode="decimal"
      max={pct ? '5' : undefined} step="0.01"
      value={c.value} onChange={e => c.setValue(e.target.value)}
      placeholder={pct ? '0.15' : '0.03'}
      aside={toggle}
      hint={pct ? `% of trade value — ${effect}` : `Rupees per share — ${effect}`} />
  )
}

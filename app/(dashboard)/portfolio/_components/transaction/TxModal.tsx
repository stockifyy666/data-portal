'use client'

// "Add transaction" popup. It owns the shared parts (tabs, stock picker, date,
// commission, saving and errors); each tab's fields live in their own form:
// BuyForm, SellForm, SplitForm, DividendForm.
import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { serif, RAISED, EASE, FOCUS, ACCENT } from '@/lib/ui/editorial'
import type { StockQuote } from '@/types/market'
import type { EnrichedHolding, Picked, TxKind, OnBuy, OnSell, OnSplit, OnDividend } from '../types'
import { todayStr } from '../format'
import { MODAL_ANIM } from '../styles'
import { TX_TABS, type SubmitResult } from './config'
import { fromQuote, fromHolding } from './picked'
import { useCommission } from './commission'
import StockPicker from './StockPicker'
import ChosenStock from './ChosenStock'
import TxFooter from './TxFooter'
import BuyForm from './BuyForm'
import SellForm from './SellForm'
import SplitForm from './SplitForm'
import DividendForm from './DividendForm'

export interface TxModalProps {
  quotes:          StockQuote[]
  holdings:        EnrichedHolding[]
  cash:            number
  initialKind?:    TxKind
  initialHolding?: EnrichedHolding | null
  onClose:    () => void
  onBuy:      OnBuy
  onSell:     OnSell
  onSplit:    OnSplit
  onDividend: OnDividend
}

export default function TxModal({ quotes, holdings, cash, initialKind = 'buy', initialHolding, onClose, onBuy, onSell, onSplit, onDividend }: TxModalProps) {
  const [kind,   setKind]   = useState<TxKind>(initialKind)
  const [search, setSearch] = useState('')
  const [pick,   setPick]   = useState<Picked | null>(initialHolding ? fromHolding(initialHolding) : null)
  const [date,   setDate]   = useState(todayStr())
  const [saving, setSaving] = useState(false)
  const [err,    setErr]    = useState('')
  const comm     = useCommission()
  const inputRef = useRef<HTMLInputElement>(null)
  const firstRef = useRef<HTMLInputElement>(null)
  const tab = TX_TABS.find(t => t.kind === kind)!

  // Pick a stock; its form opens with sensible defaults
  function choose(p: Picked) {
    setPick(p); setErr('')
    setTimeout(() => firstRef.current?.focus(), 30)
  }

  // Switch tab: keep the chosen stock when it still makes sense (only Sell needs a holding)
  function switchKind(k: TxKind) {
    if (k === kind) return
    setKind(k); setErr('')
    if (!pick) { setTimeout(() => inputRef.current?.focus(), 30); return }
    const h = holdings.find(x => x.symbol === pick.symbol)
    const q = quotes.find(x => x.symbol === pick.symbol)
    if (k === 'sell') { if (h) choose(fromHolding(h)); else setPick(null) }
    else if (h)       choose(fromHolding(h))
    else if (q)       choose(fromQuote(q, holdings))
    else              setPick(null)
  }

  // Pop-in on open; fade out before the parent unmounts us
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
    const t = setTimeout(() => (initialHolding ? firstRef : inputRef).current?.focus(), 60)
    return () => { cancelAnimationFrame(r); clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const close = useCallback(() => { setShown(false); setTimeout(onClose, MODAL_ANIM) }, [onClose])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  // Every form calls this: shared date check, then the form's own checks, then save
  async function submit(build: () => SubmitResult) {
    if (!pick) { setErr('Please select a stock'); return }
    if (!date || date > todayStr()) { setErr('Choose a date that is not in the future'); return }
    const run = build()
    if (typeof run === 'string') { setErr(run); return }
    setSaving(true); setErr('')
    try { await run(); close() }
    catch (e: any) { setErr(e.message ?? 'Failed to save'); setSaving(false) }
  }

  const formProps = { firstRef, date, setDate, err, submit }
  // Remount the form when the tab or stock changes, so its fields start fresh
  const formKey = `${kind}-${pick?.symbol}`

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-start justify-center p-4 pt-[6vh] sm:pt-[8vh]"
      style={{ background: shown ? 'rgba(8,10,16,0.5)' : 'rgba(8,10,16,0)', transition: `background ${MODAL_ANIM}ms ease` }}
      onClick={close}>
      <div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl shadow-[0_24px_64px_-16px_rgba(0,0,0,0.35)] overflow-hidden flex flex-col max-h-[86dvh] sm:max-h-[84vh]"
        style={{
          background: 'var(--bg-card)', border: '1px solid var(--bg-border)',
          opacity:   shown ? 1 : 0,
          transform: shown ? 'translateY(0)' : 'translateY(-8px)',
          transition: `opacity ${MODAL_ANIM}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${MODAL_ANIM}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-1 shrink-0">
          <div>
            <h2 className={`${serif.className} text-[22px] leading-tight font-normal`} style={{ color: 'var(--text-primary)' }}>{tab.title}</h2>
            <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
              {pick ? `Step 2 of 2 · ${tab.step2}` : kind === 'buy' ? 'Step 1 of 2 · Choose a stock' : 'Step 1 of 2 · Choose one of your holdings'}
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className={`w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors duration-150 ${FOCUS}`} style={{ color: 'var(--text-secondary)' }}>
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-4 shrink-0">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl" style={{ background: 'var(--bg-hover)' }} role="tablist">
            {TX_TABS.map(t => {
              const on = t.kind === kind
              const Icon = t.icon
              return (
                <button key={t.kind} type="button" onClick={() => switchKind(t.kind)} role="tab" aria-selected={on}
                  className={`min-w-0 flex items-center justify-center gap-1.5 h-8 rounded-lg text-[13px] transition-colors duration-150 ${EASE} ${FOCUS} ${on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}` : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                  <Icon size={16} strokeWidth={1.5} className={`shrink-0 hidden min-[400px]:block ${on ? ACCENT : ''}`} /> {t.label}
                </button>
              )
            })}
          </div>
        </div>

        {!pick ? (
          <StockPicker kind={kind} quotes={quotes} holdings={holdings} search={search} setSearch={setSearch}
            inputRef={inputRef} onPick={choose} onBuyInstead={() => switchKind('buy')} />
        ) : (
          <>
            <div className="px-5 py-4 space-y-4 overflow-y-auto flex-1">
              <ChosenStock pick={pick} onChange={() => { setPick(null); setErr(''); setTimeout(() => inputRef.current?.focus(), 30) }} />

              {kind === 'buy'      && <BuyForm      key={formKey} pick={pick} cash={cash} comm={comm} onBuy={onBuy} {...formProps} />}
              {kind === 'sell'     && pick.holding && (
                <SellForm key={formKey} held={pick.holding} price={pick.price} comm={comm} onSell={onSell} {...formProps} />
              )}
              {kind === 'split'    && <SplitForm    key={formKey} pick={pick} onSplit={onSplit} {...formProps} />}
              {kind === 'dividend' && <DividendForm key={formKey} pick={pick} onDividend={onDividend} {...formProps} />}
            </div>
            <TxFooter kind={kind} saving={saving} onCancel={close} />
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}

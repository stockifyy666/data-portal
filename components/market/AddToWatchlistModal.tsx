'use client'

// Popup on the Watchlist page: search PSX stocks and add them directly.
// Uses the cached quotes list (no extra API) and POST /api/watchlist.

import { useEffect, useMemo, useRef, useState } from 'react'
import { X, Search, Plus, Check, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { cachedFetch } from '@/lib/utils/clientCache'
import { formatPrice } from '@/lib/utils/format'
import SymbolLogo from '@/components/ui/SymbolLogo'
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'
import type { StockQuote } from '@/types/market'
import { serif, EASE, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'

const ANIM = 220   // ms

type Props = {
  open:     boolean
  onClose:  () => void
  existing: string[]          // symbols already in the watchlist
  onAdded:  () => void        // reload the page data
}

export default function AddToWatchlistModal({ open, onClose, existing, onAdded }: Props) {
  const [quotes, setQuotes] = useState<StockQuote[]>([])
  const [q,      setQ]      = useState('')
  const [adding, setAdding] = useState<string | null>(null)
  const [added,  setAdded]  = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  // Open/close animation: stay mounted while fading out
  const [mounted, setMounted] = useState(open)
  const [shown,   setShown]   = useState(false)
  useEffect(() => {
    if (open) {
      setMounted(true)
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
      return () => cancelAnimationFrame(r)
    }
    setShown(false)
    const t = setTimeout(() => setMounted(false), ANIM)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    setQ(''); setAdded([])
    cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 5 * 60_000)
      .then(j => setQuotes(j.quotes ?? [])).catch(() => {})
    setTimeout(() => inputRef.current?.focus(), 50)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const have = useMemo(() => new Set([...existing, ...added]), [existing, added])

  const results = useMemo(() => {
    const s = q.trim().toUpperCase()
    if (!s) return quotes.slice(0, 30)
    const starts = quotes.filter(x => x.symbol.startsWith(s))
    const rest   = quotes.filter(x => !x.symbol.startsWith(s) &&
      (x.symbol.includes(s) || (x.name ?? '').toUpperCase().includes(s)))
    return [...starts, ...rest].slice(0, 50)
  }, [q, quotes])

  async function add(x: StockQuote) {
    setAdding(x.symbol)
    try {
      const res = await fetch('/api/watchlist', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ symbol: x.symbol, addedPrice: x.price ?? 0 }),
      })
      if (res.ok) {
        setAdded(a => [...a, x.symbol])
        toast.success(`${x.symbol} added to watchlist`)
        onAdded()
      } else toast.error('Failed to add to watchlist')
    } catch { toast.error('Something went wrong') }
    setAdding(null)
  }

  if (!mounted) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[10vh]"
      style={{
        background: shown ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0)',
        transition: `background ${ANIM}ms ease`,
      }}
      onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="add-wl-title"
        className="w-full max-w-lg rounded-2xl overflow-hidden flex flex-col max-h-[75vh] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.35)]"
        style={{
          background: 'var(--bg-card)', border: '1px solid var(--bg-border)',
          opacity:   shown ? 1 : 0,
          transform: shown ? 'translateY(0)' : 'translateY(-8px)',
          transition: `opacity ${ANIM}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${ANIM}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
        onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-1">
          <h2 id="add-wl-title" className={`${serif.className} text-[22px] leading-tight font-normal text-[var(--text-primary)]`}>Add to watchlist</h2>
          <button onClick={onClose} aria-label="Close"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 py-4">
          <div className={`flex items-center gap-2 px-3 h-10 rounded-xl border border-[var(--bg-border)] bg-[var(--bg-hover)] focus-within:border-[#986300] dark:focus-within:border-[#FEA500] transition-colors duration-150 ${EASE}`}>
            <Search size={16} strokeWidth={1.5} className="text-[var(--text-secondary)] shrink-0" />
            <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)}
              placeholder="Search" aria-label="Search by symbol or company"
              className="flex-1 bg-transparent outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]" />
          </div>
        </div>

        {/* Results */}
        <div className="overflow-y-auto px-3 pb-3">
          {quotes.length === 0 ? (
            <div className="py-10 flex justify-center"><Loader2 size={18} strokeWidth={1.5} className="animate-spin text-[var(--text-secondary)]" /></div>
          ) : results.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[var(--text-secondary)]">No stocks match “{q}”</p>
          ) : results.map(x => {
            const inList = have.has(x.symbol)
            return (
              <div key={x.symbol} className={`group flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE}`}>
                <SymbolLogo symbol={x.symbol} size={32} />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium flex items-center gap-2 text-[var(--text-primary)] ${ACCENT_HOVER} transition-colors duration-150`}>
                    {x.symbol}
                    {isKMI(x.indexKeys, x.symbol) && <KMIBadge />}
                  </p>
                  <p className="text-[12px] truncate text-[var(--text-secondary)]">{x.name}</p>
                </div>
                <span className="text-[13px] tabular-nums text-[var(--text-secondary)]">
                  {x.price ? formatPrice(x.price) : ''}
                </span>
                <button onClick={() => !inList && add(x)} disabled={inList || adding === x.symbol}
                  className={`h-8 min-w-[76px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-[13px] transition-colors duration-150 ${EASE} ${FOCUS} disabled:cursor-default
                    ${inList ? 'text-[var(--text-secondary)]' : 'border border-[var(--bg-border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[#986300] dark:hover:border-[#FEA500]'}`}>
                  {adding === x.symbol ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
                    : inList ? <><Check size={16} strokeWidth={1.5} className="text-[#16a34a]" /> Added</> : <><Plus size={16} strokeWidth={1.5} /> Add</>}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

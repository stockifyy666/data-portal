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
        backdropFilter: shown ? 'blur(3px)' : 'blur(0px)',
        transition: `background ${ANIM}ms ease, backdrop-filter ${ANIM}ms ease`,
      }}
      onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
        style={{
          background: 'var(--bg-card)', border: '1px solid var(--bg-border)',
          opacity:   shown ? 1 : 0,
          transform: shown ? 'translateY(0) scale(1)' : 'translateY(-12px) scale(0.96)',
          transition: `opacity ${ANIM}ms ease, transform ${ANIM}ms cubic-bezier(0.16, 1, 0.3, 1)`,
        }}
        onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--bg-border)' }}>
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>Add stocks to watchlist</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-[var(--bg-hover)]" style={{ color: 'var(--text-secondary)' }}>
            <X size={16} />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 py-3">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg"
            style={{ background: 'var(--bg-hover)', border: '1px solid var(--bg-border)' }}>
            <Search size={14} style={{ color: 'var(--text-muted)' }} />
            <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)}
              placeholder="Search by symbol or company name…"
              className="flex-1 bg-transparent outline-none text-sm"
              style={{ color: 'var(--text-primary)' }} />
          </div>
        </div>

        {/* Results */}
        <div className="overflow-y-auto px-2 pb-2">
          {quotes.length === 0 ? (
            <div className="py-10 flex justify-center"><Loader2 size={18} className="animate-spin" style={{ color: '#FEA500' }} /></div>
          ) : results.length === 0 ? (
            <p className="py-10 text-center text-xs" style={{ color: 'var(--text-secondary)' }}>No stocks match “{q}”</p>
          ) : results.map(x => {
            const inList = have.has(x.symbol)
            return (
              <div key={x.symbol} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-[var(--bg-hover)]">
                <SymbolLogo symbol={x.symbol} size={28} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    {x.symbol}
                    {isKMI(x.indexKeys, x.symbol) && <KMIBadge />}
                  </p>
                  <p className="text-xs font-medium truncate" style={{ color: 'color-mix(in srgb, var(--text-primary) 80%, transparent)' }}>{x.name}</p>
                </div>
                <span className="text-xs font-number" style={{ color: 'var(--text-secondary)' }}>
                  {x.price ? formatPrice(x.price) : ''}
                </span>
                <button onClick={() => !inList && add(x)} disabled={inList || adding === x.symbol}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-opacity disabled:cursor-default"
                  style={inList
                    ? { background: 'rgba(22,163,74,0.12)', color: '#16a34a' }
                    : { background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff' }}>
                  {adding === x.symbol ? <Loader2 size={12} className="animate-spin" />
                    : inList ? <><Check size={12} /> Added</> : <><Plus size={12} /> Add</>}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

'use client'

// Dashboard search: a field that opens an animated popup to search all PSX stocks
// and jump to a stock's page. Uses the cached quotes list (no extra API). Ctrl/⌘+K opens it.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPortal } from 'react-dom'
import { Search, X, Loader2, CornerDownLeft } from 'lucide-react'
import { cachedFetch } from '@/lib/utils/clientCache'
import { formatPrice, formatPercent, getChangeColor } from '@/lib/utils/format'
import SymbolLogo from '@/components/ui/SymbolLogo'
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'
import type { StockQuote } from '@/types/market'

const ANIM = 220   // ms

// variant 'field' = full search box (Dashboard banner); 'icon' = round icon button (mobile navbar)
export default function StockSearch({ variant = 'field' }: { variant?: 'field' | 'icon' }) {
  const router = useRouter()
  const [open,    setOpen]    = useState(false)
  const [mounted, setMounted] = useState(false)
  const [shown,   setShown]   = useState(false)
  const [quotes,  setQuotes]  = useState<StockQuote[]>([])
  const [q,       setQ]       = useState('')
  const [active,  setActive]  = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef  = useRef<HTMLDivElement>(null)

  // Ctrl/⌘+K anywhere on the dashboard (field only, so two mounted instances never both open)
  useEffect(() => {
    if (variant !== 'field') return
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [variant])

  // Open/close animation: stay mounted while fading out
  useEffect(() => {
    if (open) {
      setMounted(true); setQ(''); setActive(0)
      cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 5 * 60_000)
        .then(j => setQuotes(j.quotes ?? [])).catch(() => {})
      const r = requestAnimationFrame(() => requestAnimationFrame(() => { setShown(true); inputRef.current?.focus() }))
      return () => cancelAnimationFrame(r)
    }
    setShown(false)
    const t = setTimeout(() => setMounted(false), ANIM)
    return () => clearTimeout(t)
  }, [open])

  const results = useMemo(() => {
    const s = q.trim().toUpperCase()
    // Default (no search): most active Shariah-compliant (KMI) stocks; typing searches all stocks
    if (!s) return quotes.filter(x => isKMI(x.indexKeys, x.symbol))
      .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).slice(0, 30)
    const starts = quotes.filter(x => x.symbol.startsWith(s))
    const rest   = quotes.filter(x => !x.symbol.startsWith(s) &&
      (x.symbol.includes(s) || (x.name ?? '').toUpperCase().includes(s)))
    return [...starts, ...rest].slice(0, 50)
  }, [q, quotes])

  useEffect(() => { setActive(0) }, [q])
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function go(sym: string) { setOpen(false); router.push(`/stocks/${sym}`) }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') setOpen(false)
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter' && results[active]) go(results[active].symbol)
  }

  return (
    <>
      {/* Trigger: icon button (mobile navbar) or field */}
      {variant === 'icon' ? (
        <button onClick={() => setOpen(true)} aria-label="Search stocks"
          className="w-9 h-9 flex items-center justify-center rounded-full transition-colors active:scale-95"
          style={{ backgroundColor: '#FEA50018', border: '1px solid #FEA50055', color: '#FEA500' }}>
          <Search size={17} strokeWidth={2.5} />
        </button>
      ) : (
      <button onClick={() => setOpen(true)}
        className="group relative w-full lg:max-w-md rounded-xl border-[1.5px] pl-10 pr-3 py-2.5 text-sm font-semibold text-left
                   transition-all duration-150 hover:border-[#FEA500] hover:shadow-[0_0_0_3px_#FEA50022]"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: '#FEA50066', color: 'var(--text-secondary)',
                 boxShadow: '0 2px 10px -4px rgba(254,165,0,0.35)' }}>
        <Search size={16} strokeWidth={2.5} className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: '#FEA500' }} />
        <span className="block truncate">Search stocks by symbol or name…</span>
      </button>
      )}

      {/* Portal to <body> so a parent's sticky/z-index (e.g. the navbar) can't trap the popup */}
      {mounted && createPortal(
        <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[10vh]"
          style={{
            background: shown ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0)',
            backdropFilter: shown ? 'blur(3px)' : 'blur(0px)',
            transition: `background ${ANIM}ms ease, backdrop-filter ${ANIM}ms ease`,
          }}
          onClick={() => setOpen(false)}>
          <div className="w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
            style={{
              background: 'var(--bg-card)', border: '1px solid var(--bg-border)',
              opacity:   shown ? 1 : 0,
              transform: shown ? 'translateY(0) scale(1)' : 'translateY(-12px) scale(0.96)',
              transition: `opacity ${ANIM}ms ease, transform ${ANIM}ms cubic-bezier(0.16, 1, 0.3, 1)`,
            }}
            onClick={e => e.stopPropagation()}>
            {/* Search input */}
            <div className="flex items-center gap-2 px-4 py-3 border-b" style={{ borderColor: 'var(--bg-border)' }}>
              <Search size={16} style={{ color: 'var(--text-muted)' }} />
              <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKeyDown}
                placeholder="Search by symbol or company name…"
                className="flex-1 bg-transparent outline-none text-sm"
                style={{ color: 'var(--text-primary)' }} />
              <button onClick={() => setOpen(false)} className="p-1 rounded hover:bg-[var(--bg-hover)]" style={{ color: 'var(--text-secondary)' }}>
                <X size={16} />
              </button>
            </div>

            {!q.trim() && quotes.length > 0 && (
              <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Most active · Shariah compliant
              </p>
            )}

            {/* Results */}
            <div ref={listRef} className="overflow-y-auto px-2 py-2">
              {quotes.length === 0 ? (
                <div className="py-10 flex justify-center"><Loader2 size={18} className="animate-spin" style={{ color: '#FEA500' }} /></div>
              ) : results.length === 0 ? (
                <p className="py-10 text-center text-xs" style={{ color: 'var(--text-secondary)' }}>No stocks match “{q}”</p>
              ) : results.map((x, i) => (
                <button key={x.symbol} data-i={i} onClick={() => go(x.symbol)} onMouseEnter={() => setActive(i)}
                  className="w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left"
                  style={{ background: i === active ? 'var(--bg-hover)' : 'transparent' }}>
                  <SymbolLogo symbol={x.symbol} size={28} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                      {x.symbol}
                      {isKMI(x.indexKeys, x.symbol) && <KMIBadge />}
                    </p>
                    <p className="text-xs font-medium truncate" style={{ color: 'color-mix(in srgb, var(--text-primary) 80%, transparent)' }}>{x.name}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-number font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {x.price ? formatPrice(x.price) : '—'}
                    </p>
                    <p className={`text-[11px] font-number ${getChangeColor(x.changePct ?? 0)}`}>
                      {formatPercent(x.changePct ?? 0)}
                    </p>
                  </div>
                  {i === active && <CornerDownLeft size={13} style={{ color: 'var(--text-muted)' }} />}
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

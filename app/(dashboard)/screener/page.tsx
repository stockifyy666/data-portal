'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Link                             from 'next/link'
import { Search, X, ArrowUp, ArrowDown, ArrowUpDown, ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react'
import { formatPrice, formatPercent, formatVolume } from '@/lib/utils/format'
import { serif, PANEL, RAISED, EASE, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'
import { cachedFetch } from '@/lib/utils/clientCache'
import type { StockQuote }              from '@/types/market'
import KMIBadge, { isKMI }             from '@/components/ui/KMIBadge'
import SymbolLogo                        from '@/components/ui/SymbolLogo'
import { isRightSymbol } from '@/lib/utils/rights'

type Filters = {
  minPrice:   string
  maxPrice:   string
  minChange:  string
  maxChange:  string
  minVolume:  string
  minEps:     string
  maxPE:      string
  minDps:     string
  onlyXDiv:   boolean
}

const DEFAULT_FILTERS: Filters = {
  minPrice: '', maxPrice: '', minChange: '', maxChange: '', minVolume: '',
  minEps: '', maxPE: '', minDps: '', onlyXDiv: false,
}

const UP = '#16a34a', DOWN = '#dc2626'
const QUIET = `inline-flex items-center gap-1 h-8 px-3 rounded-lg text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-40 disabled:pointer-events-none`

function FilterInput({
  label, value, onChange, placeholder = 'Any',
}: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="block">
      <span className="text-[13px] block mb-1.5" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </span>
      <input
        type="number"
        inputMode="decimal"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full rounded-lg px-3 py-2 text-sm tabular-nums border border-[var(--bg-border)] bg-[var(--bg-card)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors duration-150 ${EASE} hover:bg-[var(--bg-hover)] focus:border-[#FEA500]`}
      />
    </label>
  )
}

type SortKey = 'price' | 'changePct' | 'volume' | 'eps' | 'pe' | 'dps'
type SortDir = 'asc' | 'desc'

export default function ScreenerPage() {
  const [quotes,      setQuotes]      = useState<StockQuote[]>([])
  const [loading,     setLoading]     = useState(true)
  const [filters,     setFilters]     = useState<Filters>(DEFAULT_FILTERS)
  const [search,      setSearch]      = useState('')
  const [sortKey,     setSortKey]     = useState<SortKey | null>(null)
  const [sortDir,     setSortDir]     = useState<SortDir>('desc')
  const [searchFocus, setSearchFocus] = useState(false)
  const [page,        setPage]        = useState(1)
  const [pageSize,    setPageSize]    = useState(50)
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleSearchFocus = useCallback(() => {
    if (blurTimer.current) clearTimeout(blurTimer.current)
    setSearchFocus(true)
  }, [])

  const handleSearchBlur = useCallback(() => {
    blurTimer.current = setTimeout(() => setSearchFocus(false), 150)
  }, [])

  const dropResults = useMemo(() => {
    if (!search.trim()) return []
    const q = search.trim().toUpperCase()
    return quotes
      .filter(s => s.price > 0 && (s.symbol.includes(q) || s.name.toUpperCase().includes(q)))
      .slice(0, 8)
  }, [search, quotes])

  function handleSort(key: SortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  useEffect(() => {
    cachedFetch<{ quotes: StockQuote[] }>('/api/market/screener', 60 * 60_000)
      .then(json => { if (json.quotes) setQuotes(json.quotes) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const results = useMemo(() => {
    const q = search.trim().toUpperCase()
    const filtered = quotes.filter(s => {
      if (s.price <= 0) return false
      if (/\(R\d*\)|\bRight\b/i.test(s.name) || isRightSymbol(s.symbol)) return false
      if (q && !s.symbol.includes(q) && !s.name.toUpperCase().includes(q)) return false
      if (filters.minPrice  && s.price     < parseFloat(filters.minPrice))  return false
      if (filters.maxPrice  && s.price     > parseFloat(filters.maxPrice))  return false
      if (filters.minChange && s.changePct < parseFloat(filters.minChange)) return false
      if (filters.maxChange && s.changePct > parseFloat(filters.maxChange)) return false
      if (filters.minVolume && s.volume    < parseFloat(filters.minVolume)) return false
      if (filters.minEps    && s.eps       < parseFloat(filters.minEps))    return false
      if (filters.minDps    && s.dps       < parseFloat(filters.minDps))    return false
      if (filters.maxPE) {
        const pe = s.eps > 0 ? s.price / s.eps : null
        if (pe === null || pe > parseFloat(filters.maxPE)) return false
      }
      if (filters.onlyXDiv && !s.xd) return false
      return true
    })
    if (!sortKey) return filtered
    return [...filtered].sort((a, b) => {
      let av: number, bv: number
      if (sortKey === 'price')     { av = a.price;    bv = b.price }
      else if (sortKey === 'changePct') { av = a.changePct; bv = b.changePct }
      else if (sortKey === 'volume')    { av = a.volume;    bv = b.volume }
      else if (sortKey === 'eps')       { av = a.eps;       bv = b.eps }
      else if (sortKey === 'pe')        { av = a.eps > 0 ? a.price / a.eps : -Infinity; bv = b.eps > 0 ? b.price / b.eps : -Infinity }
      else                              { av = a.dps;       bv = b.dps }
      return sortDir === 'asc' ? av - bv : bv - av
    })
  }, [quotes, filters, search, sortKey, sortDir])

  // Pagination: reset to page 1 when filters, search, sort or page size change
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize))
  useEffect(() => { setPage(1) }, [filters, search, sortKey, sortDir, pageSize])
  useEffect(() => { if (page > totalPages) setPage(totalPages) }, [page, totalPages])

  function update<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters(prev => ({ ...prev, [key]: value }))
  }

  const PRICE_FILTERS = [
    { label: 'Min price', key: 'minPrice' as const },
    { label: 'Max price', key: 'maxPrice' as const },
  ]

  const FUND_FILTERS = [
    { label: 'Min EPS',      key: 'minEps' as const },
    { label: 'Max P/E',      key: 'maxPE' as const },
    { label: 'Min DPS (Rs)', key: 'minDps' as const },
  ]

  const COLS: { label: string; key?: SortKey; right?: boolean }[] = [
    { label: 'Symbol' }, { label: 'Name' },
    { label: 'Price',    key: 'price',     right: true },
    { label: '% change', key: 'changePct', right: true },
    { label: 'Volume',   key: 'volume',    right: true },
    { label: 'EPS',      key: 'eps',       right: true },
    { label: 'P/E',      key: 'pe',        right: true },
    { label: 'DPS',      key: 'dps',       right: true },
  ]
  const active = Object.entries(filters).filter(([, v]) => v !== '' && v !== false).length

  return (
    <div className="space-y-6 animate-data">
      <div>
        <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.01em] font-normal`}
            style={{ color: 'var(--text-primary)' }}>Screener</h1>
        <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
          Filter PSX stocks by price and fundamentals
        </p>
      </div>

      {/* Search by symbol / company name */}
      <div className="relative" style={{ zIndex: 50 }}>
        <Search size={16} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-secondary)', zIndex: 1 }} />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          onFocus={handleSearchFocus}
          onBlur={handleSearchBlur}
          placeholder="Search"
          aria-label="Search by symbol or company name"
          className={`w-full pl-9 pr-10 py-2.5 rounded-xl border border-[var(--bg-border)] bg-[var(--bg-card)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors duration-150 ${EASE} focus:border-[#FEA500]`}
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors ${FOCUS}`}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        )}

        {/* Search dropdown */}
        {searchFocus && dropResults.length > 0 && (
          <div className={`absolute left-0 right-0 top-full mt-1.5 rounded-xl p-1 border border-[var(--bg-border)] bg-[var(--bg-card)] overflow-hidden ${RAISED}`}
               style={{ zIndex: 60 }}>
            {dropResults.map(q => {
              const up = q.changePct >= 0
              return (
                <Link
                  key={q.symbol}
                  href={`/stocks/${q.symbol}`}
                  prefetch={false}
                  className={`group flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}
                  onMouseDown={e => e.preventDefault()}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <SymbolLogo symbol={q.symbol} size={32} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className={`text-sm font-medium text-[var(--text-primary)] transition-colors ${ACCENT_HOVER}`}>{q.symbol}</span>
                        {isKMI(q.indexKeys, q.symbol) && <KMIBadge />}
                      </div>
                      <span className="text-[12px] truncate max-w-[260px] block" style={{ color: 'var(--text-secondary)' }}>{q.name}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-4 tabular-nums">
                    <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
                      {q.price.toFixed(2)}
                    </p>
                    <p className="text-[12px]" style={{ color: up ? UP : DOWN }}>
                      {up ? '+' : ''}{(q.changePct * 100).toFixed(2)}%
                    </p>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>

      {/* Filters */}
      <section className={PANEL}>
        <div className="flex items-end justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-[var(--bg-border)]">
          <div>
            <h2 className={`${serif.className} text-[22px] leading-tight font-normal`} style={{ color: 'var(--text-primary)' }}>Filters</h2>
            <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
              {active === 0 ? 'None applied' : `${active} applied`}
            </p>
          </div>
          <button onClick={() => setFilters(DEFAULT_FILTERS)} disabled={active === 0}
            className={`${QUIET} border border-[var(--bg-border)]`}>
            Reset filters
          </button>
        </div>

        <div className="grid lg:grid-cols-[2fr_3fr]">
          <div className="px-5 sm:px-6 py-5 border-b lg:border-b-0 lg:border-r border-[var(--bg-border)]">
            <h3 className="text-[13px] font-medium mb-3" style={{ color: 'var(--text-primary)' }}>Price</h3>
            <div className="grid grid-cols-2 gap-3">
              {PRICE_FILTERS.map(f => (
                <FilterInput key={f.key} label={f.label} value={filters[f.key]} onChange={v => update(f.key, v)} />
              ))}
            </div>
          </div>
          <div className="px-5 sm:px-6 py-5">
            <h3 className="text-[13px] font-medium mb-3" style={{ color: 'var(--text-primary)' }}>Fundamentals</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {FUND_FILTERS.map(f => (
                <FilterInput key={f.key} label={f.label} value={filters[f.key]} onChange={v => update(f.key, v)} />
              ))}
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer mt-4">
              <input
                type="checkbox"
                checked={filters.onlyXDiv}
                onChange={e => update('onlyXDiv', e.target.checked)}
                className={`w-4 h-4 rounded accent-[#FEA500] ${FOCUS}`}
              />
              <span className="text-[13px]" style={{ color: 'var(--text-primary)' }}>
                Ex-dividend only
              </span>
            </label>
          </div>
        </div>
        <p className="px-5 sm:px-6 py-3 text-[12px] border-t border-[var(--bg-border)]" style={{ color: 'var(--text-secondary)' }}>
          P/E is price ÷ EPS · EPS and DPS come from annual fundamentals (Capital Stake)
        </p>
      </section>

      {/* Results */}
      <section className={`${PANEL} p-4 sm:p-5`}>
        <div className="flex items-end justify-between gap-3 mb-4 px-1">
          <h2 className={`${serif.className} text-[22px] leading-tight font-normal`} style={{ color: 'var(--text-primary)' }}>Results</h2>
          <p className="text-[13px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {loading ? 'Loading' : `${results.length.toLocaleString()} of ${quotes.length.toLocaleString()} stocks match`}
          </p>
        </div>

        <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="bg-[var(--bg-hover)]">
              {COLS.map(col => {
                const on = col.key && sortKey === col.key
                return (
                  <th key={col.label}
                      aria-sort={on ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                      className={`py-2.5 px-3 text-[12px] font-normal whitespace-nowrap text-[var(--text-secondary)] first:rounded-l-lg last:rounded-r-lg ${col.right ? 'text-right' : 'text-left'}`}>
                    {col.key ? (
                      <button
                        onClick={() => handleSort(col.key!)}
                        aria-label={`Sort by ${col.label}`}
                        className={`inline-flex items-center gap-1 transition-colors ${FOCUS} rounded ${on ? 'text-[var(--text-primary)]' : 'hover:text-[var(--text-primary)]'}`}>
                        {col.label}
                        {on
                          ? (sortDir === 'asc' ? <ArrowUp size={12} strokeWidth={1.5} /> : <ArrowDown size={12} strokeWidth={1.5} />)
                          : <ArrowUpDown size={12} strokeWidth={1.5} style={{ opacity: 0.5 }} />}
                      </button>
                    ) : col.label}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--bg-border)' }}>
                  {COLS.map((_, j) => (
                    <td key={j} className="py-4 px-3">
                      <div className="h-3 rounded" style={{ backgroundColor: 'var(--bg-hover)' }} />
                    </td>
                  ))}
                </tr>
              ))
            ) : results.length === 0 ? (
              <tr>
                <td colSpan={COLS.length} className="text-center py-12 text-sm"
                    style={{ color: 'var(--text-secondary)' }}>
                  No stocks match these filters
                </td>
              </tr>
            ) : (
              results.slice((page - 1) * pageSize, page * pageSize).map(q => {
                const pe = q.eps > 0 ? (q.price / q.eps).toFixed(1) : '—'
                return (
                  <tr key={q.symbol}
                      className={`group border-b border-[var(--bg-border)] last:border-b-0 hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE}`}>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-3">
                        <SymbolLogo symbol={q.symbol} size={32} />
                        <Link href={`/stocks/${q.symbol}`}
                              prefetch={false}
                              className={`font-medium text-[var(--text-primary)] transition-colors duration-150 ${ACCENT_HOVER} ${FOCUS} rounded`}>
                          {q.symbol}
                        </Link>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 max-w-[220px] truncate">
                      <Link href={`/stocks/${q.symbol}`} prefetch={false} tabIndex={-1}
                            className="hover:text-[var(--text-primary)] transition-colors duration-150"
                            style={{ color: 'var(--text-secondary)' }}>{q.name}</Link>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                        style={{ color: 'var(--text-primary)' }}>{formatPrice(q.price)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                        style={{ color: q.changePct > 0 ? UP : q.changePct < 0 ? DOWN : 'var(--text-secondary)' }}>
                      {formatPercent(q.changePct)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                        style={{ color: 'var(--text-secondary)' }}>{formatVolume(q.volume)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                        style={{ color: q.eps > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                      {q.eps > 0 ? q.eps.toFixed(2) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                        style={{ color: q.eps > 0 ? 'var(--text-secondary)' : 'var(--text-muted)' }}>{pe}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                        style={{ color: q.dps > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                      {q.dps > 0 ? q.dps.toFixed(2) : '—'}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
        </div>

        {/* Pagination */}
        {!loading && results.length > 0 && (
          <div className="mt-4 pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--bg-border)]">
            <div className="flex items-center gap-4 text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              <span>
                {((page - 1) * pageSize + 1).toLocaleString()}–{Math.min(page * pageSize, results.length).toLocaleString()} of {results.length.toLocaleString()}
              </span>
              <label className="inline-flex items-center gap-2">
                Rows
                <select value={pageSize} onChange={e => setPageSize(Number(e.target.value))}
                  className={`h-8 rounded-lg px-2 text-[13px] tabular-nums outline-none cursor-pointer border border-[var(--bg-border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors ${FOCUS}`}>
                  {[25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            </div>

            {totalPages > 1 && (
            <div className="flex items-center gap-1 flex-wrap">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} aria-label="Previous page" className={QUIET}>
                <ChevronLeft size={16} strokeWidth={1.5} /> Prev
              </button>
              {(() => {
                // 1 … (page-1) page (page+1) … last
                const set = new Set([1, totalPages, page - 1, page, page + 1].filter(n => n >= 1 && n <= totalPages))
                const nums = Array.from(set).sort((a, b) => a - b)
                const out: (number | 'gap')[] = []
                nums.forEach((n, i) => { if (i && n - nums[i - 1] > 1) out.push('gap'); out.push(n) })
                return out.map((n, i) => n === 'gap'
                  ? <span key={`g${i}`} className="px-1 inline-flex items-center" style={{ color: 'var(--text-secondary)' }} aria-hidden="true"><MoreHorizontal size={16} strokeWidth={1.5} /></span>
                  : (
                    <button key={n} onClick={() => setPage(n)} aria-current={n === page ? 'page' : undefined}
                      className={`min-w-8 h-8 px-2 rounded-lg text-[13px] tabular-nums transition-colors duration-150 ${EASE} ${FOCUS} ${
                        n === page ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium shadow-[inset_0_0_0_1px_var(--bg-border)]'
                                   : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'}`}>
                      {n}
                    </button>
                  ))
              })()}
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} aria-label="Next page" className={QUIET}>
                Next <ChevronRight size={16} strokeWidth={1.5} />
              </button>
            </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Link                             from 'next/link'
import { Search, X, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, Check, Plus, Loader2, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'
import toast from 'react-hot-toast'
import { formatPrice, formatVolume }    from '@/lib/utils/format'
import { cachedFetch }                  from '@/lib/utils/clientCache'
import StockStatusChip from '@/components/ui/StockStatusChip'
import KMIBadge                         from '@/components/ui/KMIBadge'
import SymbolLogo                        from '@/components/ui/SymbolLogo'
import type { MergedStock }             from '@/types/capitalstake'
import { isRightSymbol } from '@/lib/utils/rights'
import { PANEL, EASE, FOCUS } from '@/lib/ui/editorial'

type UATStock = MergedStock

const INDEX_OPTIONS = [
  { value: '',         label: 'All Indices' },
  { value: 'KSE100',  label: 'KSE-100'     },
  { value: 'KSE30',   label: 'KSE-30'      },
  { value: 'KMI30',   label: 'KMI-30'      },
  { value: 'KMIALLSHR', label: 'KMI All Share' },
  { value: 'ALLSHR',  label: 'All Share'   },
]

export const SECTOR_NAMES: Record<string, string> = {
  '0801': 'Automobiles',           '0802': 'Auto Parts & Accessories',
  '0803': 'Cable & Electrical',    '0804': 'Cement',
  '0805': 'Chemical',              '0806': 'Closed-End Mutual Fund',
  '0807': 'Commercial Banks',      '0808': 'Engineering',
  '0809': 'Fertilizers',           '0810': 'Food & Personal Care',
  '0811': 'Glass & Ceramics',      '0812': 'Insurance',
  '0813': 'Investment Companies',  '0814': 'Jute',
  '0815': 'Leasing Companies',     '0816': 'Leather & Tanneries',
  '0818': 'Miscellaneous',         '0819': 'Modarbas',
  '0820': 'Oil & Gas Exploration', '0821': 'Oil & Gas Marketing',
  '0822': 'Paper & Board',         '0823': 'Pharmaceuticals',
  '0824': 'Power Generation',      '0825': 'Refinery',
  '0826': 'Sugar & Allied',        '0827': 'Synthetic & Rayon',
  '0828': 'Technology & Comm.',    '0829': 'Textile Composite',
  '0830': 'Textile Spinning',      '0831': 'Textile Weaving',
  '0832': 'Tobacco',               '0833': 'Transport',
  '0834': 'Vanaspati & Allied',    '0835': 'Woolen',
  '0836': 'REIT',                  '0837': 'ETFs',
  '0838': 'Real Estate',           '0839': 'Textile (Other)',
}

export function FilterSelect({
  value, onChange, options, solid = false,
}: {
  solid?: boolean   // near-opaque menu, for use over busy/colourful content (heatmap)
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  const [open, setOpen] = useState(false)
  const ref    = useRef<HTMLDivElement>(null)
  const active = value !== ''
  const current = options.find(o => o.value === value) ?? options[0]
  // Type-to-filter: letters typed while the list is open narrow it down
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const shown = q ? options.filter(o => o.label.toLowerCase().includes(q)) : options

  useEffect(() => { if (!open) setQuery('') }, [open])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); return }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Backspace') { e.preventDefault(); setQuery(v => v.slice(0, -1)); return }
      if (e.key === 'Enter') {
        e.preventDefault()
        setQuery(cur => {
          const qq = cur.trim().toLowerCase()
          const first = qq ? options.find(o => o.label.toLowerCase().includes(qq)) : undefined
          if (first) { onChange(first.value); setOpen(false) }
          return cur
        })
        return
      }
      if (e.key.length === 1 && /[\p{L}\p{N} &\-.]/u.test(e.key)) { e.preventDefault(); setQuery(v => v + e.key) }
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border pl-3.5 pr-3 py-2 text-sm cursor-pointer transition-colors duration-150 ${EASE} ${FOCUS}
          ${open ? 'border-[#986300] dark:border-[#FEA500] bg-[var(--bg-card)]' : 'border-[var(--bg-border)] hover:bg-[var(--bg-hover)]'}
          ${active ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]' : 'bg-[var(--bg-card)] text-[var(--text-secondary)]'}`}>
        <span className="flex items-center gap-2 min-w-0">
          {active && <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[#986300] dark:bg-[#FEA500]" aria-hidden />}
          <span className="truncate">{current?.label}</span>
        </span>
        <ChevronDown size={16} strokeWidth={1.5} className={`shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${EASE} ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul role="listbox"
          className={`absolute left-0 right-0 sm:right-auto mt-2 z-[70] sm:min-w-[max(100%,240px)] sm:w-max sm:max-w-[320px] max-h-[min(440px,65vh)] overflow-y-auto rounded-xl p-1 border border-[var(--bg-border)] bg-[var(--bg-card)] ${solid ? 'shadow-[0_16px_40px_-12px_rgba(0,0,0,0.35)]' : 'shadow-[0_16px_40px_-12px_rgba(0,0,0,0.25)]'}`}>
          {query && (
            <li className="px-3 pt-2 pb-2 text-[12px] flex items-center justify-between gap-2 text-[var(--text-secondary)]">
              <span>Filter: <span className="font-medium text-[var(--text-primary)]">{query}</span></span>
              <button type="button" onClick={() => setQuery('')} className="hover:text-[var(--text-primary)] transition-colors duration-150">Clear</button>
            </li>
          )}
          {shown.length === 0 && (
            <li className="px-3 py-3 text-sm text-[var(--text-secondary)]">No match</li>
          )}
          {shown.map(o => {
            const on = o.value === value
            return (
              <li key={o.value} role="option" aria-selected={on}>
                <button type="button" onClick={() => { onChange(o.value); setOpen(false) }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm text-left transition-colors duration-150 ${EASE}
                    ${on ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium' : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'}`}>
                  <span className="leading-snug">{o.label}</span>
                  {on && <Check size={16} strokeWidth={1.5} className="shrink-0 text-[#986300] dark:text-[#FEA500]" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const PAGE_SIZE = 50

function formatMcap(v: number) {
  if (v >= 1e12) return `₨${(v / 1e12).toFixed(2)}T`
  if (v >= 1e9)  return `₨${(v / 1e9).toFixed(2)}B`
  if (v >= 1e6)  return `₨${(v / 1e6).toFixed(2)}M`
  return `₨${v.toLocaleString()}`
}

const NUM_COLS = new Set(['Price', 'Change', '% change', 'Volume', '52-week high', '52-week low', 'Upper cap', 'Lower cap'])

// Sortable columns: what each header sorts by. Missing values (no trade yet) always go last.
type SortVal = string | number | null | undefined
const SORT_BY: Record<string, (s: UATStock) => SortVal> = {
  'Symbol':       s => s.symbol,
  'Company':      s => s.name,
  'Price':        s => s.price ?? s.ldcp,
  'Change':       s => s.change,
  '% change':     s => s.change_percent,
  'Volume':       s => s.volume ?? s.ldcv,
  // 0 here means "no data" (e.g. newly listed), so it sorts with the missing values
  '52-week high': s => s.high52 || null,
  '52-week low':  s => s.low52 || null,
  'Upper cap':    s => s.ucap || null,
  'Lower cap':    s => s.lcap || null,
}

// Fixed column widths so sorting (a different set of rows) never shifts the columns.
// Company has no width: it takes the remaining space and truncates.
const COL_WIDTH: Record<string, number | undefined> = {
  'Symbol': 176, 'Company': undefined, 'Price': 120, 'Change': 112, '% change': 120, 'Volume': 120,
  '52-week high': 136, '52-week low': 128, 'Upper cap': 124, 'Lower cap': 124, 'Watchlist': 104,
}

export default function StockBrowser() {
  const [stocks,     setStocks]     = useState<UATStock[]>([])
  const [loading,    setLoading]    = useState(true)

  // Watchlist: which symbols the user already follows, and the + button
  const [inWl,   setInWl]   = useState<Set<string>>(new Set())
  const [wlBusy, setWlBusy] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/watchlist').then(r => r.json()).then(j => {
      const syms = (j.data ?? []).flatMap((w: any) => (w.watchlist_items ?? []).map((i: any) => i.symbol))
      setInWl(new Set(syms))
    }).catch(() => {})
  }, [])
  async function addToWl(sym: string, price: number | null) {
    setWlBusy(sym)
    try {
      const res = await fetch('/api/watchlist', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: sym, addedPrice: price ?? 0 }),
      })
      if (res.ok) { setInWl(w => new Set(w).add(sym)); toast.success(`${sym} added to watchlist`) }
      else toast.error('Failed to add to watchlist')
    } catch { toast.error('Something went wrong') }
    setWlBusy(null)
  }
  async function removeFromWl(sym: string) {
    setWlBusy(sym)
    try {
      const res = await fetch(`/api/watchlist?symbol=${encodeURIComponent(sym)}`, { method: 'DELETE' })
      if (res.ok) { setInWl(w => { const n = new Set(w); n.delete(sym); return n }); toast.success(`${sym} removed from watchlist`) }
      else toast.error('Failed to remove from watchlist')
    } catch { toast.error('Something went wrong') }
    setWlBusy(null)
  }
  const [indexKey,   setIndexKey]   = useState('')
  const [sectorCode, setSectorCode] = useState('')
  const [search,     setSearch]     = useState('')
  const [page,        setPage]        = useState(1)
  // Default order: symbol A to Z. Text columns start A to Z, number columns start high to low.
  const [sortCol, setSortCol] = useState('Symbol')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [searchFocus, setSearchFocus] = useState(false)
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
    const q = search.toUpperCase().trim()
    // Respect the selected Index / Industry filters
    return stocks
      .filter(s => !indexKey   || s.listed_in?.includes(indexKey))
      .filter(s => !sectorCode || s.sector === sectorCode)
      .filter(s => s.symbol.includes(q) || s.name.toUpperCase().includes(q))
      .slice(0, 10)
  }, [search, stocks, indexKey, sectorCode])

  const liveCount = useMemo(() => stocks.filter(s => s.price !== null).length, [stocks])

  useEffect(() => {
    cachedFetch<{ stocks: UATStock[] }>('/api/market/stocks')
      .then(json => { if (json.stocks) setStocks(json.stocks) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  // Derive available sectors from actual data
  const sectorOptions = useMemo(() => {
    const codes = new Set(stocks.map(s => s.sector).filter(Boolean))
    return [
      { value: '', label: 'All Sectors' },
      ...Array.from(codes)
        .sort((a, b) => {
          const hasA = !!SECTOR_NAMES[a]
          const hasB = !!SECTOR_NAMES[b]
          if (hasA && !hasB) return -1
          if (!hasA && hasB) return 1
          return (SECTOR_NAMES[a] ?? a).localeCompare(SECTOR_NAMES[b] ?? b)
        })
        .map(code => ({ value: code, label: SECTOR_NAMES[code] ?? code })),
    ]
  }, [stocks])

  const filtered = useMemo(() => {
    let list = stocks

    // Hide right shares by default unless user is searching or filtering
    if (!indexKey && !sectorCode && !search.trim()) {
      list = list.filter(s => !isRightSymbol(s.symbol))
    }

    if (indexKey)   list = list.filter(s => s.listed_in?.includes(indexKey))
    if (sectorCode) list = list.filter(s => s.sector === sectorCode)

    if (search.trim()) {
      const q = search.toUpperCase().trim()
      list = list.filter(s => s.symbol.includes(q) || s.name.toUpperCase().includes(q))
    } else {
      // Suspended / defaulter companies are left out of the list — they appear only when
      // searched for (and their detail page still opens normally)
      list = list.filter(s => s.status !== 2 && s.type !== 5)
    }

    const get = SORT_BY[sortCol] ?? SORT_BY.Symbol
    const dir = sortDir === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      const av = get(a), bv = get(b)
      const aMissing = av == null || (typeof av === 'number' && !Number.isFinite(av))
      const bMissing = bv == null || (typeof bv === 'number' && !Number.isFinite(bv))
      if (aMissing || bMissing) return aMissing === bMissing ? a.symbol.localeCompare(b.symbol) : aMissing ? 1 : -1
      const c = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv) : (av as number) - (bv as number)
      return c !== 0 ? c * dir : a.symbol.localeCompare(b.symbol)
    })
  }, [stocks, indexKey, sectorCode, search, sortCol, sortDir])

  function sortBy(col: string) {
    if (col === sortCol) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortCol(col); setSortDir(NUM_COLS.has(col) ? 'desc' : 'asc') }
    setPage(1)
  }

  // Reset page when filters/search change
  useEffect(() => { setPage(1) }, [indexKey, sectorCode, search])

  function clearFilters() {
    setIndexKey('')
    setSectorCode('')
    setSearch('')
  }

  const hasFilter  = indexKey || sectorCode || search
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const pageItems  = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const COLS = ['Symbol', 'Company', 'Price', 'Change', '% change', 'Volume', '52-week high', '52-week low', 'Upper cap', 'Lower cap', 'Watchlist']

  return (
    <div className={`${PANEL} p-4 sm:p-6`}>
      {/* Filter bar */}
      <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-end gap-3 mb-6">
        {/* Index dropdown */}
        <div className="flex flex-col gap-2 min-w-0 sm:min-w-[160px]">
          <label className="text-[12px] text-[var(--text-secondary)]">
            Index
          </label>
          <FilterSelect
            value={indexKey}
            onChange={setIndexKey}
            options={INDEX_OPTIONS}
          />
        </div>

        {/* Industry / Sector dropdown */}
        <div className="flex flex-col gap-2 min-w-0 sm:min-w-[200px]">
          <label className="text-[12px] text-[var(--text-secondary)]">
            Sector
          </label>
          <FilterSelect
            value={sectorCode}
            onChange={setSectorCode}
            options={sectorOptions}
          />
        </div>

        {/* Search */}
        <div className="flex flex-col gap-2 flex-1 min-w-0 sm:min-w-[180px]" style={{ position: 'relative', zIndex: 50 }}>
          <label className="text-[12px] text-[var(--text-secondary)]">
            Search
          </label>
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
            <Search size={16} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onFocus={handleSearchFocus}
              onBlur={handleSearchBlur}
              placeholder="Search"
              aria-label="Search by symbol or company"
              className={`w-full py-2 rounded-xl border border-[var(--bg-border)] bg-[var(--bg-card)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none transition-colors duration-150 ${EASE} focus:border-[#986300] dark:focus:border-[#FEA500]`}
            />
            </div>
            {/* Clear button */}
            <button
              onClick={clearFilters}
              disabled={!hasFilter}
              className={`shrink-0 py-2 flex items-center gap-2 px-4 rounded-xl border text-sm transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-40 disabled:cursor-default
                ${hasFilter ? 'border-[var(--bg-border)] bg-[var(--bg-hover)] text-[var(--text-primary)] hover:bg-[var(--bg-card)]' : 'border-[var(--bg-border)] text-[var(--text-secondary)]'}`}
            >
              <X size={16} strokeWidth={1.5} />
              Clear
            </button>

            {/* Dropdown — full width of the search row */}
            {searchFocus && dropResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 rounded-xl p-1 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.25)]"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--bg-border)',
                  zIndex: 60,
                  overflowY: 'auto',
                  maxHeight: 420,
                }}>
                {dropResults.map(s => (
                  <Link key={s.symbol} href={`/stocks/${s.symbol}`}
                    prefetch={false}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] transition-colors duration-150"
                    onMouseDown={e => e.preventDefault()}>
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <SymbolLogo symbol={s.symbol} size={36} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{s.symbol}</p>
                          {(s.listed_in?.includes('KMI30') || s.listed_in?.includes('KMIALLSHR')) && <KMIBadge />}
                        <StockStatusChip type={s.type} status={s.status} short />
                        </div>
                        <p className="text-[12px] truncate" style={{ color: 'var(--text-secondary)' }}>{s.name}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {(s.price ?? s.ldcp).toFixed(2)}
                      </p>
                      {s.change_percent !== null ? (
                        <p className="text-[12px] tabular-nums"
                           style={{ color: s.change_percent >= 0 ? '#16a34a' : '#dc2626' }}>
                          {s.change_percent >= 0 ? '+' : ''}{(s.change_percent * 100).toFixed(2)}%
                        </p>
                      ) : (
                        <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          {SECTOR_NAMES[s.sector] ?? s.sector}
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Result count */}
      {!loading && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] tabular-nums mb-3" style={{ color: 'var(--text-secondary)' }}>
          <span>Showing {Math.min((page - 1) * PAGE_SIZE + 1, filtered.length)}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} securities
          {indexKey   && ` · ${INDEX_OPTIONS.find(o => o.value === indexKey)?.label}`}
          {sectorCode && ` · ${SECTOR_NAMES[sectorCode] ?? sectorCode}`}</span>
          {search.trim() && filtered.some(s => s.status === 2 || s.type === 5) && <span className="inline-flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1"><StockStatusChip status={2} short /> Suspended</span>
            <span className="inline-flex items-center gap-1"><StockStatusChip type={5} short /> Non-Compliant</span>
          </span>}
        </p>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1440px] table-fixed text-[13px]">
          <colgroup>
            {COLS.map(col => <col key={col} style={COL_WIDTH[col] ? { width: COL_WIDTH[col] } : undefined} />)}
          </colgroup>
          <thead>
            <tr className="bg-[var(--bg-hover)]">
              {COLS.map(col => (
                <th key={col}
                    className={`py-2.5 px-3 text-[12px] font-normal whitespace-nowrap text-[var(--text-secondary)] first:rounded-l-lg last:rounded-r-lg ${NUM_COLS.has(col) ? 'text-right' : 'text-left'} ${col === 'Watchlist' ? 'sticky right-0 z-[1] md:static bg-[var(--bg-hover)] text-center' : ''}`}
                    aria-sort={SORT_BY[col] ? (sortCol === col ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}>
                  {col === 'Watchlist' ? <><span className="md:hidden">+</span><span className="hidden md:inline">Watchlist</span></> : (() => {
                    const active = sortCol === col
                    const Icon = active ? (sortDir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
                    return (
                      <button type="button" onClick={() => sortBy(col)} title={`Sort by ${col.toLowerCase()}`}
                        className={`inline-flex items-center gap-1 rounded hover:text-[var(--text-primary)] transition-colors duration-150 ${FOCUS} ${active ? 'text-[var(--text-primary)]' : ''} ${NUM_COLS.has(col) ? 'flex-row-reverse' : ''}`}>
                        {col}
                        <Icon size={12} strokeWidth={1.5} className={active ? '' : 'opacity-50'} />
                      </button>
                    )
                  })()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 12 }).map((_, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--bg-border)' }}>
                  {COLS.map((_, j) => (
                    <td key={j} className="py-4 px-3">
                      <div className="h-3 rounded"
                           style={{ backgroundColor: 'var(--bg-hover)' }} />
                    </td>
                  ))}
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={COLS.length}
                    className="text-center py-12 text-sm"
                    style={{ color: 'var(--text-secondary)' }}>
                  No securities match the selected filters.
                </td>
              </tr>
            ) : (
              pageItems.map(s => (
                <tr
                  key={s.symbol}
                  className={`group border-b border-[var(--bg-border)] last:border-b-0 hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE}`}
                >
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-3">
                      <SymbolLogo symbol={s.symbol} size={32} />
                      <div className="flex items-center gap-1">
                        <Link href={`/stocks/${s.symbol}`}
                              prefetch={false}
                              className={`font-medium text-[var(--text-primary)] group-hover:text-[#986300] dark:group-hover:text-[#FEA500] transition-colors duration-150 ${FOCUS} rounded`}>
                          {s.symbol}
                        </Link>
                        {(s.listed_in?.includes('KMI30') || s.listed_in?.includes('KMIALLSHR')) && <KMIBadge />}
                        <StockStatusChip type={s.type} status={s.status} short />
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 truncate">
                    <Link href={`/stocks/${s.symbol}`} prefetch={false} tabIndex={-1} className="hover:text-[var(--text-primary)] transition-colors duration-150"
                          style={{ color: 'var(--text-secondary)' }}>
                      {s.name}
                    </Link>
                  </td>
                  {/* Price: live close or fallback to ldcp */}
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--text-primary)' }}>
                    {formatPrice(s.price ?? s.ldcp)}
                  </td>
                  {/* Change */}
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                      style={{ color: s.change === null ? 'var(--text-muted)'
                              : s.change >= 0 ? '#16a34a' : '#dc2626' }}>
                    {s.change === null ? '—'
                      : `${s.change >= 0 ? '+' : ''}${s.change.toFixed(2)}`}
                  </td>
                  {/* % Change */}
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                      style={{ color: s.change_percent === null ? 'var(--text-muted)'
                              : s.change_percent >= 0 ? '#16a34a' : '#dc2626' }}>
                    {s.change_percent === null ? '—'
                      : `${s.change_percent >= 0 ? '+' : ''}${(s.change_percent * 100).toFixed(2)}%`}
                  </td>
                  {/* Volume: live if available, else last-day close volume */}
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--text-secondary)' }}>
                    {formatVolume(s.volume ?? s.ldcv)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--text-secondary)' }}>
                    {formatPrice(s.high52)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--text-secondary)' }}>
                    {formatPrice(s.low52)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--text-secondary)' }}>
                    {formatPrice(s.ucap)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--text-secondary)' }}>
                    {formatPrice(s.lcap)}
                  </td>
                  <td className="py-2.5 px-3 text-center sticky right-0 z-[1] md:static bg-[var(--bg-card)] group-hover:bg-[var(--bg-hover)] md:bg-transparent">
                    {inWl.has(s.symbol) ? (
                      <button type="button" onClick={() => removeFromWl(s.symbol)} disabled={wlBusy === s.symbol}
                        aria-label={`Remove ${s.symbol} from watchlist`}
                        title="In watchlist, click to remove"
                        className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--bg-border)] bg-[var(--bg-hover)] text-[#986300] dark:text-[#FEA500] hover:text-[#dc2626] dark:hover:text-[#dc2626] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-60`}>
                        {wlBusy === s.symbol ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> : <Check size={16} strokeWidth={1.5} />}
                      </button>
                    ) : (
                      <button type="button" onClick={() => addToWl(s.symbol, s.price ?? s.ldcp)} disabled={wlBusy === s.symbol}
                        aria-label={`Add ${s.symbol} to watchlist`}
                        className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--bg-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-60`}>
                        {wlBusy === s.symbol ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> : <Plus size={16} strokeWidth={1.5} />}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {!loading && totalPages > 1 && (
        <div className="mt-4 pt-4 flex flex-wrap items-center justify-between gap-3"
             style={{ borderTop: '1px solid var(--bg-border)' }}>
          <p className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            Page {page} of {totalPages}
            {liveCount > 0 ? ` · ${liveCount} live · refreshes every 2 min` : ' · market closed'}
          </p>
          <div className="flex items-center gap-1 flex-wrap">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className={`inline-flex items-center gap-1 h-8 px-3 rounded-lg text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-40 disabled:pointer-events-none`} aria-label="Previous page"
>
              <ChevronLeft size={16} strokeWidth={1.5} /> Prev
            </button>

            {(() => {
              const pages: (number | '…')[] = []
              if (totalPages <= 7) {
                for (let i = 1; i <= totalPages; i++) pages.push(i)
              } else {
                pages.push(1)
                if (page > 3) pages.push('…')
                for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i)
                if (page < totalPages - 2) pages.push('…')
                pages.push(totalPages)
              }
              return pages.map((p, i) =>
                p === '…' ? (
                  <span key={`e${i}`} className="px-1 inline-flex items-center" style={{ color: 'var(--text-secondary)' }} aria-hidden="true"><MoreHorizontal size={16} strokeWidth={1.5} /></span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setPage(p as number)}
                    aria-current={page === p ? 'page' : undefined}
                    className={`min-w-8 h-8 px-2 rounded-lg text-[13px] tabular-nums transition-colors duration-150 ${EASE} ${FOCUS}
                      ${page === p ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium shadow-[inset_0_0_0_1px_var(--bg-border)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'}`}>
                    {p}
                  </button>
                )
              )
            })()}

            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className={`inline-flex items-center gap-1 h-8 px-3 rounded-lg text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-40 disabled:pointer-events-none`} aria-label="Next page"
>
              Next <ChevronRight size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      )}
      {!loading && totalPages <= 1 && (
        <div className="mt-4 pt-4">
          <p className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {liveCount > 0
              ? `${liveCount} live · prices refresh every 2 min · reference data every 10 min`
              : 'Market closed · showing last session prices'}
            {' · Powered by Capital Stake'}
          </p>
        </div>
      )}
    </div>
  )
}

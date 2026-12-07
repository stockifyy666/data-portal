'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Link                             from 'next/link'
import { Search, X, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, Check, Plus, Minus, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { formatPrice, formatVolume }    from '@/lib/utils/format'
import { cachedFetch }                  from '@/lib/utils/clientCache'
import StockStatusChip from '@/components/ui/StockStatusChip'
import KMIBadge                         from '@/components/ui/KMIBadge'
import SymbolLogo                        from '@/components/ui/SymbolLogo'
import type { MergedStock }             from '@/types/capitalstake'
import { isRightSymbol } from '@/lib/utils/rights'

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

  const hi = active || open
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 rounded-xl border pl-3.5 pr-3 py-2 text-sm font-medium cursor-pointer transition-all duration-150"
        style={{
          backgroundColor: hi ? '#FEA50012' : 'var(--bg-card)',
          borderColor:     hi ? '#FEA500'   : 'var(--bg-border)',
          color:           active ? '#FEA500' : 'var(--text-secondary)',
          boxShadow:       open ? '0 0 0 3px #FEA50022' : active ? '0 0 0 1px #FEA50033' : 'none',
        }}>
        <span className="truncate">{current?.label}</span>
        <ChevronDown size={14} className="shrink-0 transition-transform"
          style={{ color: hi ? '#FEA500' : 'var(--text-muted)', transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>

      {open && (
        <ul role="listbox" className="absolute left-0 right-0 sm:right-auto mt-1.5 z-[70] sm:min-w-[max(100%,240px)] sm:w-max sm:max-w-[320px] max-h-[min(440px,65vh)] overflow-y-auto rounded-xl p-1 shadow-2xl"
          style={solid
            ? { background: 'color-mix(in srgb, var(--bg-card) 94%, transparent)', backdropFilter: 'blur(24px) saturate(120%)', WebkitBackdropFilter: 'blur(24px) saturate(120%)', border: '1px solid var(--bg-border)', boxShadow: '0 20px 50px -12px rgba(0,0,0,0.35)' }
            : { background: 'linear-gradient(160deg, color-mix(in srgb, var(--bg-card) 55%, rgba(255,255,255,0.10)), color-mix(in srgb, var(--bg-card) 40%, transparent))', backdropFilter: 'blur(28px) saturate(180%)', WebkitBackdropFilter: 'blur(28px) saturate(180%)', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 20px 50px -12px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.12)' }}>
          {query && (
            <li className="px-3 pt-1.5 pb-2 text-xs flex items-center justify-between gap-2" style={{ color: 'var(--text-secondary)' }}>
              <span>Filter: <span style={{ color: '#FEA500', fontWeight: 700 }}>{query}</span></span>
              <button type="button" onClick={() => setQuery('')} className="hover:underline">Clear</button>
            </li>
          )}
          {shown.length === 0 && (
            <li className="px-3 py-3 text-sm" style={{ color: 'var(--text-secondary)' }}>No match</li>
          )}
          {shown.map(o => {
            const on = o.value === value
            return (
              <li key={o.value} role="option" aria-selected={on}>
                <button type="button" onClick={() => { onChange(o.value); setOpen(false) }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm text-left transition-colors hover:bg-[var(--bg-hover)]"
                  style={{ color: on ? '#FEA500' : 'var(--text-primary)', fontWeight: on ? 700 : 500, background: on ? '#FEA50014' : undefined }}>
                  <span className="leading-snug">{o.label}</span>
                  {on && <Check size={14} className="shrink-0" />}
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

    return list.sort((a, b) => a.symbol.localeCompare(b.symbol))
  }, [stocks, indexKey, sectorCode, search])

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

  const COLS = ['Symbol', 'Company', 'Price', 'Change', '% Chg', 'Volume', '52W High', '52W Low', 'Upper Cap', 'Watchlist']

  return (
    <div className="card">
      {/* Filter bar */}
      <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-end gap-3 mb-5">
        {/* Index dropdown */}
        <div className="flex flex-col gap-1 min-w-0 sm:min-w-[150px]">
          <label className="text-[10px] font-semibold uppercase tracking-wider"
                 style={{ color: 'var(--text-secondary)' }}>
            Index
          </label>
          <FilterSelect
            value={indexKey}
            onChange={setIndexKey}
            options={INDEX_OPTIONS}
          />
        </div>

        {/* Industry / Sector dropdown */}
        <div className="flex flex-col gap-1 min-w-0 sm:min-w-[190px]">
          <label className="text-[10px] font-semibold uppercase tracking-wider"
                 style={{ color: 'var(--text-secondary)' }}>
            Sector
          </label>
          <FilterSelect
            value={sectorCode}
            onChange={setSectorCode}
            options={sectorOptions}
          />
        </div>

        {/* Search */}
        <div className="flex flex-col gap-1 flex-1 min-w-0 sm:min-w-[180px]" style={{ position: 'relative', zIndex: 50 }}>
          <label className="text-[10px] font-semibold uppercase tracking-wider"
                 style={{ color: 'var(--text-secondary)' }}>
            Search
          </label>
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-secondary)' }} />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onFocus={handleSearchFocus}
              onBlur={handleSearchBlur}
              placeholder="Symbol or name…"
              className="w-full rounded-xl border pl-8 pr-3 py-2 text-sm font-medium
                         focus:outline-none transition-all duration-150"
              style={{
                backgroundColor: search ? '#FEA50012'      : 'var(--bg-card)',
                borderColor:     search ? '#FEA500'        : 'var(--bg-border)',
                color:           search ? 'var(--text-primary)' : 'var(--text-secondary)',
                boxShadow:       search ? '0 0 0 1px #FEA50033' : 'none',
              }}
            />
            </div>
            {/* Clear button */}
            <button
              onClick={clearFilters}
              disabled={!hasFilter}
              className="shrink-0 flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-sm font-medium
                         transition-colors disabled:opacity-30"
              style={hasFilter
                ? { background: 'linear-gradient(135deg, #FEA500, #986300)', color: 'white' }
                : { backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }
              }
            >
              <X size={13} />
              Clear
            </button>

            {/* Dropdown — full width of the search row */}
            {searchFocus && dropResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 rounded-xl shadow-2xl"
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
                    className="flex items-center justify-between gap-3 px-3 sm:px-4 py-2.5 hover:opacity-80 transition-opacity"
                    style={{ borderBottom: '1px solid var(--bg-border)' }}
                    onMouseDown={e => e.preventDefault()}>
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <SymbolLogo symbol={s.symbol} size={36} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>{s.symbol}</p>
                          {(s.listed_in?.includes('KMI30') || s.listed_in?.includes('KMIALLSHR')) && <KMIBadge />}
                        <StockStatusChip type={s.type} status={s.status} short />
                        </div>
                        <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>{s.name}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-number" style={{ color: 'var(--text-primary)' }}>
                        {(s.price ?? s.ldcp).toFixed(2)}
                      </p>
                      {s.change_percent !== null ? (
                        <p className="text-[11px] font-semibold font-number"
                           style={{ color: s.change_percent >= 0 ? '#16a34a' : '#dc2626' }}>
                          {s.change_percent >= 0 ? '+' : ''}{(s.change_percent * 100).toFixed(2)}%
                        </p>
                      ) : (
                        <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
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
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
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
        <table className="w-full text-xs">
          <thead>
            <tr style={{ borderBottom: '1px solid var(--bg-border)' }}>
              {COLS.map(col => (
                <th key={col}
                    className={`text-left py-2 px-2 text-[11px] font-bold uppercase
                               tracking-wider whitespace-nowrap ${col === 'Watchlist' ? 'sticky right-0 z-[1] md:static bg-[var(--bg-card)] md:bg-transparent shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.25)] md:shadow-none text-center' : ''}`}
                    style={{ color: 'var(--text-primary)' }}>
                  {col === 'Watchlist' ? <><span className="md:hidden">+</span><span className="hidden md:inline">Watchlist</span></> : col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 12 }).map((_, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--bg-border)' }}>
                  {COLS.map((_, j) => (
                    <td key={j} className="py-2.5 px-2">
                      <div className="h-3 rounded animate-pulse"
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
                  className="transition-colors"
                  style={{ borderBottom: '1px solid var(--bg-border)' }}
                  onMouseEnter={e => (e.currentTarget as HTMLTableRowElement).style.backgroundColor = 'var(--bg-hover)'}
                  onMouseLeave={e => (e.currentTarget as HTMLTableRowElement).style.backgroundColor = 'transparent'}
                >
                  <td className="py-2 px-2">
                    <div className="flex items-center gap-2">
                      <SymbolLogo symbol={s.symbol} size={34} />
                      <div className="flex items-center gap-1">
                        <Link href={`/stocks/${s.symbol}`}
                              prefetch={false}
                              className="font-bold hover:underline"
                              style={{ color: '#FEA500' }}>
                          {s.symbol}
                        </Link>
                        {(s.listed_in?.includes('KMI30') || s.listed_in?.includes('KMIALLSHR')) && <KMIBadge />}
                        <StockStatusChip type={s.type} status={s.status} short />
                      </div>
                    </div>
                  </td>
                  <td className="py-2 px-2 max-w-[160px] truncate">
                    <Link href={`/stocks/${s.symbol}`} prefetch={false} className="hover:underline"
                          style={{ color: 'var(--text-secondary)' }}>
                      {s.name}
                    </Link>
                  </td>
                  {/* Price: live close or fallback to ldcp */}
                  <td className="py-2 px-2 font-number font-semibold"
                      style={{ color: 'var(--text-primary)' }}>
                    {formatPrice(s.price ?? s.ldcp)}
                  </td>
                  {/* Change */}
                  <td className="py-2 px-2 font-number"
                      style={{ color: s.change === null ? 'var(--text-muted)'
                              : s.change >= 0 ? '#16a34a' : '#dc2626' }}>
                    {s.change === null ? '—'
                      : `${s.change >= 0 ? '+' : ''}${s.change.toFixed(2)}`}
                  </td>
                  {/* % Change */}
                  <td className="py-2 px-2 font-number font-semibold"
                      style={{ color: s.change_percent === null ? 'var(--text-muted)'
                              : s.change_percent >= 0 ? '#16a34a' : '#dc2626' }}>
                    {s.change_percent === null ? '—'
                      : `${s.change_percent >= 0 ? '+' : ''}${(s.change_percent * 100).toFixed(2)}%`}
                  </td>
                  {/* Volume: live if available, else last-day close volume */}
                  <td className="py-2 px-2 font-number"
                      style={{ color: 'var(--text-secondary)' }}>
                    {formatVolume(s.volume ?? s.ldcv)}
                  </td>
                  <td className="py-2 px-2 font-number"
                      style={{ color: 'var(--text-secondary)' }}>
                    {formatPrice(s.high52)}
                  </td>
                  <td className="py-2 px-2 font-number"
                      style={{ color: 'var(--text-secondary)' }}>
                    {formatPrice(s.low52)}
                  </td>
                  <td className="py-2 px-2 font-number font-semibold"
                      style={{ color: '#16a34a' }}>
                    {formatPrice(s.ucap)}
                  </td>
                  <td className="py-2 px-2 text-center sticky right-0 z-[1] md:static bg-[var(--bg-card)] md:bg-transparent shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.25)] md:shadow-none">
                    {inWl.has(s.symbol) ? (
                      <button type="button" onClick={() => removeFromWl(s.symbol)} disabled={wlBusy === s.symbol}
                        aria-label={`Remove ${s.symbol} from watchlist`}
                        className="w-7 h-7 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-lg border transition-colors border-[#dc2626]/40 text-[#dc2626] bg-[#dc2626]/10 hover:bg-[#dc2626] hover:border-[#dc2626] hover:text-white disabled:opacity-60">
                        {wlBusy === s.symbol ? <Loader2 size={14} className="animate-spin" /> : <Minus size={15} strokeWidth={2.6} />}
                      </button>
                    ) : (
                      <button type="button" onClick={() => addToWl(s.symbol, s.price ?? s.ldcp)} disabled={wlBusy === s.symbol}
                        aria-label={`Add ${s.symbol} to watchlist`}
                        className="w-7 h-7 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-lg border transition-colors border-[#FEA500]/45 text-[#FEA500] hover:bg-[#FEA500] hover:border-[#FEA500] hover:text-white disabled:opacity-60">
                        {wlBusy === s.symbol ? <Loader2 size={14} className="animate-spin" /> : <Plus size={15} strokeWidth={2.6} />}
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
        <div className="mt-4 pt-3 flex items-center justify-between gap-2"
             style={{ borderTop: '1px solid var(--bg-border)' }}>
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Page {page} of {totalPages}
            {liveCount > 0 ? ` · ${liveCount} live · refreshes every 2 min` : ' · market closed'}
          </p>
          <div className="flex items-center gap-1 flex-wrap">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors disabled:opacity-30" aria-label="Previous page"
              style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-card)' }}>
              <ChevronLeft size={14} /> Prev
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
                  <span key={`e${i}`} className="px-1 inline-flex items-center" style={{ color: 'var(--text-secondary)' }} aria-hidden="true"><MoreHorizontal size={14} /></span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setPage(p as number)}
                    className="w-7 h-7 rounded text-xs font-medium transition-colors"
                    style={page === p
                      ? { background: 'linear-gradient(135deg,#FEA500,#986300)', color: 'white' }
                      : { backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }
                    }>
                    {p}
                  </button>
                )
              )
            })()}

            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors disabled:opacity-30" aria-label="Next page"
              style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-card)' }}>
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
      {!loading && totalPages <= 1 && (
        <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--bg-border)' }}>
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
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

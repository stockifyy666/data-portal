'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import Link                              from 'next/link'
import { Search, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown, Layers, ChevronDown } from 'lucide-react'
import { formatPrice, formatChange, formatPercent, formatVolume, getChangeColor } from '@/lib/utils/format'
import { cachedFetch } from '@/lib/utils/clientCache'
import SelectDropdown from '@/components/ui/SelectDropdown'
import { useMarketPoll } from '@/lib/hooks/useMarketPoll'
import type { StockQuote } from '@/types/market'
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'
import SymbolLogo from '@/components/ui/SymbolLogo'
import { serif, FIG, PANEL, EASE, FOCUS } from '@/lib/ui/editorial'

// Design pass: unslop by Damir Sokolovsky (@heydamir), CC BY 4.0. Direction: a PSX yearbook,
// quiet chrome and serif figures; the intraday chart is the one rich element on the page.

// ─── Types ────────────────────────────────────────────────────────────────────

type IndexItem = {
  key: string; label: string
  current: number; change: number; changePct: number
  high: number; low: number; volume: number
}

type Candle  = { date: string; close: number; open: number; high: number; low: number; volume: number }
type Tab     = 'gainers' | 'losers' | 'volume' | 'all'
type SortCol = 'symbol' | 'name' | 'price' | 'change' | 'changePct' | 'volume' | 'high' | 'low'
type SortDir = 'asc' | 'desc'

const INDICES = [
  { key: 'KSE100',    label: 'KSE-100',       chartSymbol: 'KSE100'    },
  { key: 'KSE30',     label: 'KSE-30',        chartSymbol: 'KSE30'     },
  { key: 'KMI30',     label: 'KMI-30',        chartSymbol: 'KMI30'     },
  { key: 'KMIALLSHR', label: 'KMI All Share', chartSymbol: 'KMIALLSHR' },
  { key: 'ALLSHR',    label: 'All Share',     chartSymbol: 'ALLSHR'    },
]

const PAGE_SIZE = 10

// ─── Mini chart ───────────────────────────────────────────────────────────────

// Glide the crosshair, dot and tooltip between points instead of jumping
const SMOOTH = 'left 140ms cubic-bezier(0.22,1,0.36,1), top 140ms cubic-bezier(0.22,1,0.36,1)'

function IndexChart({ symbol }: { symbol: string }) {
  const [candles, setCandles] = useState<Candle[]>([])
  const [hover, setHover]     = useState<number | null>(null)   // index of hovered candle
  const boxRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    setCandles([])
    cachedFetch<{ data: Candle[] }>(`/api/stock/${symbol}/intraday?period=1D`, 55_000)
      .then(j => { if (j.data) setCandles([...j.data].reverse()) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [symbol])
  // Quiet refresh every minute during market hours (no loading flash)
  useMarketPoll(() => {
    cachedFetch<{ data: Candle[] }>(`/api/stock/${symbol}/intraday?period=1D`, 55_000)
      .then(j => { if (j.data?.length) setCandles([...j.data].reverse()) })
      .catch(() => {})
  })

  if (loading) return <div className="h-full w-full rounded-lg bg-[var(--bg-hover)]" />
  if (!candles.length) return <p className="text-[13px] text-center py-8 text-[var(--text-secondary)]">No chart data</p>
  // Right after the open there can be a single candle: a line needs two points (else x = 0/0 = NaN)
  if (candles.length < 2) return (
    <p className="text-[13px] text-center py-8 text-[var(--text-secondary)]">
      Market just opened. The chart appears after the first few minutes of trading
    </p>
  )

  const prices = candles.map(c => c.close)
  const min    = Math.min(...prices)
  const max    = Math.max(...prices)
  const range  = max - min || 1
  const W = 600; const H = 120
  const isUp   = prices[prices.length - 1] >= prices[0]
  const color  = isUp ? '#16a34a' : '#dc2626'
  const fill   = isUp ? '#16a34a14' : '#dc262614'
  const yOf    = (v: number) => H - ((v - min) / range) * (H - 8) - 4
  const fmt2   = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const pts      = candles.map((c, i) => `${(i / (candles.length - 1)) * W},${H - ((c.close - min) / range) * (H - 8) - 4}`)
  const areaPath = `M ${pts[0]} L ${pts.join(' L ')} L ${W},${H} L 0,${H} Z`
  const linePath = `M ${pts.join(' L ')}`

  // Hover: map pointer x to the nearest candle
  const pick = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
    setHover(Math.round(f * (candles.length - 1)))
  }
  const hc    = hover != null ? candles[hover] : null
  const hx    = hover != null ? (hover / (candles.length - 1)) * 100 : 0                  // % across
  const hy    = hc ? ((H - ((hc.close - min) / range) * (H - 8) - 4) / H) * 100 : 0      // % down
  // Tooltip placement: right of the cursor, flip left if it would overflow,
  // and if neither side fits (narrow cards) centre it on the cursor, clamped inside the card.
  const tipPos = (() => {
    const cw = boxRef.current?.clientWidth ?? 0
    const tw = tipRef.current?.offsetWidth ?? 220
    if (!cw) return hx > 70 ? { right: `calc(${100 - hx}% + 10px)` } : { left: `calc(${hx}% + 10px)` }
    const px = (hx / 100) * cw
    if (px + 10 + tw <= cw) return { left: px + 10 }
    if (px - 10 - tw >= 0)  return { left: px - 10 - tw }
    return { left: Math.max(0, Math.min(cw - tw, px - tw / 2)) }
  })()
  const open  = prices[0]
  const diff  = hc ? hc.close - open : 0
  const pct   = hc && open ? (diff / open) * 100 : 0
  // Capital Stake intraday candles carry `time` (Unix seconds); older shapes used `t` or `date`
  const rawT  = (() => {
    if (!hc) return NaN
    const c = hc as unknown as { time?: number; t?: number; date?: string }
    if (c.time) return c.time * 1000
    if (c.t)    return c.t * 1000
    return c.date ? Date.parse(c.date) : NaN
  })()
  const time  = Number.isFinite(rawT)
    ? new Date(rawT).toLocaleString('en-PK', (boxRef.current?.clientWidth ?? 999) < 420
        ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' }   // narrow card: short date
        : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })
    : ''

  return (
    <div ref={boxRef} className="relative w-full h-full select-none" style={{ cursor: 'crosshair' }}
      onMouseMove={e => pick(e.clientX, e.currentTarget)}
      onMouseLeave={() => setHover(null)}
      onTouchStart={e => pick(e.touches[0].clientX, e.currentTarget)}
      onTouchMove={e => pick(e.touches[0].clientX, e.currentTarget)}
      onTouchEnd={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-full overflow-visible">
        {/* muted grid: quarters of the day's range */}
        {[0.25, 0.5, 0.75].map(f => (
          <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--bg-border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        {/* the open, as a dashed reference line */}
        <line x1="0" x2={W} y1={yOf(prices[0])} y2={yOf(prices[0])} stroke="var(--text-secondary)" strokeOpacity="0.5"
          strokeDasharray="4 4" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={areaPath} fill={fill} />
        <path d={linePath} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {/* day high / low / open, quiet labels on the right edge */}
      <span className="absolute right-0 -top-5 text-[12px] tabular-nums text-[var(--text-secondary)] pointer-events-none">High {fmt2(max)}</span>
      <span className="absolute right-0 -bottom-5 text-[12px] tabular-nums text-[var(--text-secondary)] pointer-events-none">Low {fmt2(min)}</span>
      <span className="absolute left-0 text-[12px] font-medium tabular-nums text-[var(--text-secondary)] pointer-events-none -translate-y-[calc(100%+4px)] px-1.5 py-0.5 rounded-md border border-[var(--bg-border)] bg-[var(--bg-card)]"
        style={{ top: `${(yOf(prices[0]) / H) * 100}%` }}>Open {fmt2(prices[0])}</span>

      {hc && (
        <>
          {/* crosshair + dot (HTML so they don't stretch with the SVG) */}
          <span className="absolute top-0 bottom-0 w-px pointer-events-none"
            style={{ left: `${hx}%`, background: 'var(--text-secondary)', opacity: 0.4, transition: SMOOTH }} />
          <span className="absolute w-2.5 h-2.5 rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{ left: `${hx}%`, top: `${hy}%`, transition: SMOOTH, background: color, border: '2px solid var(--bg-card)' }} />
          {/* tooltip, flips side near the right edge */}
          {/* No transform / will-change: those put the box on a GPU layer at
              sub-pixel offsets, which made the text look blurry. */}
          <div ref={tipRef} className="absolute top-1 pointer-events-none rounded-lg px-3 py-2 whitespace-nowrap max-w-full border border-[var(--bg-border)] bg-[var(--bg-card)] shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
            style={{ ...tipPos, transition: SMOOTH }}>
            {time && <p className="text-[12px] text-[var(--text-secondary)]">{time} PKT</p>}
            <p className={`mt-0.5 text-[17px] leading-6 text-[var(--text-primary)] ${FIG}`}>
              {hc.close.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[12px] tabular-nums" style={{ color: diff >= 0 ? '#16a34a' : '#dc2626' }}>
              {diff >= 0 ? '+' : ''}{diff.toFixed(2)} ({pct >= 0 ? '+' : ''}{pct.toFixed(2)}%) vs open
            </p>
          </div>
        </>
      )}
    </div>
  )
}

// ─── Index stat card ──────────────────────────────────────────────────────────
// A label, a figure and its change. The selected index sits one surface step up with a
// thin gold rule on top, the same mark as "today" in the Knowledge Base calendar.

function IndexStatCard({ label, data, loading, active, onClick }: {
  label: string; code: string; data?: IndexItem; loading: boolean; active: boolean; onClick: () => void
}) {
  const up   = data ? data.change > 0 : false
  const flat = !data || data.change === 0
  const fg   = flat ? 'var(--text-secondary)' : up ? '#16a34a' : '#dc2626'

  return (
    <button onClick={onClick} aria-pressed={active}
      className={`relative text-left w-full min-w-0 overflow-hidden rounded-xl border px-4 py-4 cursor-pointer transition-colors duration-150 ${EASE} ${FOCUS} active:scale-[0.98]
        ${active ? 'bg-[var(--bg-card)] border-[#FEA500] shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                 : 'bg-transparent border-[var(--bg-border)] hover:bg-[var(--bg-card)]'}`}>
      <p className={`text-[13px] truncate ${active ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-secondary)]'}`}>{label}</p>
      {loading ? (
        <>
          <div className="h-6 w-28 rounded mt-2 bg-[var(--bg-hover)]" />
          <div className="h-3 w-16 rounded mt-2 bg-[var(--bg-hover)]" />
        </>
      ) : data ? (
        <>
          <p className={`mt-1 text-[22px] xl:text-[clamp(20px,1.5vw,26px)] leading-8 whitespace-nowrap truncate text-[var(--text-primary)] ${FIG}`}>
            {data.current.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[12px] tabular-nums mt-0.5 whitespace-nowrap" style={{ color: fg }}>
            {formatChange(data.change)} ({formatPercent(data.changePct)})
          </p>
        </>
      ) : <p className="text-[13px] mt-2 text-[var(--text-secondary)]">Unavailable</p>}
    </button>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function DashboardClient() {
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [indices,     setIndices]     = useState<IndexItem[]>([])
  const [quotes,      setQuotes]      = useState<StockQuote[]>([])
  const [indLoading,  setIndLoading]  = useState(true)
  const [qtLoading,   setQtLoading]   = useState(true)
  const [tab,         setTab]         = useState<Tab>('gainers')
  const [search,      setSearch]      = useState('')
  const [page,        setPage]        = useState(1)
  const [sortCol,     setSortCol]     = useState<SortCol>('changePct')
  const [sortDir,     setSortDir]     = useState<SortDir>('desc')

  const activeIndex = INDICES[selectedIdx]

  const loadIndices = () => cachedFetch<{ indices: IndexItem[] }>('/api/market/indices', 55_000)
    .then(j => { if (j.indices) setIndices(j.indices) }).catch(() => {})
  const loadQuotes  = () => cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 55_000)
    .then(j => { if (j.quotes?.length) setQuotes(j.quotes) }).catch(() => {})

  useEffect(() => { loadIndices().finally(() => setIndLoading(false)) }, [])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadQuotes().finally(() => setQtLoading(false)) }, [])    // eslint-disable-line react-hooks/exhaustive-deps
  // Refresh index cards + stock table every minute while the market is live
  useMarketPoll(() => { loadIndices(); loadQuotes() })

  useEffect(() => { setPage(1) }, [tab, search, selectedIdx, sortCol, sortDir])

  function handleSort(col: SortCol) {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortCol(col); setSortDir('desc') }
  }

  // Each tab sets its own default sort (the table's column sort applies after the tab filter)
  function selectTab(t: Tab) {
    setTab(t)
    if (t === 'volume')      { setSortCol('volume');    setSortDir('desc') }
    else if (t === 'losers') { setSortCol('changePct'); setSortDir('asc')  }
    else                     { setSortCol('changePct'); setSortDir('desc') }
  }

  // Every index member is shown. A stock with no trade yet today has no quote (price 0):
  // show it at its last close with no change, instead of dropping it from the list.
  const indexStocks = useMemo(() => quotes
    .filter(q =>
      q.indexKeys?.includes(activeIndex.key) &&
      // Right shares are never index members, but keep the guard on the NAME only:
      // the symbol check (ends in R) wrongly hid real members like HCAR and POWER.
      // "Right" is matched case-sensitively so it also catches "LimitedRight" (BAPLR1) but not "Bright".
      !/\(R\d*\)/i.test(q.name) && !/Right\b/.test(q.name) &&
      // Suspended stocks (status 2) stay out of every tab; their detail page still opens.
      q.status !== 2)
    .map(q => q.price > 0 ? q : { ...q, price: q.lastClose, change: 0, changePct: 0 })
  , [quotes, activeIndex.key])

  const filtered = useMemo(() => {
    let list = [...indexStocks]
    // Gainers / Losers / Volume: only stocks that moved or traded today. All: every index member.
    if (tab === 'gainers')     list = list.filter(s => s.changePct > 0)
    else if (tab === 'losers') list = list.filter(s => s.changePct < 0)
    else if (tab === 'volume') list = list.filter(s => s.volume > 0)

    if (search.trim()) {
      const q = search.toUpperCase().trim()
      list = list.filter(s => s.symbol.includes(q) || s.name.toUpperCase().includes(q))
    }

    list = [...list].sort((a, b) => {
      const av = a[sortCol as keyof typeof a]
      const bv = b[sortCol as keyof typeof b]
      if (typeof av === 'string' && typeof bv === 'string')
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
      return sortDir === 'asc' ? (av as number) - (bv as number) : (bv as number) - (av as number)
    })

    return list
  }, [indexStocks, tab, search, sortCol, sortDir])

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const pageData   = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const indexData  = (key: string) => indices.find(i => i.key === key)

  const TABLE_COLS: { label: string; col: SortCol; width: string; mobileHide?: boolean }[] = [
    // Fixed column widths so the table doesn't shift when the list (or a long company name) changes
    // Fixed widths: Symbol fits logo + symbol + KMI badge; extra space on wide screens is shared out
    { label: 'Symbol', col: 'symbol',    width: '160px' },
    { label: 'Company', col: 'name',     width: '170px' },
    { label: 'Price',  col: 'price',     width: '88px' },
    { label: 'Change', col: 'change',    width: '80px' },
    { label: '% Chg',  col: 'changePct', width: '80px' },
    { label: 'Volume', col: 'volume',    width: '88px' },
    { label: 'High',   col: 'high',      width: '80px' },
    { label: 'Low',    col: 'low',       width: '80px' },
  ]

  return (
    <div className="space-y-6">

      {/* ── Index selector cards ──
           Mobile : single full-width card + arrow navigation
           Desktop: 5-column grid                             */}

      {/* Mobile: one card with prev/next + dots */}
      <div className="sm:hidden">
        <div className="flex items-center gap-2">
          <button onClick={() => setSelectedIdx(i => (i - 1 + INDICES.length) % INDICES.length)}
            className="idx-nav" aria-label="Previous index"><ChevronLeft size={16} /></button>
          <div className="flex-1 min-w-0">
            <IndexStatCard label={INDICES[selectedIdx].label} code={INDICES[selectedIdx].key}
              data={indexData(INDICES[selectedIdx].key)} loading={indLoading} active onClick={() => {}} />
          </div>
          <button onClick={() => setSelectedIdx(i => (i + 1) % INDICES.length)}
            className="idx-nav" aria-label="Next index"><ChevronRight size={16} /></button>
        </div>
        <div className="flex justify-center gap-1.5 mt-2.5">
          {INDICES.map((ix, i) => (
            <button key={ix.key} onClick={() => setSelectedIdx(i)} aria-label={ix.label}
              className={`h-1.5 rounded-full transition-colors duration-150 ${EASE} ${i === selectedIdx ? 'w-4 bg-[var(--text-primary)]' : 'w-1.5 bg-[var(--bg-border)]'}`} />
          ))}
        </div>
      </div>

      {/* Tablet: 3 + 2 balanced rows. Wide screens: 5 across */}
      <div className="hidden sm:grid sm:grid-cols-6 xl:grid-cols-5 gap-3 xl:gap-4">
        {INDICES.map((idx, i) => (
          <div key={idx.key} className={`min-w-0 ${i < 3 ? 'sm:col-span-2' : 'sm:col-span-3'} xl:col-span-1`}>
            <IndexStatCard label={idx.label} code={idx.key}
              data={indexData(idx.key)} loading={indLoading}
              active={selectedIdx === i} onClick={() => setSelectedIdx(i)} />
          </div>
        ))}
      </div>

      {/* ── Chart ── */}
      <div className={`${PANEL} px-4 sm:px-6 pt-5 sm:pt-6 pb-8`}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 mb-8">
          <div className="min-w-0">
            <h2 className={`${serif.className} text-[26px] leading-8 font-normal tracking-[-0.01em] text-[var(--text-primary)]`}>
              {activeIndex.label}
            </h2>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">Intraday, today<span className="hidden sm:inline"> · dashed line is the open</span></p>
          </div>
          {(() => {
            const d = indexData(activeIndex.key)
            if (!d) return null
            const up = d.change >= 0
            return (
              <div className="sm:text-right">
                <p className={`text-[30px] sm:text-[36px] leading-10 text-[var(--text-primary)] ${FIG}`}>
                  {d.current.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[13px] tabular-nums" style={{ color: up ? '#16a34a' : '#dc2626' }}>
                  {formatChange(d.change)} ({formatPercent(d.changePct)}) <span className="text-[var(--text-secondary)]">vs previous close</span>
                </p>
              </div>
            )
          })()}
        </div>
        <div className="h-[200px] sm:h-[260px] lg:h-[300px]">
          <IndexChart symbol={activeIndex.chartSymbol} />
        </div>
      </div>

      {/* ── Stocks table ── */}
      <div className={`${PANEL} overflow-hidden`}>
        {/* Header */}
        <div className="flex flex-col xl:flex-row xl:items-center gap-3 px-4 sm:px-5 py-4">
          {/* Tabs: active one is a surface step up */}
          <div className="flex gap-1 overflow-x-auto hide-scrollbar p-1 rounded-xl w-full sm:w-fit border border-[var(--bg-border)] bg-[var(--bg-hover)]">
            {([
              { label: 'Gainers', value: 'gainers' },
              { label: 'Losers',  value: 'losers'  },
              { label: 'Volume', value: 'volume' },
              { label: 'All',     value: 'all'     },
            ] as { label: string; value: Tab }[]).map(t => (
              <button key={t.value} onClick={() => { selectTab(t.value); setSearch('') }}
                className={`flex-1 sm:flex-none h-8 px-3 rounded-lg text-[13px] whitespace-nowrap border transition-colors duration-150 ${EASE} ${FOCUS} ${tab === t.value
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] font-medium border-[var(--bg-border)] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                  : 'text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)]'}`}>
                {t.label}
              </button>
            ))}
          </div>

          {/* Index picker + search: side by side, also on phones */}
          <div className="flex gap-2 w-full xl:w-auto xl:ml-auto">
          {/* Index picker (synced with the index cards above) */}
          <SelectDropdown size="sm" icon={Layers} ariaLabel="Select index" className="flex-1 sm:flex-none sm:w-48"
            value={String(selectedIdx)} onChange={v => setSelectedIdx(Number(v))}
            options={INDICES.map((ix, i) => ({ value: String(i), label: ix.label }))} />

          {/* Search */}
          <div className="relative flex-1 min-w-0 sm:max-w-xs xl:flex-none xl:w-56">
            <Search size={16} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-secondary)]" />
            <input type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder={`Search ${activeIndex.label}`} aria-label={`Search ${activeIndex.label}`}
              className={`w-full h-9 rounded-lg pl-9 pr-3 text-[13px] border border-[var(--bg-border)] bg-[var(--bg-card)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none transition-colors duration-150 ${EASE} focus:border-[#986300] dark:focus:border-[#FEA500]`} />
          </div>
          </div>
        </div>

        {!qtLoading && (
          <p className="px-4 sm:px-5 pb-3 text-[13px] tabular-nums text-[var(--text-secondary)]">
            {filtered.length} stocks in {activeIndex.label}
            {totalPages > 1 && ` · page ${page} of ${totalPages}`}
          </p>
        )}

        {/* Full sortable table on every screen. On phones it scrolls sideways with the symbol pinned */}
        <div className="overflow-x-auto overscroll-x-contain">
          <table className="w-full text-[13px] table-fixed min-w-[826px]">
            <colgroup>
              {TABLE_COLS.map(({ col, width, mobileHide }) => (
                <col key={col} style={{ width }} className={mobileHide ? 'hidden sm:table-column' : ''} />
              ))}
            </colgroup>
            <thead>
              <tr className="border-y border-[var(--bg-border)] bg-[var(--bg-hover)]">
                {TABLE_COLS.map(({ label, col, mobileHide }, ci) => {
                  const active = sortCol === col
                  const Icon   = active ? (sortDir === 'desc' ? ArrowDown : ArrowUp) : ArrowUpDown
                  return (
                    <th key={col} onClick={() => handleSort(col)} scope="col"
                        aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                        className={`text-left h-10 px-3 ${ci === 0 ? 'pl-4 sm:pl-5 sticky left-0 z-10 bg-[var(--bg-hover)]' : ''} text-[12px] font-medium whitespace-nowrap cursor-pointer select-none transition-colors duration-150 ${EASE} ${active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}${mobileHide ? ' hidden sm:table-cell' : ''}`}>
                      <span className="flex items-center gap-1">{label} <Icon size={12} strokeWidth={1.5} className={active ? '' : 'opacity-50'} /></span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {qtLoading ? (
                Array.from({ length: PAGE_SIZE }).map((_, i) => (
                  <tr key={i} className="border-b border-[var(--bg-border)]">
                    {TABLE_COLS.map(({ col, mobileHide }) => (
                      <td key={col} className={`py-4 px-3${mobileHide ? ' hidden sm:table-cell' : ''}`}>
                        <div className="h-3 rounded bg-[var(--bg-hover)]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : pageData.length === 0 ? (
                <tr>
                  <td colSpan={TABLE_COLS.length} className="text-center py-12 text-[13px] text-[var(--text-secondary)]">
                    {search ? `No results for “${search}”` : `No ${tab === 'gainers' ? 'gaining' : tab === 'losers' ? 'losing' : ''} stocks today`}
                  </td>
                </tr>
              ) : pageData.map(q => {
                const color = getChangeColor(q.change)
                return (
                  <tr key={q.symbol} className={`group border-b border-[var(--bg-border)] last:border-b-0 transition-colors duration-150 ${EASE} hover:bg-[var(--bg-hover)]`}>
                    {/* Symbol */}
                    <td className="py-3 pl-4 sm:pl-5 pr-3 whitespace-nowrap sticky left-0 z-[1] bg-[var(--bg-card)] group-hover:bg-[var(--bg-hover)] transition-colors duration-150 overflow-hidden">
                      <div className="flex items-center gap-2 min-w-0">
                        <SymbolLogo symbol={q.symbol} size={28} />
                        <Link href={`/stocks/${q.symbol}`} prefetch={false}
                          className={`font-medium text-[13px] text-[var(--text-primary)] transition-colors duration-150 ${EASE} hover:text-[#986300] dark:hover:text-[#FEA500] ${FOCUS}`}>
                          {q.symbol}
                        </Link>
                        {isKMI(q.indexKeys, q.symbol) && <KMIBadge />}
                      </div>
                    </td>
                    {/* Company */}
                    <td className="py-3 px-3 truncate" title={q.name}>
                      <Link href={`/stocks/${q.symbol}`} prefetch={false} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                        {q.name}
                      </Link>
                    </td>
                    {/* Price */}
                    <td className="py-3 px-3 tabular-nums font-medium whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                      {formatPrice(q.price)}
                    </td>
                    {/* Change — desktop only */}
                    <td className={`py-3 px-3 tabular-nums whitespace-nowrap ${color}`}>
                      {formatChange(q.change)}
                    </td>
                    {/* % Change */}
                    <td className={`py-3 px-3 tabular-nums font-medium whitespace-nowrap ${color}`}>
                      {formatPercent(q.changePct)}
                    </td>
                    {/* Volume — desktop only */}
                    <td className="py-3 px-3 tabular-nums whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {formatVolume(q.volume)}
                    </td>
                    {/* High — desktop only */}
                    <td className="py-3 px-3 tabular-nums whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {formatPrice(q.high)}
                    </td>
                    {/* Low — desktop only */}
                    <td className="py-3 px-3 tabular-nums whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {formatPrice(q.low)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-4 border-t border-[var(--bg-border)]">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className={`flex items-center gap-1 h-8 px-3 rounded-lg text-[13px] border border-[var(--bg-border)] bg-[var(--bg-card)] text-[var(--text-secondary)] disabled:opacity-40 transition-colors duration-150 ${EASE} hover:text-[var(--text-primary)] ${FOCUS}`}>
              <ChevronLeft size={16} strokeWidth={1.5} /> <span className="hidden sm:inline">Prev</span>
            </button>

            <div className="flex gap-1">
              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                let pg: number | null = null
                if (totalPages <= 5) pg = i + 1
                else if (i === 0) pg = 1
                else if (i === 4) pg = totalPages
                else { const mid = Math.min(Math.max(page, 2), totalPages - 1); pg = mid - 1 + i; if (pg <= 1 || pg >= totalPages) pg = null }
                if (!pg) return <span key={i} className="px-1 text-[13px] self-center text-[var(--text-secondary)]">…</span>
                return (
                  <button key={pg} onClick={() => setPage(pg!)}
                    aria-current={page === pg ? 'page' : undefined}
                    className={`w-8 h-8 rounded-lg text-[13px] tabular-nums border transition-colors duration-150 ${EASE} ${FOCUS} ${page === pg
                      ? 'bg-[var(--bg-hover)] border-[var(--bg-border)] text-[var(--text-primary)] font-medium'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                    {pg}
                  </button>
                )
              })}
            </div>

            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
              className={`flex items-center gap-1 h-8 px-3 rounded-lg text-[13px] border border-[var(--bg-border)] bg-[var(--bg-card)] text-[var(--text-secondary)] disabled:opacity-40 transition-colors duration-150 ${EASE} hover:text-[var(--text-primary)] ${FOCUS}`}>
              <span className="hidden sm:inline">Next</span> <ChevronRight size={16} strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

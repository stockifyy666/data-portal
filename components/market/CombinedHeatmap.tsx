'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import Link                              from 'next/link'
import IndexPicker                       from '@/components/market/IndexPicker'
import { cachedFetch }                   from '@/lib/utils/clientCache'
import SymbolLogo                        from '@/components/ui/SymbolLogo'
import type { StockQuote }               from '@/types/market'

/* ── Constants ────────────────────────────────────────────────────── */
const SECTOR_NAMES: Record<string, string> = {
  '0801': 'Automobiles',          '0802': 'Auto Parts',
  '0803': 'Cable & Electrical',   '0804': 'Cement',
  '0805': 'Chemical',             '0806': 'Closed-End MF',
  '0807': 'Commercial Banks',     '0808': 'Engineering',
  '0809': 'Fertilizers',          '0810': 'Food & Personal Care',
  '0811': 'Glass & Ceramics',     '0812': 'Insurance',
  '0813': 'Inv. Companies',       '0814': 'Jute',
  '0815': 'Leasing',              '0816': 'Leather',
  '0818': 'Miscellaneous',        '0819': 'Modarbas',
  '0820': 'Oil & Gas Expl.',      '0821': 'Oil & Gas Mktg.',
  '0822': 'Paper & Board',        '0823': 'Pharmaceuticals',
  '0824': 'Power Generation',     '0825': 'Refinery',
  '0826': 'Sugar & Allied',       '0827': 'Synthetic & Rayon',
  '0828': 'Technology',           '0829': 'Textile Composite',
  '0830': 'Textile Spinning',     '0831': 'Textile Weaving',
  '0832': 'Tobacco',              '0833': 'Transport',
  '0834': 'Vanaspati',            '0835': 'Woolen',
  '0836': 'REIT',                 '0837': 'ETFs',
  '0838': 'Real Estate',          '0839': 'Textile (Other)',
}


const CONTAINER_H_DESKTOP = 580
const CONTAINER_H_MOBILE  = 380

/* ── Helpers ──────────────────────────────────────────────────────── */
function fmtBig(n: number): string {
  if (!n) return '-'
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}T`
  if (n >= 1e9)  return `${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6)  return `${(n / 1e6).toFixed(1)}M`
  return n.toLocaleString()
}

// Continuous scale: neutral slate at 0%, deepening green / red up to ±5%
const NEUTRAL = [64, 70, 84], GREEN = [22, 163, 74], RED = [220, 38, 38]
function heatColor(pct: number): string {
  const t = Math.min(Math.abs(pct) / 5, 1) ** 0.7
  const to = pct >= 0 ? GREEN : RED
  const c = NEUTRAL.map((n, i) => Math.round(n + (to[i] - n) * (pct === 0 ? 0 : Math.max(t, 0.18))))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

function isRegularShare(name: string): boolean {
  if (!name || !name.trim()) return false
  if (/\(R\d*\)|\bRight\b/i.test(name)) return false
  return true
}

/* ── Squarified treemap (pixel space) ─────────────────────────────── */
type Rect = { id: string; x: number; y: number; w: number; h: number }
const HEADER_H   = 18   // sector name strip
const SECTOR_GAP = 1.5  // space around each sector
const STOCK_GAP  = 1    // space between stocks

function squarify(items: { id: string; size: number }[], x: number, y: number, w: number, h: number): Rect[] {
  const list = items.filter(i => i.size > 0).sort((a, b) => b.size - a.size)
  const total = list.reduce((s, i) => s + i.size, 0)
  if (!total || w <= 0 || h <= 0) return []
  const scale = (w * h) / total
  const nodes = list.map(i => ({ id: i.id, a: i.size * scale }))
  const out: Rect[] = []
  let cx = x, cy = y, cw = w, ch = h
  const worst = (row: { a: number }[], len: number) => {
    const sum = row.reduce((s, r) => s + r.a, 0)
    const max = Math.max(...row.map(r => r.a)), min = Math.min(...row.map(r => r.a))
    return Math.max((len * len * max) / (sum * sum), (sum * sum) / (len * len * min))
  }
  const place = (row: { id: string; a: number }[]) => {
    const sum = row.reduce((s, r) => s + r.a, 0)
    if (cw >= ch) {                       // column on the left, as tall as the area
      const colW = sum / ch; let yy = cy
      for (const r of row) { const hh = r.a / colW; out.push({ id: r.id, x: cx, y: yy, w: colW, h: hh }); yy += hh }
      cx += colW; cw -= colW
    } else {                              // row along the top, as wide as the area
      const rowH = sum / cw; let xx = cx
      for (const r of row) { const ww = r.a / rowH; out.push({ id: r.id, x: xx, y: cy, w: ww, h: rowH }); xx += ww }
      cy += rowH; ch -= rowH
    }
  }
  let row: { id: string; a: number }[] = []
  for (let i = 0; i < nodes.length;) {
    const len = Math.min(cw, ch)
    if (!row.length || worst([...row, nodes[i]], len) <= worst(row, len)) { row.push(nodes[i]); i++ }
    else { place(row); row = [] }
  }
  if (row.length) place(row)
  return out
}

/* ── Types ────────────────────────────────────────────────────────── */
type SectorData = {
  code: string; name: string
  stocks: StockQuote[]; totalVolume: number   // total of the chosen size measure (volume or market cap)
}

const INDICES = [
  { value: 'KSE100',    label: 'KSE-100'      },
  { value: 'KSE30',     label: 'KSE-30'       },
  { value: 'KMI30',     label: 'KMI-30'       },
  { value: 'KMIALLSHR', label: 'KMI All Share' },
  { value: 'ALLSHR',    label: 'All Share'     },
]

/* Compact "Size by" dropdown that sits on the legend row */
type SizeBy = 'volume' | 'mcap'
const SIZE_OPTS: { value: SizeBy; label: string; hint: string }[] = [
  { value: 'volume', label: 'Volume',     hint: 'Shares traded today' },
  { value: 'mcap',   label: 'Market cap', hint: 'Company size' },
]
function SizeBySelect({ value, onChange }: { value: SizeBy; onChange: (v: SizeBy) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const cur = SIZE_OPTS.find(o => o.value === value)!
  return (
    <div ref={ref} className="relative ml-auto flex items-center gap-1.5">
      <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>Box size</span>
      <button type="button" onClick={() => setOpen(o => !o)}
        className="inline-flex items-center gap-1 h-6 pl-2 pr-1.5 rounded-md text-[10.5px] font-semibold transition-colors hover:border-[#FEA500]"
        style={{ background: 'var(--bg-hover)', border: '1px solid var(--bg-border)', color: 'var(--text-primary)' }}>
        {cur.label}
        <svg width="10" height="10" viewBox="0 0 20 20" fill="currentColor" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s', opacity: .7 }}>
          <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-30 w-[170px] rounded-lg p-1 shadow-xl"
          style={{ background: 'color-mix(in srgb, var(--bg-card) 96%, transparent)', border: '1px solid var(--bg-border)' }}>
          {SIZE_OPTS.map(o => (
            <button key={o.value} type="button" onClick={() => { onChange(o.value); setOpen(false) }}
              className="w-full text-left rounded-md px-2.5 py-1.5 transition-colors hover:bg-[var(--bg-hover)]"
              style={{ background: o.value === value ? 'rgba(254,165,0,0.12)' : undefined }}>
              <span className="block text-[11.5px] font-semibold" style={{ color: o.value === value ? '#D98E00' : 'var(--text-primary)' }}>{o.label}</span>
              <span className="block text-[10px]" style={{ color: 'var(--text-secondary)' }}>{o.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ── Main Component ───────────────────────────────────────────────── */
export default function CombinedHeatmap() {
  const [quotes,     setQuotes]     = useState<StockQuote[]>([])
  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState('')
  const [index,      setIndex]      = useState('KSE100')
  // What a box's area represents
  const [sizeBy,     setSizeBy]     = useState<SizeBy>('volume')
  // Real pixel width of the canvas (not the window), so boxes are laid out to fit exactly
  const boxRef = useRef<HTMLDivElement>(null)
  const [containerW, setContainerW] = useState(0)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setContainerW(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [loading])
  const [hover, setHover] = useState<{ stock: StockQuote; sector: string; x: number; y: number } | null>(null)

  useEffect(() => {
    cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 5 * 60_000)
      .then(json => { if (json.quotes) setQuotes(json.quotes.map(q => ({ ...q, changePct: q.changePct * 100 }))) })   // fraction -> %
      .catch(() => setError('Failed to load data'))
      .finally(() => setLoading(false))
  }, [])

  const measure = (q: StockQuote) => sizeBy === 'mcap' ? (q.mc || 0) : q.volume

  /* Group by sector */
  const sectors = useMemo<SectorData[]>(() => {
    let list = quotes.filter(q => q.price > 0 && measure(q) > 0 && isRegularShare(q.name))
    if (index) list = list.filter(q => q.indexKeys?.includes(index))

    const map: Record<string, SectorData> = {}
    for (const q of list) {
      const code = q.sector || '0000'
      if (!map[code]) map[code] = { code, name: SECTOR_NAMES[code] ?? `Sector ${code}`, stocks: [], totalVolume: 0 }
      map[code].stocks.push(q)
      map[code].totalVolume += measure(q)
    }

    return Object.values(map)
      .map(s => ({ ...s, stocks: s.stocks.sort((a, b) => measure(b) - measure(a)).slice(0, 20) }))
      .filter(s => s.stocks.length > 0)
      .sort((a, b) => b.totalVolume - a.totalVolume)
      .slice(0, 22) // top 22 sectors
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes, index, sizeBy])

  const containerH = containerW && containerW < 480 ? CONTAINER_H_MOBILE : CONTAINER_H_DESKTOP

  /* Layout in pixels: sectors, then the stocks inside each (below its header strip) */
  const layout = useMemo(() => {
    if (!sectors.length || !containerW) return []
    const secRects = squarify(sectors.map(s => ({ id: s.code, size: s.totalVolume })), 0, 0, containerW, containerH)
    return secRects.map(sr => {
      const sec = sectors.find(s => s.code === sr.id)!
      const header = sr.w > 64 && sr.h > 48 ? HEADER_H : 0
      const iw = sr.w - SECTOR_GAP * 2, ih = sr.h - SECTOR_GAP * 2 - header
      const stocks = squarify(sec.stocks.map(s => ({ id: s.symbol, size: measure(s) })), 0, 0, Math.max(iw, 1), Math.max(ih, 1))
      const tot = sec.stocks.reduce((a, s) => a + measure(s), 0) || 1
      const avg = sec.stocks.reduce((a, s) => a + s.changePct * measure(s), 0) / tot
      return { sr, sec, header, stocks, avg }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectors, containerW, containerH, sizeBy])

  /* ── Render ── */
  if (loading) return (
    <div className="rounded-xl animate-pulse mt-4" style={{ height: CONTAINER_H_DESKTOP, backgroundColor: 'var(--bg-hover)' }} />
  )
  if (error) return <p className="text-sm py-6 text-center" style={{ color: 'var(--text-secondary)' }}>{error}</p>

  return (
    <div className="space-y-3">

      {/* Index selector */}
      <IndexPicker options={INDICES} value={index} onChange={setIndex} />

      {/* Legend: continuous colour scale + box size */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>Change</span>
        <div className="flex items-center gap-1.5 text-[10px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
          <span>-5%</span>
          <span className="block h-2.5 w-40 sm:w-56 rounded-full"
            style={{ background: `linear-gradient(90deg, ${heatColor(-5)}, ${heatColor(-2)}, ${heatColor(0)}, ${heatColor(2)}, ${heatColor(5)})` }} />
          <span>+5%</span>
        </div>
        <SizeBySelect value={sizeBy} onChange={setSizeBy} />
      </div>

      {/* Treemap canvas */}
      <div ref={boxRef} className="relative w-full rounded-xl overflow-hidden select-none"
        style={{ height: containerH, background: 'var(--bg-page)' }}
        onMouseLeave={() => setHover(null)}>
        {layout.map(({ sr, sec, header, stocks, avg }) => (
          <div key={sr.id} className="absolute overflow-hidden rounded-md"
            style={{ left: Math.round(sr.x + SECTOR_GAP), top: Math.round(sr.y + SECTOR_GAP),
                     width: Math.round(sr.x + sr.w - SECTOR_GAP) - Math.round(sr.x + SECTOR_GAP),
                     height: Math.round(sr.y + sr.h - SECTOR_GAP) - Math.round(sr.y + SECTOR_GAP),
                     background: 'color-mix(in srgb, var(--bg-card) 85%, #000)' }}>
            {/* Sector header strip */}
            {header > 0 && (
              <div className="flex items-center justify-between gap-2 px-1.5 text-[10px] font-bold uppercase tracking-wide"
                style={{ height: header, color: '#e5e7eb', background: 'rgba(15,17,23,0.85)' }}>
                <span className="truncate">{sec.name}</span>
                {sr.w > 120 && (
                  <span className="shrink-0 tabular-nums normal-case" style={{ color: avg >= 0 ? '#4ade80' : '#f87171' }}>
                    {avg >= 0 ? '+' : ''}{avg.toFixed(2)}%
                  </span>
                )}
              </div>
            )}

            {/* Stocks */}
            <div className="absolute left-0 right-0 bottom-0" style={{ top: header }}>
              {stocks.map(r => {
                const stock = sec.stocks.find(s => s.symbol === r.id)
                if (!stock) return null
                const x0 = Math.round(r.x), y0 = Math.round(r.y)
                const w = Math.round(r.x + r.w) - x0 - STOCK_GAP, h = Math.round(r.y + r.h) - y0 - STOCK_GAP
                const fs = Math.max(8, Math.min(22, Math.min(w / (stock.symbol.length * 0.64 + 0.8), h / 3.3)))
                const showSym   = w > 26 && h > 16
                const showPct   = w > 34 && h > 30
                const showLogo  = w > 54 && h > 64
                const showPrice = w > 96 && h > 92
                const logo = Math.round(Math.max(22, Math.min(46, Math.min(w, h) * 0.3)))
                const on = hover?.stock.symbol === stock.symbol
                return (
                  <Link prefetch={false} key={stock.symbol} href={`/stocks/${stock.symbol}`}
                    aria-label={`${stock.symbol} ${stock.changePct >= 0 ? '+' : ''}${stock.changePct.toFixed(2)}%`}
                    onMouseMove={e => {
                      const box = boxRef.current?.getBoundingClientRect()
                      if (box) setHover({ stock, sector: sec.name, x: e.clientX - box.left, y: e.clientY - box.top })
                    }}
                    className="absolute flex flex-col items-center justify-center overflow-hidden text-white no-underline rounded-[3px] transition-[filter,box-shadow] duration-150"
                    style={{
                      left: x0, top: y0, width: w, height: h,
                      background: `linear-gradient(180deg, color-mix(in srgb, ${heatColor(stock.changePct)} 88%, #fff) 0%, ${heatColor(stock.changePct)} 55%)`,
                      boxShadow: on ? 'inset 0 0 0 2px rgba(255,255,255,0.9)' : 'inset 0 0 0 1px rgba(255,255,255,0.06)',
                      filter: on ? 'brightness(1.12)' : undefined,
                      textShadow: '0 1px 2px rgba(0,0,0,0.35)',
                    }}>
                    {showLogo && (
                      <span className="flex items-center justify-center rounded-full overflow-hidden mb-1.5 shrink-0"
                        style={{ width: logo, height: logo, background: '#fff', boxShadow: '0 0 0 1.5px rgba(255,255,255,0.35), 0 2px 6px rgba(0,0,0,0.3)' }}>
                        <SymbolLogo symbol={stock.symbol} size={logo}
                          style={{ border: 'none', boxShadow: 'none', background: '#fff', padding: Math.round(logo * 0.12), imageRendering: 'auto' }} />
                      </span>
                    )}
                    {showSym && (
                      <span className="font-extrabold leading-none truncate max-w-[94%]" style={{ fontSize: fs, letterSpacing: '0.01em' }}>{stock.symbol}</span>
                    )}
                    {showPct && (
                      <span className="font-semibold leading-none tabular-nums mt-[3px]" style={{ fontSize: Math.max(8, fs * 0.66), opacity: 0.95 }}>
                        {stock.changePct >= 0 ? '+' : ''}{stock.changePct.toFixed(2)}%
                      </span>
                    )}
                    {showPrice && (
                      <span className="leading-none tabular-nums mt-[3px]" style={{ fontSize: Math.max(8, fs * 0.52), opacity: 0.8 }}>
                        Rs {stock.price.toFixed(2)}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}

        {/* Hover card */}
        {hover && (() => {
          const W = 220, H = 150
          const left = Math.min(Math.max(hover.x + 14, 4), (containerW || 0) - W - 4)
          const top  = hover.y + 14 + H > containerH ? hover.y - H - 10 : hover.y + 14
          const s = hover.stock
          const up = s.changePct >= 0
          return (
            <div className="pointer-events-none absolute z-20 rounded-xl px-3 py-2.5 text-[11.5px]"
              style={{ left: left < 0 ? 4 : left, top: Math.max(4, top), width: W,
                background: 'color-mix(in srgb, var(--bg-card) 72%, transparent)',
                backdropFilter: 'blur(14px) saturate(160%)', WebkitBackdropFilter: 'blur(14px) saturate(160%)',
                border: '1px solid color-mix(in srgb, var(--text-primary) 14%, transparent)',
                boxShadow: '0 10px 30px rgba(0,0,0,0.3)' }}>
              <div className="flex items-center gap-2 mb-2">
                <SymbolLogo symbol={s.symbol} size={32} style={{ border: 'none', background: '#fff', padding: 4 }} />
                <div className="min-w-0">
                  <p className="font-extrabold leading-tight" style={{ color: 'var(--text-primary)' }}>{s.symbol}</p>
                  <p className="text-[10.5px] truncate" style={{ color: 'var(--text-secondary)' }}>{s.name}</p>
                </div>
                <span className="ml-auto font-bold tabular-nums px-1.5 py-0.5 rounded-md text-[11px]"
                  style={{ background: up ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', color: up ? '#22c55e' : '#ef4444' }}>
                  {up ? '+' : ''}{s.changePct.toFixed(2)}%
                </span>
              </div>
              {[
                ['Price',      `Rs ${s.price.toFixed(2)}`],
                ['Volume',     s.volume.toLocaleString()],
                ['Market cap', fmtBig(s.mc)],
                ['Sector',     hover.sector],
              ].map(([k, v]) => (
                <p key={k} className="flex justify-between gap-3 leading-5">
                  <span style={{ color: 'var(--text-secondary)' }}>{k}</span>
                  <span className="font-semibold tabular-nums truncate" style={{ color: 'var(--text-primary)' }}>{v}</span>
                </p>
              ))}
            </div>
          )
        })()}
      </div>

      <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
        Grouped by sector · Box size = {sizeBy === 'mcap' ? 'market cap' : 'trading volume'} · Click any stock to open detail · Refreshes every 5 min
      </p>
    </div>
  )
}

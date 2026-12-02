'use client'

import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import Link from 'next/link'
import { FaCaretUp, FaCaretDown } from 'react-icons/fa'
import { TrendingUp, TrendingDown, Activity, RefreshCw, ArrowLeft, X, Layers, Minus, BarChart3, ChevronDown, Check } from 'lucide-react'
import { cachedFetch, invalidate } from '@/lib/utils/clientCache'
import { useMarketPoll } from '@/lib/hooks/useMarketPoll'
import { useTheme } from '@/components/providers/ThemeProvider'
import { formatVolume, formatCompactMC } from '@/lib/utils/format'
import type { StockQuote } from '@/types/market'

// ─── Sector palette — corporate: gold lead + navy, teal, slate, bronze ─────
const SECTOR_PALETTE = [
  '#C9962B','#1F3A5F','#2E7D7A','#8A6A3B','#4A6C8C',
  '#B5A07A','#3B4A5A','#6F8F7A','#A35D3D','#7D8C9B',
  '#D4B26A','#28566E','#5B7F95','#9C8462','#46705E',
  '#C27C4E','#2D4458','#88A3B5','#B98E4F','#5E6B78',
  '#A7B8A0','#7A5230','#3F7F9A','#CDBB95','#53616E',
  '#9FB3C8','#8E7356','#4C8A84','#B0B9C2','#6A5A48',
  '#94A7A1',
]

const PSX_ALL_SECTORS = [
  'Commercial Banks','Oil & Gas Exploration Companies','Cement',
  'Fertilizer','Power Generation & Distribution','Oil & Gas Marketing Companies',
  'Technology & Communication','Automobile Assembler','Pharmaceutical',
  'Steel - Alloy','Textile Composite','Chemical','Refinery',
  'Food & Personal Care Products','Engineering','Paper & Board',
  'Insurance','Glass & Ceramics','Cable & Electrical Goods',
  'Sugar & Allied Industries','Transport','Tobacco','Automobile Parts & Accessories',
  'Synthetic & Rayon','Leasing Companies','Modarabas','Real Estate Investment Trust',
  'Woollen','Jute','Vanaspati & Allied Industries','Miscellaneous',
]

const INDEX_OPTIONS = [
  { value: 'KSE100',    label: 'KSE-100'       },
  { value: 'KSE30',     label: 'KSE-30'        },
  { value: 'KMI30',     label: 'KMI-30'        },
  { value: 'KMIALLSHR', label: 'KMI All Share' },
  { value: 'ALLSHR',    label: 'All Share'     },
]

// ─── Sector code → name map (PSX sector codes) ──────────────────────────────
const SECTOR_NAMES: Record<string, string> = {
  '0801': 'Automobile Assembler',         '0802': 'Automobile Parts & Accessories',
  '0803': 'Cable & Electrical Goods',     '0804': 'Cement',
  '0805': 'Chemical',                     '0806': 'Closed-End Mutual Fund',
  '0807': 'Commercial Banks',             '0808': 'Engineering',
  '0809': 'Fertilizer',                   '0810': 'Food & Personal Care Products',
  '0811': 'Glass & Ceramics',             '0812': 'Insurance',
  '0813': 'Investment Companies',         '0814': 'Jute',
  '0815': 'Leasing Companies',            '0816': 'Leather & Tanneries',
  '0818': 'Miscellaneous',               '0819': 'Modarabas',
  '0820': 'Oil & Gas Exploration Companies', '0821': 'Oil & Gas Marketing Companies',
  '0822': 'Paper & Board',               '0823': 'Pharmaceutical',
  '0824': 'Power Generation & Distribution', '0825': 'Refinery',
  '0826': 'Sugar & Allied Industries',   '0827': 'Synthetic & Rayon',
  '0828': 'Technology & Communication',  '0829': 'Textile Composite',
  '0830': 'Textile Spinning',            '0831': 'Textile Weaving',
  '0832': 'Tobacco',                     '0833': 'Transport',
  '0834': 'Vanaspati & Allied Industries','0835': 'Woollen',
  '0836': 'Real Estate Investment Trust', '0837': 'ETFs',
  '0838': 'Real Estate',                 '0839': 'Textile (Other)',
}

function normSector(code: string): string {
  if (!code) return 'Miscellaneous'
  return SECTOR_NAMES[code] ?? code
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface SectorData {
  name: string
  color: string
  marketCap: number
  pointsChange: number
  stocks: StockQuote[]
  pctChange: number
}

// ─── Sector Wheel (SVG donut — modern corporate) ────────────────────────────
// pctChange on SectorData is a fraction (0.0012 = 0.12%) — fmtPct scales it.
const fmtPct = (f: number) => `${f >= 0 ? '+' : ''}${(f * 100).toFixed(2)}%`

// 0 → 1 over `ms` with ease-out, restarting whenever `key` changes (drives the wheel sweep)
function useSweep(key: string, ms = 750) {
  const [p, setP] = useState(0)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setP(1); return }
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      setP(1 - Math.pow(1 - t, 3))          // easeOutCubic
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    setP(0)
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [key, ms])
  return p
}

function arcPath(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const large = a1 - a0 > Math.PI ? 1 : 0
  const p = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`
  return `M ${p(r1, a0)} A ${r1} ${r1} 0 ${large} 1 ${p(r1, a1)} L ${p(r0, a1)} A ${r0} ${r0} 0 ${large} 0 ${p(r0, a0)} Z`
}

// Market cap for a stock — same convention as the sector aggregation
function stockCap(q: StockQuote) {
  return (q.lastClose || 0) > 0 && (q.sharesOut || 0) > 0
    ? q.lastClose * q.sharesOut
    : q.mc > 0 ? q.mc : (q.price || 0) * (q.sharesOut || 0)
}

type Slice = { key: string; label: string; sub?: string; color: string; shade: number; chg: number; value: number; share: number; a0: number; a1: number; href?: string }

function SectorWheel({
  sectors,
  allSectorNames,
  selected,
  onSelect,
}: {
  sectors: Map<string, SectorData>
  allSectorNames: string[]
  selected: string | null
  onSelect: (s: string | null) => void
}) {
  const [hovered, setHovered] = useState<string | null>(null)
  useEffect(() => { setHovered(null) }, [selected])

  const activeSectors = useMemo(() =>
    allSectorNames
      .filter(n => sectors.has(n))
      .sort((a, b) => (sectors.get(b)!.marketCap) - (sectors.get(a)!.marketCap)),
  [allSectorNames, sectors])

  const totalMktCap = useMemo(() =>
    activeSectors.reduce((s, n) => s + (sectors.get(n)?.marketCap ?? 0), 0),
  [activeSectors, sectors])

  const selSd   = selected ? sectors.get(selected) ?? null : null
  const drill   = !!selSd
  // Slices grow clockwise from 12 o'clock on load / drill in / back; the wheel itself never turns
  const sweep   = useSweep(selected ?? 'all')
  const START   = -Math.PI / 2
  const sw      = (a: number) => START + (a - START) * sweep

  // Geometry
  const S = 320, cx = S / 2, cy = S / 2, R1 = 150, R0 = 108, GAP = 0.012

  const slices: Slice[] = useMemo(() => {
    const items = drill
      ? selSd!.stocks.map(q => ({ key: q.symbol, label: q.symbol, sub: q.name, value: stockCap(q), chg: q.changePct || 0, color: selSd!.color, href: `/stocks/${q.symbol}` }))
      : activeSectors.map(n => { const d = sectors.get(n)!; return { key: n, label: n, sub: undefined, value: d.marketCap, chg: d.pctChange, color: d.color, href: undefined } })
    items.sort((x, y) => y.value - x.value)
    const total = items.reduce((t, x) => t + x.value, 0) || 1
    let cur = -Math.PI / 2
    return items.map((it, i) => {
      const sweep = (it.value / total) * Math.PI * 2
      const a0 = cur, a1 = cur + sweep
      cur = a1
      const pad = items.length > 1 && sweep > GAP * 3 ? GAP / 2 : 0
      // In drill mode every company is a shade of the sector colour
      const shade = drill ? Math.max(0.35, 1 - (i / Math.max(1, items.length - 1)) * 0.65) : 1
      return { ...it, shade, share: (it.value / total) * 100, a0: a0 + pad, a1: a1 - pad }
    })
  }, [drill, selSd, activeSectors, sectors])

  const totalValue  = drill ? selSd!.marketCap : totalMktCap
  const focusSl     = hovered ? slices.find(x => x.key === hovered) ?? null : null
  const weightedChg = useMemo(() => {
    const t = slices.reduce((s, x) => s + x.value, 0)
    return t ? slices.reduce((s, x) => s + x.chg * x.value, 0) / t : 0
  }, [slices])

  const top = slices.slice(0, 8)
  const restShare = slices.slice(8).reduce((s, x) => s + x.share, 0)

  function clickSlice(sl: Slice) {
    if (drill) { if (sl.href) window.location.href = sl.href }
    else onSelect(sl.key)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-center">
      {/* Donut */}
      <div className="relative mx-auto w-full self-center justify-self-center" style={{ maxWidth: 420, containerType: 'inline-size' }}>
        <svg viewBox={`0 0 ${S} ${S}`} className="w-full h-auto block" style={{ opacity: 0.25 + sweep * 0.75 }} role="img"
          aria-label={drill ? `${selected} companies` : 'Sector allocation'}>
          <circle cx={cx} cy={cy} r={(R0 + R1) / 2} fill="none" stroke="var(--bg-border)" strokeWidth={R1 - R0} opacity={0.5} />
          {slices.map(sl => {
            const a0 = sw(sl.a0), a1 = sw(sl.a1)
            if (a1 <= a0) return null
            const on  = hovered === sl.key
            const dim = hovered && !on
            const path = sl.a1 - sl.a0 >= Math.PI * 2 - 0.001 && sweep >= 1
              ? null
              : arcPath(cx, cy, on ? R0 - 2 : R0, on ? R1 + 6 : R1, a0, Math.min(a1, a0 + Math.PI * 2 - 0.001))
            return path ? (
              <path key={sl.key} d={path} fill={sl.color} fillOpacity={sl.shade}
                opacity={dim ? 0.35 : 1} style={{ cursor: 'pointer', transition: 'opacity .2s' }}
                onMouseEnter={() => setHovered(sl.key)} onMouseLeave={() => setHovered(null)}
                onClick={() => clickSlice(sl)}>
                <title>{`${sl.label} · ${sl.share.toFixed(1)}%`}</title>
              </path>
            ) : (
              <circle key={sl.key} cx={cx} cy={cy} r={(R0 + R1) / 2} fill="none" stroke={sl.color} strokeWidth={R1 - R0}
                style={{ cursor: 'pointer' }} onMouseEnter={() => setHovered(sl.key)} onMouseLeave={() => setHovered(null)}
                onClick={() => clickSlice(sl)} />
            )
          })}
          <circle cx={cx} cy={cy} r={R0 - 14} fill="none" stroke="var(--bg-border)" strokeWidth={1} />
          {drill && (
            <circle cx={cx} cy={cy} r={R0 - 4} fill="transparent" style={{ cursor: 'pointer' }}
              onClick={() => onSelect(null)}>
              <title>Back to all sectors</title>
            </circle>
          )}
        </svg>

        {/* Centre read-out */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center pointer-events-none text-center" style={{ width: '54%', maxHeight: '54%' }}>
          {focusSl ? (
            <>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: focusSl.color, opacity: focusSl.shade, marginBottom: 6 }} />
              <p className="wheel-txt-label" style={{ fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                {focusSl.label}
              </p>
              {focusSl.sub && <p className="wheel-txt-small truncate max-w-full" style={{ color: 'var(--text-secondary)' }}>{focusSl.sub}</p>}
              <p className="wheel-txt-big" style={{ fontWeight: 600, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                {focusSl.share.toFixed(1)}%
              </p>
              <p className="wheel-txt-small" style={{ fontWeight: 700, color: focusSl.chg >= 0 ? 'var(--color-up)' : 'var(--color-down)', fontVariantNumeric: 'tabular-nums' }}>
                {fmtPct(focusSl.chg)}
              </p>
            </>
          ) : (
            <>
              <p className="wheel-txt-label" style={{ fontWeight: 700, letterSpacing: '.08em', color: drill ? selSd!.color : 'var(--text-secondary)', textTransform: 'uppercase' }}>
                {drill ? selected : 'Market cap'}
              </p>
              <p className="wheel-txt-big" style={{ fontWeight: 600, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                {formatCompactMC(totalValue)}
              </p>
              <p className="wheel-txt-small" style={{ fontWeight: 700, color: weightedChg >= 0 ? 'var(--color-up)' : 'var(--color-down)', fontVariantNumeric: 'tabular-nums' }}>
                {fmtPct(weightedChg)} today
              </p>
              <p className="wheel-txt-small" style={{ color: 'var(--text-secondary)' }}>
                {slices.length} {drill ? (slices.length === 1 ? 'company' : 'companies') : 'sectors'}
              </p>
              {drill && (
                <p className="wheel-txt-small inline-flex items-center gap-1" style={{ color: 'var(--text-secondary)', marginTop: 4, fontWeight: 600 }}>
                  <ArrowLeft size={11} strokeWidth={2.5} /> Click to go back
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="min-w-0" style={{ opacity: 0.2 + sweep * 0.8, transform: `translateX(${(1 - sweep) * 10}px)` }}>
        <div className="flex items-center justify-between pb-2 mb-1 gap-3" style={{ borderBottom: '1px solid var(--bg-border)' }}>
          {drill ? (
            <button onClick={() => onSelect(null)} className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide"
              style={{ color: 'var(--text-secondary)' }}>
              <ArrowLeft size={13} strokeWidth={2.5} /> ALL SECTORS
              <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>/ {selected}</span>
            </button>
          ) : (
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.08em', color: 'var(--text-secondary)' }}>TOP SECTORS BY WEIGHT</span>
          )}
          <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.08em', color: 'var(--text-secondary)' }}>CHG</span>
        </div>
        {(drill ? slices : top).map(sl => {
          const on = hovered === sl.key
          const up = sl.chg >= 0
          const lead = (drill ? slices : top)[0]?.share || 1
          return (
            <button key={sl.key}
              onMouseEnter={() => setHovered(sl.key)} onMouseLeave={() => setHovered(null)}
              onClick={() => clickSlice(sl)}
              className="w-full text-left py-2 px-2 -mx-2 rounded-md transition-colors"
              style={{ background: on ? 'var(--bg-hover)' : 'transparent' }}>
              <div className="flex items-center gap-2.5">
                <span style={{ width: 10, height: 10, borderRadius: 3, background: sl.color, opacity: sl.shade, flexShrink: 0 }} />
                <span className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-baseline sm:gap-2" style={{ fontSize: 12, fontWeight: on ? 700 : 600, color: 'var(--text-primary)' }}>
                  <span className="truncate">{sl.label}</span>
                  {sl.sub && <span className="truncate text-[10px] sm:text-xs" style={{ fontWeight: 500, color: 'var(--text-secondary)' }}>{sl.sub}</span>}
                </span>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums', width: 44, textAlign: 'right', flexShrink: 0 }}>
                  {sl.share.toFixed(1)}%
                </span>
                <span style={{ fontSize: 11, fontWeight: 700, color: up ? 'var(--color-up)' : 'var(--color-down)', fontVariantNumeric: 'tabular-nums', width: 56, textAlign: 'right', flexShrink: 0 }}>
                  {fmtPct(sl.chg)}
                </span>
              </div>
              <div className="mt-1.5 ml-[18px] h-[3px] rounded-full overflow-hidden" style={{ background: 'var(--bg-border)' }}>
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, (sl.share / lead) * 100)}%`, background: sl.color, opacity: sl.shade }} />
              </div>
            </button>
          )
        })}
        {!drill && restShare > 0 && (
          <p className="pt-2" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            + {slices.length - top.length} other sectors · {restShare.toFixed(1)}% · click a slice to see its companies
          </p>
        )}
        {drill && (
          <p className="pt-2" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Click a company to open its page</p>
        )}
      </div>
    </div>
  )
}

// ─── Top Points Contributors Histogram ───────────────────────────────────────
interface ContribBar {
  symbol: string
  name: string
  pts: number
  pct: number
  sector: string
  weight: number   // % weight in index (0-100)
  mc: number       // market cap in PKR (000's)
}

const COL_STOCK = 60, COL_SECTOR = 84   // px per bar column

function ContribHistogram({ bars, isSector = false }: { bars: ContribBar[]; isSector?: boolean }) {
  const ref    = useRef<HTMLCanvasElement>(null)
  // Each hit area tracks its pixel bounds for precise hover detection
  const hitRef = useRef<{ x: number; w: number; yTop: number; yBot: number; bar: ContribBar }[]>([])
  const [tip, setTip] = useState<(ContribBar & { x: number; y: number; flipLeft: boolean; up?: boolean }) | null>(null)
  const { theme } = useTheme()  // re-draw whenever dark/light toggles

  // Re-draw on resize and browser zoom (zoom changes devicePixelRatio and the
  // canvas CSS width) — otherwise the old bitmap is stretched and text distorts.
  const [sizeTick, setSizeTick] = useState(0)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let raf = 0
    const bump = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setSizeTick(t => t + 1)) }
    const ro = new ResizeObserver(bump)
    ro.observe(canvas)
    let mq: MediaQueryList | null = null
    const watchDpr = () => {
      mq?.removeEventListener('change', onDpr)
      mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
      mq.addEventListener('change', onDpr)
    }
    function onDpr() { bump(); watchDpr() }
    watchDpr()
    return () => { ro.disconnect(); mq?.removeEventListener('change', onDpr); cancelAnimationFrame(raf) }
  }, [])

  // Split into mirrored gainers (above) and losers (below), each sorted descending
  const gainers = useMemo(() => bars.filter(b => b.pts >= 0).sort((a, b) => b.pts - a.pts),  [bars])
  const losers  = useMemo(() => bars.filter(b => b.pts <  0).sort((a, b) => a.pts - b.pts),  [bars])
  const totalCols = Math.max(gainers.length, losers.length, 1)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !bars.length) return
    const ctx = canvas.getContext('2d')!
    // Match the screen's real pixel density exactly — a bigger bitmap gets
    // down-scaled by the browser, which blurs text. Use the precise (fractional)
    // CSS size so 1 canvas pixel = 1 screen pixel.
    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    const W = rect.width, H = rect.height
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0)
    ctx.imageSmoothingQuality = 'high'
    const FONT = getComputedStyle(document.body).fontFamily || 'system-ui'
    ctx.clearRect(0, 0, W, H)

    const css     = getComputedStyle(document.documentElement)
    const isDark  = document.documentElement.classList.contains('dark')
    const textMut = css.getPropertyValue('--text-secondary').trim() || (isDark ? '#7a839e' : '#64748b')
    const textPri = css.getPropertyValue('--text-primary').trim() || (isDark ? '#f1f5f9' : '#0f172a')
    const border  = css.getPropertyValue('--bg-border').trim()  || (isDark ? '#1e2232' : '#e2e8f0')

    // Narrow screens: tighter padding and fewer columns so labels never overlap
    const narrow = W < 640
    const PAD = narrow ? { top: 44, right: 8, bottom: 52, left: 40 } : { top: 52, right: 20, bottom: 60, left: 72 }
    const cW = W - PAD.left - PAD.right
    const cH = H - PAD.top  - PAD.bottom

    // Symmetric axis — zero line stays exactly centred
    const absMax = Math.max(
      ...gainers.map(b => Math.abs(b.pts)),
      ...losers.map(b => Math.abs(b.pts)),
      1
    )
    // sqrt scale: compresses the huge range so small bars are still distinctly taller
    // than the next tier. min 5% of half-chart height, max 95% of half-chart height.
    const halfH  = cH / 2
    const minBh  = halfH * 0.10   // 10% of half = 5% of total — always visible
    const maxBh  = halfH * 0.95
    const toBarH = (v: number) => {
      const fraction = Math.abs(v) / absMax           // 0→1 linear
      const scaled   = Math.pow(fraction, 0.45)       // sqrt-ish compression
      return Math.max(scaled * maxBh, minBh)
    }
    const z0 = PAD.top + halfH   // zero line at exact vertical midpoint

    // Grid: just the zero reference + two symmetric tick labels (max gain / max loss)
    ctx.strokeStyle = border; ctx.lineWidth = 0.5; ctx.setLineDash([3, 4])
    ctx.beginPath(); ctx.moveTo(PAD.left, PAD.top); ctx.lineTo(W - PAD.right, PAD.top); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(PAD.left, PAD.top + cH); ctx.lineTo(W - PAD.right, PAD.top + cH); ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = textMut; ctx.font = `600 11px ${FONT}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
    ctx.fillText(`+${absMax.toFixed(2)}`, PAD.left - 6, PAD.top)
    ctx.fillText(`-${absMax.toFixed(2)}`, PAD.left - 6, PAD.top + cH)

    // Zero line (gold, solid)
    ctx.strokeStyle = 'rgba(254,165,0,0.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([])
    ctx.beginPath(); ctx.moveTo(PAD.left, z0); ctx.lineTo(W - PAD.right, z0); ctx.stroke()

    const MIN_COL = isSector ? (narrow ? 58 : COL_SECTOR) : narrow ? 38 : COL_STOCK                      // px per column needed for readable labels
    const cols = Math.max(1, Math.min(totalCols, Math.floor(cW / MIN_COL)))
    const gW = cW / cols
    const bW = Math.max(Math.min(gW * 0.78, 52), 10)
    hitRef.current = []

    const drawBar = (b: ContribBar, colIdx: number) => {
      const up     = b.pts >= 0
      const cx2    = PAD.left + colIdx * gW + gW / 2
      const bx     = cx2 - bW / 2
      const bh     = toBarH(b.pts)
      const barTop = up ? z0 - bh : z0

      // No shadow blur — keeps bars sharp and crisp
      const grad = ctx.createLinearGradient(0, barTop, 0, barTop + bh)
      if (up) { grad.addColorStop(0, '#22c55e'); grad.addColorStop(1, '#166534') }
      else    { grad.addColorStop(0, '#ef4444'); grad.addColorStop(1, '#7f1d1d') }
      ctx.fillStyle = grad

      const r = Math.min(4, bW / 2)
      ctx.beginPath()
      if (up) {
        ctx.moveTo(bx + r, barTop); ctx.lineTo(bx + bW - r, barTop)
        ctx.quadraticCurveTo(bx + bW, barTop, bx + bW, barTop + r)
        ctx.lineTo(bx + bW, barTop + bh); ctx.lineTo(bx, barTop + bh)
        ctx.lineTo(bx, barTop + r); ctx.quadraticCurveTo(bx, barTop, bx + r, barTop)
      } else {
        ctx.moveTo(bx, barTop); ctx.lineTo(bx + bW, barTop)
        ctx.lineTo(bx + bW, barTop + bh - r); ctx.quadraticCurveTo(bx + bW, barTop + bh, bx + bW - r, barTop + bh)
        ctx.lineTo(bx + r, barTop + bh); ctx.quadraticCurveTo(bx, barTop + bh, bx, barTop + bh - r)
        ctx.lineTo(bx, barTop)
      }
      ctx.closePath(); ctx.fill()

      // Sheen
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      ctx.fillRect(bx + 1, barTop, bW - 2, 2)

      // Labels — all outside the bar, symbol uses theme primary color so it's always readable
      const fs = Math.min(13.5, Math.max(10, gW / 4))
      const sf = Math.max(10, fs - 0.5)
      ctx.textAlign = 'center'
      const GAP = 6, LINE = 3   // space between bar and label, and between the two label lines
      const ptsStr = `${b.pts >= 0 ? '+' : ''}${b.pts.toFixed(2)}`
      const pctStr = fmtPct(b.pct)
      const fit = (text: string, size: number) => {
        const maxW = gW - 6
        let sz = size
        ctx.font = `700 ${sz}px ${FONT}`
        while (sz > 8 && ctx.measureText(text).width > maxW) { sz -= 0.5; ctx.font = `700 ${sz}px ${FONT}` }
        let t = text
        while (t.length > 2 && ctx.measureText(t).width > maxW) t = t.slice(0, -2) + '…'
        return t
      }
      const label = fit(b.symbol.slice(0, isSector ? 12 : 6), sf)

      if (up) {
        // Green bars: symbol just above bar top, pts above symbol
        ctx.fillStyle = textPri; fit(label, sf)
        ctx.textBaseline = 'bottom'; ctx.fillText(label, cx2, barTop - GAP)
        ctx.fillStyle = '#16a34a'; ctx.font = `700 ${fs}px ${FONT}`
        ctx.textBaseline = 'bottom'; ctx.fillText(ptsStr, cx2, barTop - GAP - sf - LINE)
      } else {
        // Red bars: pts just below bar, symbol below pts
        ctx.fillStyle = '#dc2626'; ctx.font = `700 ${fs}px ${FONT}`
        ctx.textBaseline = 'top'; ctx.fillText(ptsStr, cx2, barTop + bh + GAP)
        ctx.fillStyle = textPri; fit(label, sf)
        ctx.textBaseline = 'top'; ctx.fillText(label, cx2, barTop + bh + GAP + fs + LINE)
      }

      hitRef.current.push({ x: bx - 4, w: bW + 8, yTop: barTop, yBot: barTop + bh, bar: b })
    }

    // Draw all gainers (above) then all losers (below) at paired column positions
    gainers.slice(0, cols).forEach((b, i) => drawBar(b, i))
    losers.slice(0, cols).forEach((b, i)  => drawBar(b, i))

    // Y-axis label
    if (!narrow) { ctx.save(); ctx.translate(12, PAD.top + cH / 2); ctx.rotate(-Math.PI / 2)
    ctx.fillStyle = textMut; ctx.font = `600 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('Index Points', 0, 0); ctx.restore() }

    // Note how many are shown when the width forces a cut
    if (cols < totalCols) {
      ctx.fillStyle = textMut; ctx.font = `600 11px ${FONT}`; ctx.textAlign = 'right'; ctx.textBaseline = 'top'
      ctx.fillText(`Top ${cols} of ${totalCols} shown`, W - PAD.right, 6)
    }
  }, [gainers, losers, totalCols, bars, theme, sizeTick])  // theme from useTheme() triggers redraw on dark/light switch

  function onMove(e: React.MouseEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const px  = (e.clientX - rect.left) * (e.currentTarget.offsetWidth  / rect.width)
    const py  = (e.clientY - rect.top)  * (e.currentTarget.offsetHeight / rect.height)
    const hit = hitRef.current.find(h => px >= h.x && px < h.x + h.w && py >= h.yTop && py <= h.yBot)
    if (!hit) { setTip(null); e.currentTarget.style.cursor = 'default'; return }
    e.currentTarget.style.cursor = 'pointer'
    const relX = e.clientX - rect.left
    const flipLeft = relX > rect.width * 0.6
    const relY = e.clientY - rect.top
    setTip({ ...hit.bar, x: relX, y: relY - 8, flipLeft, up: relY > rect.height * 0.45 })
  }

  // Every bar gets a readable column; if they don't fit, the chart scrolls sideways
  const minW = 92 + totalCols * (isSector ? COL_SECTOR : COL_STOCK)
  return (
    <div className="overflow-x-auto overflow-y-hidden pb-1 [scrollbar-width:thin]">
    <div style={{ position: 'relative', minWidth: minW }}>
      <canvas ref={ref} onMouseMove={onMove} onMouseLeave={() => setTip(null)}
        style={{ width: '100%', height: 420, display: 'block' }} />
      {tip && (
        <div style={{
          position: 'absolute',
          ...(tip.flipLeft ? { right: `calc(100% - ${tip.x}px + 14px)` } : { left: tip.x + 14 }),
          top: tip.y, transform: tip.up ? 'translateY(-100%)' : undefined, pointerEvents: 'none', zIndex: 20,
          // Frosted glass, same recipe as the dashboard chart tooltip
          // More opaque + stronger blur so the bright bars behind don't wash out the text
          background: 'color-mix(in srgb, var(--bg-card) 82%, transparent)',
          backdropFilter: 'blur(20px) saturate(140%)', WebkitBackdropFilter: 'blur(20px) saturate(140%)',
          border: '1px solid color-mix(in srgb, var(--text-primary) 14%, transparent)',
          borderRadius: 12, padding: '10px 14px', fontSize: 11, lineHeight: 1.85,
          boxShadow: '0 12px 32px -10px rgba(0,0,0,0.30), inset 0 1px 0 rgba(255,255,255,0.25)', minWidth: 200,
        }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', marginBottom: 6 }}>
            {isSector
              ? <span style={{ color: '#FEA500' }}>{tip.name}</span>
              : <>
                  <Link prefetch={false} href={`/stocks/${tip.symbol}`} style={{ color: '#FEA500', textDecoration: 'none' }}>{tip.symbol}</Link>
                  <span style={{ fontWeight: 400, fontSize: 10, color: 'var(--text-secondary)', marginLeft: 8 }}>{tip.name}</span>
                </>}
          </div>
          {[
            ['Index Points', `${tip.pts >= 0 ? '+' : ''}${tip.pts.toFixed(2)}`,  tip.pts >= 0 ? '#16a34a' : '#dc2626'],
            [isSector ? 'Avg % Chg' : '% Px Chg', fmtPct(tip.pct), tip.pct >= 0 ? '#16a34a' : '#dc2626'],
            ['Weight',       `${tip.weight.toFixed(2)}%`,                          'var(--text-secondary)'],
            ['Mkt Cap (000s)', `PKR ${tip.mc.toLocaleString('en-PK')}`,            'var(--text-secondary)'],
            [isSector ? 'Stocks' : 'Sector', tip.sector,                                            'var(--text-secondary)'],
          ].map(([l, v, c]) => (
            <div key={l} style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
              <span style={{ color: 'var(--text-secondary)', fontSize: 10 }}>{l}</span>
              {isSector && l === 'Stocks' ? (() => {
                const [n, up, dn, top] = String(v).split('|')
                return (
                  <span style={{ fontWeight: 600, color: c, fontVariantNumeric: 'tabular-nums', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {n}
                    <span style={{ display: 'inline-flex', alignItems: 'center', color: '#16a34a' }}><FaCaretUp size={12} />{up}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', color: '#dc2626' }}><FaCaretDown size={12} />{dn}</span>
                    {top && <span>· top <span style={{ color: '#FEA500', fontWeight: 700 }}>{top}</span></span>}
                  </span>
                )
              })() : <span style={{ fontWeight: 600, color: c, fontVariantNumeric: 'tabular-nums' }}>{v}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
    </div>
  )
}


/* ── Today's Summary card (index level, change, volume, value, OHLC) ───────────
   Index level/change: /api/market/indices. Open/high/low/volume: the index's own
   1-minute candles (/api/stock/{index}/intraday, cached 5 min and shared with the
   dashboard chart). Value traded: Σ price × volume of the index's member stocks. */
type SumCandle = { open: number; high: number; low: number; close: number; volume: number }
function TodaySummary({ indexKey, label, level, stocks, bare = false }: {
  indexKey: string; label: string; bare?: boolean
  level: { prevClose: number; change: number } | undefined
  stocks: StockQuote[]
}) {
  const [candles, setCandles] = useState<SumCandle[]>([])
  useEffect(() => {
    let alive = true
    setCandles([])
    cachedFetch<{ data: SumCandle[] }>(`/api/stock/${indexKey}/intraday?period=1D`, 55_000)
      .then(j => { if (alive) setCandles(Array.isArray(j?.data) ? j.data : []) })
      .catch(() => {})
    return () => { alive = false }
  }, [indexKey])

  if (!level) return null
  const prev    = level.prevClose
  const current = prev + level.change
  const pct     = prev ? (level.change / prev) * 100 : 0
  const valid   = candles.filter(c => c && c.high > 0)
  // Capital Stake returns newest first → the opening candle is the last one
  const open    = valid.length ? valid[valid.length - 1].open : null
  const high    = valid.length ? Math.max(...valid.map(c => c.high)) : null
  const low     = valid.length ? Math.min(...valid.map(c => c.low))  : null
  const idxVol  = valid.reduce((s, c) => s + (c.volume || 0), 0)
  const volume  = idxVol > 0 ? idxVol : stocks.reduce((s, q) => s + (q.volume || 0), 0)
  const value   = stocks.reduce((s, q) => s + (q.price || 0) * (q.volume || 0), 0) / 1000   // in 000's

  const n2  = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const sgn = (v: number) => (v >= 0 ? '+' : '')
  const compact = (v: number) => v >= 1e9 ? `${(v / 1e9).toFixed(2)} Bn` : v >= 1e6 ? `${(v / 1e6).toFixed(2)} Mn` : v.toLocaleString('en-US')
  const up = level.change >= 0
  const UP = '#16a34a', DN = '#dc2626'
  const Pill = ({ d }: { d: number }) => {
    const p = prev ? (d / prev) * 100 : 0
    const u = d >= 0
    return (
      <span className="inline-flex items-center gap-0.5 mt-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-bold tabular-nums font-number"
        style={{ background: u ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)', color: u ? UP : DN }}>
        {u ? <TrendingUp size={10} /> : <TrendingDown size={10} />}{sgn(d)}{n2(d)} ({sgn(p)}{p.toFixed(2)}%)
      </span>
    )
  }
  const Stat = ({ k, v, title, pill }: { k: string; v: string; title?: string; pill?: number | null }) => (
    <div className="min-w-0">
      <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>{k}</p>
      <p className="text-[15px] sm:text-[17px] font-number tabular-nums leading-tight mt-1.5 truncate tracking-[0.02em]" title={title ?? v} style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{v}</p>
      {pill != null && <Pill d={pill} />}
    </div>
  )
  // Where today's level sits in the day's range (0 = low, 100 = high)
  const rangePos = high != null && low != null && high > low ? Math.min(100, Math.max(0, ((current - low) / (high - low)) * 100)) : null
  const Divider = () => <div className="lg:hidden xl:block h-px" style={{ background: 'var(--bg-border)' }} />

  return (
    <div className={bare ? 'h-full flex flex-col' : 'card'} style={bare ? undefined : { padding: 16 }}>
      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-primary)', textTransform: 'uppercase' }}>
        TODAY&apos;S SUMMARY — {label}
      </p>

      {/* Hero: index level + change */}
      <div className="mt-3 rounded-xl px-3.5 py-3 sm:px-4 sm:py-3.5"
        style={{ background: up ? 'linear-gradient(135deg, rgba(22,163,74,0.10), rgba(22,163,74,0.02))' : 'linear-gradient(135deg, rgba(220,38,38,0.10), rgba(220,38,38,0.02))', border: `1px solid ${up ? 'rgba(22,163,74,0.22)' : 'rgba(220,38,38,0.22)'}` }}>
        <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Index</p>
        <div className="flex items-end justify-between gap-3 flex-wrap mt-0.5">
          <p className="text-[22px] sm:text-[26px] font-number tabular-nums leading-none" style={{ color: 'var(--text-primary)', fontWeight: 800 }}>{n2(current)}</p>
          <span className="inline-flex items-center gap-1 text-[13px] font-bold font-number tabular-nums" style={{ color: up ? UP : DN }}>
            {up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
            {sgn(level.change)}{n2(level.change)} ({sgn(pct)}{pct.toFixed(2)}%)
          </span>
        </div>
      </div>

      <div className={`mt-4 grid gap-4 lg:grid-cols-3 ${bare ? 'xl:grid-cols-1' : ''}`}>
        {/* Activity */}
        <div className="grid grid-cols-2 gap-x-4">
          <Stat k="Volume" v={compact(volume)} title={Math.round(volume).toLocaleString('en-US')} />
          <Stat k="Value traded" v={`PKR ${compact(value * 1000)}`} title={`PKR ${n2(value)} (000's)`} />
        </div>
        {<Divider />}
        {/* Open / prev close */}
        <div className="grid grid-cols-2 gap-x-4">
          <Stat k="Open" v={open != null ? n2(open) : '—'} />
          <Stat k="Prev. close" v={n2(prev)} />
        </div>
        {<Divider />}
        {/* Day range */}
        <div>
          <div className="grid grid-cols-2 gap-x-4">
            <Stat k="Low"  v={low  != null ? n2(low)  : '—'} pill={low  != null ? low  - prev : null} />
            <div className="text-right"><Stat k="High" v={high != null ? n2(high) : '—'} pill={high != null ? high - prev : null} /></div>
          </div>
          {rangePos != null && (
            <div className="mt-3">
              <div className="relative h-1.5 rounded-full" style={{ background: `linear-gradient(90deg, ${DN}, #f59e0b, ${UP})`, opacity: 0.85 }}>
                <span className="absolute top-1/2 w-3 h-3 rounded-full -translate-y-1/2 -translate-x-1/2"
                  style={{ left: `${rangePos}%`, background: 'var(--bg-card)', border: '2px solid var(--text-primary)' }} />
              </div>
              <p className="mt-1.5 text-[10.5px] font-medium text-center" style={{ color: 'var(--text-secondary)' }}>Today&apos;s range · current {n2(current)}</p>
            </div>
          )}
        </div>
      </div>

      <p className="mt-auto pt-4 text-[11px] font-medium leading-snug" style={{ color: 'var(--text-secondary)' }}>
        Value traded = Σ price × volume of member stocks. Hover a figure for the exact value.
      </p>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function IndicesPage() {
  const [quotes,      setQuotes]      = useState<StockQuote[]>([])
  const [indexLevels, setIndexLevels] = useState<Record<string, { prevClose: number; change: number }>>({})
  const [loading,     setLoading]     = useState(true)
  const [updatedAt,   setUpdatedAt]   = useState<Date | null>(null)
  // USD/PKR rate for showing market cap in dollars (from /api/market/macro —
  // external FX source, cached; no Capital Stake calls)
  const [usdPkr, setUsdPkr] = useState<number | null>(null)
  useEffect(() => {
    cachedFetch<{ usdPkr?: { value: number } | null }>('/api/market/macro', 60 * 60_000)
      .then(j => { if (j?.usdPkr?.value) setUsdPkr(j.usdPkr.value) })
      .catch(() => {})
  }, [])
  const [indexKey,    setIndexKey]    = useState('KSE100')
  const [selected,    setSelected]    = useState<string | null>(null)

  // silent = background refresh (no skeleton), used by the 1-minute market poll
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    else {
      // The browser cache entry was stamped when the previous fetch finished, so a
      // 60 s poll would often get that same copy back — always go to the server.
      invalidate('/api/market/quotes'); invalidate('/api/market/indices')
    }
    try {
      const [qData, iData] = await Promise.all([
        cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 60_000),
        cachedFetch<{ indices: { key: string; current: number; change: number }[] }>('/api/market/indices', 60_000),
      ])
      setQuotes(qData?.quotes ?? [])
      // Build prevClose map: prevClose = current - change
      const lvls: Record<string, { prevClose: number; change: number }> = {}
      for (const idx of iData?.indices ?? []) {
        lvls[idx.key] = { prevClose: idx.current - idx.change, change: idx.change }
      }
      setIndexLevels(lvls)
      setUpdatedAt(new Date())
    } catch {
      // keep the last good data on a failed background refresh
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])
  // Live: re-fetch quotes + index levels every minute while the market is open
  useMarketPoll(() => load(true))
  useEffect(() => { setSelected(null) }, [indexKey])

  // Filter to chosen index
  const indexStocks = useMemo(() =>
    quotes.filter(q => q.indexKeys?.includes(indexKey)),
  [quotes, indexKey])

  // Build sector map from index stocks
  const sectors = useMemo(() => {
    const map = new Map<string, SectorData>()
    indexStocks.forEach(q => {
      const sName = normSector(q.sector ?? '')
      const color = SECTOR_PALETTE[PSX_ALL_SECTORS.indexOf(sName) % SECTOR_PALETTE.length] ?? '#7D8C9B'
      // Use previous-close market cap for stable sector weights (matches portal convention)
      const cap = (q.lastClose || 0) > 0 && (q.sharesOut || 0) > 0
        ? q.lastClose * q.sharesOut
        : q.mc > 0 ? q.mc : (q.price || 0) * (q.sharesOut || 0)
      // points contribution ≈ price change × shares outstanding (proxy for index weight)
      const pts = (q.change || 0) * (q.sharesOut || 1)
      if (!map.has(sName)) {
        map.set(sName, { name: sName, color, marketCap: 0, pointsChange: 0, stocks: [], pctChange: 0 })
      }
      const sd = map.get(sName)!
      sd.marketCap    += cap
      sd.pointsChange += pts
      sd.stocks.push(q)
    })
    // Market-cap weighted avg pct change per sector
    // Use previous-close market cap (lastClose × sharesOut) as weights so a
    // stock's intraday move doesn't skew its own weight in the calculation.
    map.forEach(sd => {
      const stocks = sd.stocks.filter(q => (q.price || 0) > 0)
      if (!stocks.length) return
      const weights = stocks.map(q => {
        const prevMc = (q.lastClose || 0) > 0 && (q.sharesOut || 0) > 0
          ? q.lastClose * q.sharesOut
          : q.mc > 0 ? q.mc : (q.sharesOut || 0) > 0 ? q.price * q.sharesOut : 0
        return prevMc
      })
      const totalW = weights.reduce((s, w) => s + w, 0)
      if (totalW > 0) {
        sd.pctChange = stocks.reduce((s, q, i) => s + (q.changePct || 0) * weights[i], 0) / totalW
      } else {
        sd.pctChange = stocks.reduce((s, q) => s + (q.changePct || 0), 0) / stocks.length
      }
    })
    return map
  }, [indexStocks])

  const allSectorNames = useMemo(() => {
    const extra = [...sectors.keys()].filter(k => !PSX_ALL_SECTORS.includes(k))
    return [...PSX_ALL_SECTORS, ...extra]
  }, [sectors])

  // Top contributors: top 15 gainers + top 15 losers by absolute index point impact
  const topContribsSplit = useMemo(() => {
    const prevIndexLevel = indexLevels[indexKey]?.prevClose ?? 0
    // Free-float market cap (free-float shares × price) — same basis as PSX / StockIntel.
    // Falls back to full market cap when a stock has no free-float figure.
    const ffMC = (q: typeof indexStocks[number]) => {
      const px = q.price > 0 ? q.price : q.lastClose
      return q.freeFloat && q.freeFloat > 0 && px > 0 ? q.freeFloat * px : (q.mc > 0 ? q.mc : 0)
    }
    const totalPrevMC = indexStocks.reduce((s, q) => s + ffMC(q), 0)

    return indexStocks
      .filter(q => (q.changePct ?? 0) !== 0)
      .map(q => {
        const pmc = ffMC(q)
        // Index points contribution = weight × index prevClose × pctChange/100
        const pts = totalPrevMC > 0 && prevIndexLevel > 0
          ? (pmc / totalPrevMC) * prevIndexLevel * (q.changePct ?? 0)   // changePct is already a fraction
          : (q.change ?? 0)
        const weight = totalPrevMC > 0 ? (pmc / totalPrevMC) * 100 : 0
        return {
          symbol: q.symbol,
          name:   q.name ?? q.symbol,
          pts,
          pct:    q.changePct ?? 0,
          sector: normSector(q.sector ?? ''),
          weight,
          mc:     Math.round(pmc / 1000),   // API mc is in PKR → display in 000's
        }
      })
      .sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts))
      .reduce<{ g: ContribBar[]; l: ContribBar[] }>((acc, b) => {
        if (b.pts >= 0 && acc.g.length < 15) acc.g.push(b)
        if (b.pts <  0 && acc.l.length < 15) acc.l.push(b)
        return acc
      }, { g: [], l: [] })
  }, [indexStocks, indexLevels, indexKey])

  // Sector contribution = sum of its stocks' index points (same free-float formula)
  const sectorContribs = useMemo(() => {
    const prevIndexLevel = indexLevels[indexKey]?.prevClose ?? 0
    const ffMC = (q: typeof indexStocks[number]) => {
      const px = q.price > 0 ? q.price : q.lastClose
      return q.freeFloat && q.freeFloat > 0 && px > 0 ? q.freeFloat * px : (q.mc > 0 ? q.mc : 0)
    }
    const total = indexStocks.reduce((t, q) => t + ffMC(q), 0)
    if (!(total > 0) || !(prevIndexLevel > 0)) return []
    const by = new Map<string, { sector: string; pts: number; weight: number; n: number; up: number; down: number; top: { symbol: string; pts: number } | null }>()
    for (const q of indexStocks) {
      const sector = normSector(q.sector ?? '')
      const w = ffMC(q) / total
      const pts = w * prevIndexLevel * (q.changePct ?? 0)
      const e = by.get(sector) ?? { sector, pts: 0, weight: 0, n: 0, up: 0, down: 0, top: null }
      e.pts += pts; e.weight += w * 100; e.n++
      if ((q.changePct ?? 0) > 0) e.up++; else if ((q.changePct ?? 0) < 0) e.down++
      if (!e.top || Math.abs(pts) > Math.abs(e.top.pts)) e.top = { symbol: q.symbol, pts }
      by.set(sector, e)
    }
    return [...by.values()].filter(e => Math.abs(e.pts) >= 0.005).sort((a, b) => b.pts - a.pts)
  }, [indexStocks, indexLevels, indexKey])

  // Sectors as histogram bars: short label on the chart, full name in the tooltip
  const sectorBars = useMemo<ContribBar[]>(() => {
    const prev = indexLevels[indexKey]?.prevClose ?? 0
    const short = (n: string) => {
      if (n.length <= 12) return n
      if (!/\s/.test(n)) return n.slice(0, 9) + '.'
      const w = n.split(/\s+/).filter(x => x !== '&')
      // first word + initials of the rest keeps similar sectors apart (Oil GEC vs Oil GMC)
      return w.length > 1 ? `${w[0]} ${w.slice(1).map(x => x[0]).join('').toUpperCase()}` : w[0]
    }
    const caps = new Map<string, number>()
    for (const q of indexStocks) {
      const px = q.price > 0 ? q.price : q.lastClose
      const cap = q.freeFloat && q.freeFloat > 0 && px > 0 ? q.freeFloat * px : (q.mc > 0 ? q.mc : 0)
      const k = normSector(q.sector ?? '')
      caps.set(k, (caps.get(k) ?? 0) + cap)
    }
    const all = sectorContribs.map(e => ({
      symbol: short(e.sector),
      name:   e.sector,
      pts:    e.pts,
      pct:    prev > 0 && e.weight > 0 ? e.pts / (prev * e.weight / 100) : 0,
      sector: `${e.n}|${e.up}|${e.down}|${e.top?.symbol ?? ''}`,   // rendered with icons in the tooltip
      weight: e.weight,
      mc:     Math.round((caps.get(e.sector) ?? 0) / 1000),
    }))
    const g = all.filter(b => b.pts >= 0).sort((a, b) => b.pts - a.pts).slice(0, 15)
    const l = all.filter(b => b.pts < 0).sort((a, b) => a.pts - b.pts).slice(0, 15)
    return [...g, ...l]
  }, [sectorContribs, indexStocks, indexLevels, indexKey])
  const [contribBy, setContribBy] = useState<'stock' | 'sector'>('stock')

  // Flatten for histogram — top 15 gainers + top 15 losers
  const topContribs = useMemo(
    () => [...(topContribsSplit?.g ?? []), ...(topContribsSplit?.l ?? [])],
    [topContribsSplit]
  )

  // Index-level KPIs
  const kse = useMemo(() => {
    if (!indexStocks.length) return null
    // Use actual index change from API; fallback to sum of stock price changes
    const totalPts = indexLevels[indexKey]?.change
      ?? indexStocks.reduce((s, q) => s + (q.change ?? 0), 0)
    const totalVol   = indexStocks.reduce((s, q) => s + (q.volume ?? 0), 0)
    const gainers    = indexStocks.filter(q => (q.changePct ?? 0) > 0).length
    const losers     = indexStocks.filter(q => (q.changePct ?? 0) < 0).length
    const unchanged  = indexStocks.length - gainers - losers
    const label      = INDEX_OPTIONS.find(o => o.value === indexKey)?.label ?? indexKey
    return { totalPts, totalVol, gainers, losers, unchanged, label, count: indexStocks.length }
  }, [indexStocks, indexKey, indexLevels])

  // Sector drill-down
  const selData = selected ? sectors.get(selected) : null

  const up = (kse?.totalPts ?? 0) >= 0

  return (
    <div className="space-y-5 animate-data" style={{ overflowX: 'hidden' }}>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 w-full sm:w-auto sm:flex-1 sm:basis-[240px]">
          <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <Activity size={20} style={{ color: '#FEA500' }} />
            Indices
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            PSX index breakdown — sector wheel &amp; top contributors
          </p>
        </div>
        <div className="flex items-center gap-2 min-w-0 w-full sm:w-auto sm:flex-none justify-end">
          {/* Index selector — dropdown below xl (phones, tablets, small laptops with sidebar), segmented buttons on desktop */}
          <IndexDropdown value={indexKey} onChange={setIndexKey} options={INDEX_OPTIONS} />
          <div className="hidden xl:flex rounded-lg border overflow-hidden" style={{ borderColor: 'var(--bg-border)' }}>
            {INDEX_OPTIONS.map(opt => (
              <button
                key={opt.value}
                onClick={() => setIndexKey(opt.value)}
                style={{
                  padding: '6px 10px', fontSize: 11, fontWeight: 600, cursor: 'pointer',
                  whiteSpace: 'nowrap', flexShrink: 0,
                  background: indexKey === opt.value
                    ? 'linear-gradient(135deg,#FEA500,#986300)'
                    : 'var(--bg-card)',
                  color: indexKey === opt.value ? '#fff' : 'var(--text-secondary)',
                  border: 'none',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => load()}
            disabled={loading}
            aria-label="Refresh"
            className="shrink-0 flex items-center gap-1.5 px-2.5 py-2 xl:py-1.5 rounded-lg text-xs"
            style={{
              background: 'var(--bg-card)', border: '1px solid var(--bg-border)',
              color: 'var(--text-secondary)', cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span className="hidden xl:inline">Refresh</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center" style={{ minHeight: 300 }}>
          <div className="animate-spin rounded-full border-2 border-t-amber-500"
               style={{ width: 36, height: 36, borderColor: 'var(--bg-border)', borderTopColor: '#FEA500' }} />
        </div>
      ) : !indexStocks.length ? (
        <div className="card p-8 text-center" style={{ color: 'var(--text-secondary)' }}>
          No data available for {indexKey}
        </div>
      ) : (
        <>
          {/* KPI Row */}
          {kse && (
            <div className="grid grid-cols-1 min-[480px]:grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-2 sm:gap-2.5">
              {[
                {
                  label: `${kse.label} Change`,
                  value: `${kse.totalPts >= 0 ? '+' : ''}${kse.totalPts.toFixed(2)} pts`,
                  sub: up ? 'Index up today' : 'Index down today',
                  color: up ? '#16a34a' : '#dc2626',
                  Icon: up ? TrendingUp : TrendingDown,
                },
                {
                  label: 'Components',
                  value: kse.count.toLocaleString(),
                  sub: `across ${sectors.size} sectors`,
                  color: '#FEA500',
                  Icon: Layers,
                },
                {
                  label: 'Gainers',
                  value: kse.gainers,
                  sub: kse.count ? `${Math.round((kse.gainers / kse.count) * 100)}% of stocks` : '',
                  color: '#16a34a',
                  Icon: TrendingUp,
                },
                {
                  label: 'Losers',
                  value: kse.losers,
                  sub: kse.count ? `${Math.round((kse.losers / kse.count) * 100)}% of stocks` : '',
                  color: '#dc2626',
                  Icon: TrendingDown,
                },
                {
                  label: 'Unchanged',
                  value: kse.unchanged,
                  sub: kse.count ? `${Math.round((kse.unchanged / kse.count) * 100)}% of stocks` : '',
                  color: '#94a3b8',
                  Icon: Minus,
                },
                {
                  label: 'Volume',
                  value: formatVolume(kse.totalVol),
                  sub: 'shares traded',
                  color: '#3b82f6',
                  Icon: BarChart3,
                },
              ].map(({ label, value, sub, color, Icon }) => (
                <div key={label} className="rounded-xl px-2.5 py-3 xl:px-3 2xl:px-4 2xl:py-3.5 flex items-center gap-2 xl:gap-2.5 2xl:gap-3 min-w-0 cursor-default transition-all duration-200 [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-lg [@media(hover:hover)]:hover:shadow-black/20"
                  style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }}>
                  {/* Arrow-badge tile — same style as the dashboard index cards */}
                  <span className="w-8 h-8 xl:w-10 xl:h-10 2xl:w-12 2xl:h-12 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}>
                    <Icon size={18} strokeWidth={2.2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] xl:text-[13px]" title={label} style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                      {label}
                    </p>
                    <p className="truncate text-[clamp(16px,1.15vw,22px)] leading-tight font-number tabular-nums" style={{ color: 'var(--text-primary)', fontWeight: 800 }}>
                      {value}
                    </p>
                    {sub && <p className="truncate text-[11px] 2xl:text-[12.5px] mt-0.5" style={{ color, fontWeight: 700 }}>{sub}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Summary (left) · Sector wheel (middle) · Top sectors by weight (right) */}
          <div className="card grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]" style={{ padding: 16 }}>
            <div className="xl:pr-6 xl:border-r pb-5 xl:pb-0 border-b xl:border-b-0" style={{ borderColor: 'var(--bg-border)' }}>
              <TodaySummary bare indexKey={indexKey} label={kse?.label ?? indexKey} level={indexLevels[indexKey]} stocks={indexStocks} />
            </div>
            <div className="min-w-0">
            <div style={{ marginBottom: 8 }}>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                SECTOR ALLOCATION — {kse?.label}
              </p>
              <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                Weighted by market cap · hover or click a sector to explore
              </p>
            </div>
            <SectorWheel
              sectors={sectors}
              allSectorNames={allSectorNames}
              selected={selected}
              onSelect={setSelected}
            />
            </div>
          </div>

          {/* Drill-down panel — full width below wheel */}
          {selected && (
            <div className="card" style={{ padding: 16 }}>
              {!selData ? (
                <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  <span style={{ fontSize: 24 }}>📭</span>
                  <p style={{ marginTop: 8, fontWeight: 600, color: 'var(--text-primary)' }}>{selected}</p>
                  <p style={{ fontSize: 13 }}>No {kse?.label} stocks in this sector</p>
                </div>
              ) : (
                <>
                  {/* Sector KPI bar — header row + responsive stat grid */}
                  <div className="rounded-[10px] p-3 sm:px-5 sm:py-3.5 mb-3.5 flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-8"
                    style={{ background: selData.color + '14', border: `1px solid ${selData.color}44` }}>
                    <div className="flex items-center justify-between gap-3 lg:contents">
                      <div className="truncate text-sm sm:text-[15px] font-bold" style={{ color: selData.color }}>{selected}</div>
                      <button onClick={() => setSelected(null)}
                        className="inline-flex items-center gap-1 shrink-0 lg:order-last lg:ml-auto"
                        style={{ padding: '4px 10px', borderRadius: 6, fontSize: 11,
                          background: 'var(--bg-hover)', border: '1px solid var(--bg-border)',
                          color: 'var(--text-secondary)', cursor: 'pointer' }}>
                        <X size={12} /> Close
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3 lg:flex lg:gap-8">
                      {[
                        ['Stocks',        String(selData.stocks.length), 'var(--text-primary)'],
                        ['Avg Change',    fmtPct(selData.pctChange),     selData.pctChange >= 0 ? '#4ade80' : '#f87171'],
                        ['Mkt Cap',       formatCompactMC(selData.marketCap), '#60a5fa'],
                        ['Mkt Cap (USD)', usdPkr ? formatCompactMC(selData.marketCap / usdPkr).replace('Rs ', '$') : '—', '#60a5fa'],
                      ].map(([l, v, c]) => (
                        <div key={String(l)} className="min-w-0">
                          <div style={{ fontSize: 9, color: 'var(--text-secondary)', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 2 }}>{l}</div>
                          <div className="text-[15px] sm:text-[17px] truncate" style={{ fontWeight: 700, color: String(c), fontVariantNumeric: 'tabular-nums' }}>{v}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Stock grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(260px,100%),1fr))', gap: 8 }}>
                    {selData.stocks
                      .slice().sort((a, b) => Math.abs(b.changePct ?? 0) - Math.abs(a.changePct ?? 0))
                      .map(q => {
                        const chg = q.changePct ?? 0
                        const up2 = chg >= 0
                        return (
                          <Link prefetch={false} key={q.symbol} href={`/stocks/${q.symbol}`}
                            style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                              padding: '10px 14px', borderRadius: 8, textDecoration: 'none',
                              background: 'var(--bg-hover)', border: '1px solid var(--bg-border)',
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 700, fontSize: 13, color: '#FEA500' }}>{q.symbol}</div>
                              <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginTop: 1 }}>
                                {(q.name ?? '').slice(0, 24)}
                              </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                                {q.price?.toFixed(2) ?? '—'}
                              </div>
                              <div style={{ fontSize: 11, fontWeight: 600, color: up2 ? '#4ade80' : '#f87171', fontVariantNumeric: 'tabular-nums' }}>
                                {fmtPct(chg)}
                              </div>
                            </div>
                          </Link>
                        )
                      })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Top Points Contributors */}
          <div className="card" style={{ padding: 16 }}>
            <div className="flex flex-wrap items-start justify-between gap-3" style={{ marginBottom: 10 }}>
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                  TOP POINTS CONTRIBUTORS — {kse?.label}
                </p>
                <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {contribBy === 'stock' ? 'Stocks ranked by absolute index point impact' : 'Sectors ranked by index points added or taken away'}
                </p>
                {updatedAt && (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                    Live · updated {updatedAt.toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · refreshes every minute
                  </p>
                )}
              </div>
              <div className="flex gap-1 p-1 rounded-lg w-full sm:w-auto" style={{ backgroundColor: 'var(--bg-hover)' }}>
                {([['stock', 'By stock'], ['sector', 'By sector']] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setContribBy(k)} aria-pressed={contribBy === k}
                    className="flex-1 sm:flex-none px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors"
                    style={contribBy === k ? { background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff' } : { color: 'var(--text-secondary)' }}>
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile: top 8 gainers + 8 losers as cards */}
            <div className="md:hidden space-y-3 sm:space-y-0 sm:grid sm:grid-cols-2 sm:gap-4">
              {/* Gainers */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider mb-2 flex items-center gap-1" style={{ color: '#16a34a' }}><TrendingUp size={12} /> Top Point Contributors</p>
                <div className="space-y-1.5">
                  {(contribBy === 'stock' ? (topContribsSplit?.g ?? []) : sectorBars.filter(b => b.pts >= 0)).slice(0, 8).map((b, _i, arr) => (
                    <div key={b.symbol} className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ backgroundColor: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.15)' }}>
                      {contribBy === 'stock'
                        ? <Link prefetch={false} href={`/stocks/${b.symbol}`} className="font-bold text-xs shrink-0 w-16 truncate" style={{ color: '#FEA500', textDecoration: 'none' }}>{b.symbol}</Link>
                        : <span className="font-bold text-xs shrink-0 w-[42%] truncate" style={{ color: 'var(--text-primary)' }} title={b.name}>{b.name}</span>}
                      <div className="flex-1 min-w-0">
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-border)' }}>
                          <div className="h-full rounded-full" style={{ width: `${Math.min(Math.abs(b.pts) / Math.abs(arr[0]?.pts || 1) * 100, 100)}%`, backgroundColor: '#22c55e' }} />
                        </div>
                      </div>
                      <span className="text-xs font-bold font-number shrink-0" style={{ color: '#4ade80' }}>+{b.pts.toFixed(2)}</span>
                      <span className="text-[10px] font-semibold font-number shrink-0" style={{ color: '#16a34a' }}>{fmtPct(b.pct)}</span>
                    </div>
                  ))}
                </div>
              </div>
              {/* Losers */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider mb-2 flex items-center gap-1" style={{ color: '#dc2626' }}><TrendingDown size={12} /> Top Point Decliners</p>
                <div className="space-y-1.5">
                  {(contribBy === 'stock' ? (topContribsSplit?.l ?? []) : sectorBars.filter(b => b.pts < 0)).slice(0, 8).map((b, _i, arr) => (
                    <div key={b.symbol} className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ backgroundColor: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.15)' }}>
                      {contribBy === 'stock'
                        ? <Link prefetch={false} href={`/stocks/${b.symbol}`} className="font-bold text-xs shrink-0 w-16 truncate" style={{ color: '#FEA500', textDecoration: 'none' }}>{b.symbol}</Link>
                        : <span className="font-bold text-xs shrink-0 w-[42%] truncate" style={{ color: 'var(--text-primary)' }} title={b.name}>{b.name}</span>}
                      <div className="flex-1 min-w-0">
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-border)' }}>
                          <div className="h-full rounded-full" style={{ width: `${Math.min(Math.abs(b.pts) / Math.abs(arr[0]?.pts || 1) * 100, 100)}%`, backgroundColor: '#ef4444' }} />
                        </div>
                      </div>
                      <span className="text-xs font-bold font-number shrink-0" style={{ color: '#f87171' }}>{b.pts.toFixed(2)}</span>
                      <span className="text-[10px] font-semibold font-number shrink-0" style={{ color: '#dc2626' }}>{fmtPct(b.pct)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Desktop: canvas histogram */}
            <div className="hidden md:block">
              <ContribHistogram key={contribBy} bars={contribBy === 'stock' ? topContribs : sectorBars} isSector={contribBy === 'sector'} />
            </div>
          </div>


        </>
      )}
    </div>
  )
}

/* ── Styled index dropdown (replaces the native <select>) ─────────────────── */
function IndexDropdown({ value, onChange, options }: {
  value: string; onChange: (v: string) => void; options: readonly { value: string; label: string }[]
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = options.find(o => o.value === value)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div ref={ref} className="xl:hidden relative flex-1 sm:flex-none sm:w-52 min-w-0">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} aria-label="Select index"
        className="w-full flex items-center justify-between gap-2 rounded-xl pl-3.5 pr-3 py-2 text-sm font-semibold transition-all"
        style={{
          background: open ? '#FEA50012' : 'var(--bg-card)',
          border: `1px solid ${open ? '#FEA500' : 'var(--bg-border)'}`,
          boxShadow: open ? '0 0 0 3px #FEA50022' : 'none',
          color: 'var(--text-primary)',
        }}>
        <span className="truncate">{current?.label ?? 'Select index'}</span>
        <ChevronDown size={15} className="shrink-0 transition-transform" style={{ color: '#FEA500', transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>

      {open && (
        <ul role="listbox" className="absolute left-0 right-0 mt-1.5 z-50 max-h-72 overflow-y-auto rounded-xl p-1 shadow-2xl"
          style={{ background: 'linear-gradient(160deg, color-mix(in srgb, var(--bg-card) 55%, rgba(255,255,255,0.10)), color-mix(in srgb, var(--bg-card) 40%, transparent))', backdropFilter: 'blur(28px) saturate(180%)', WebkitBackdropFilter: 'blur(28px) saturate(180%)', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 20px 50px -12px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.12)' }}>
          {options.map(o => {
            const on = o.value === value
            return (
              <li key={o.value} role="option" aria-selected={on}>
                <button type="button" onClick={() => { onChange(o.value); setOpen(false) }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors hover:bg-[var(--bg-hover)]"
                  style={{ color: on ? '#FEA500' : 'var(--text-primary)', fontWeight: on ? 700 : 500, background: on ? '#FEA50014' : undefined }}>
                  <span className="truncate">{o.label}</span>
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

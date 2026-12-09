'use client'

// Stock vs index: both rebased to 0% on the first day of the range, so the gap
// between the lines is how much the stock beat (or trailed) the market.
// Gold is the stock, grey is the index. Price return only: dividends are not added back.

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { SectionHeading } from './stock-detail-helpers'
import { FIG, PANEL, FOCUS } from '@/lib/ui/editorial'

type DailyClose = { d: string; c: number }
type Resp = { stock: DailyClose[]; indexCloses: DailyClose[] }

const INDICES = [
  { code: 'KSE100', label: 'KSE-100' },
  // KMI-30 and All Share later: add { code: 'KMI30', label: 'KMI-30' }, { code: 'ALLSHR', label: 'All Share' }
] as const
const RANGES = [
  { key: '1M', months: 1 },
  { key: '3M', months: 3 },
  { key: '6M', months: 6 },
  { key: '1Y', months: 12 },
  { key: '3Y', months: 36 },
  { key: '5Y', months: 60 },
  { key: 'Max', months: 0 },   // 0 = all shared history
] as const
type RangeKey = typeof RANGES[number]['key']

const GOLD = '#FEA500'
const H = 220, PAD_T = 12, PAD_B = 24, PAD_R = 52   // drawn at real pixel size, width follows the card

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}%`
const fmtDate = (d: string, withYear = true) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) })

/** First date of a range, counted back from the latest trading day */
function rangeStart(last: string, months: number): string {
  const dt = new Date(last + 'T00:00:00Z')
  dt.setUTCMonth(dt.getUTCMonth() - months)
  return dt.toISOString().slice(0, 10)
}

export function StockVsIndex({ symbol }: { symbol: string }) {
  const [index, setIndex]   = useState<string>('KSE100')
  const [range, setRange]   = useState<RangeKey>('1Y')
  const [data, setData]     = useState<Resp | null>(null)
  const [loading, setLoad]  = useState(true)
  const [hover, setHover]   = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const gradId = `vsidx-${useId().replace(/:/g, '')}`
  const sectionRef = useRef<HTMLElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(720)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(e => { const w = Math.round(e[0].contentRect.width); if (w > 0) setW(w) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [loading, data])   // the chart box only exists once data has loaded

  useEffect(() => {
    let alive = true
    setLoad(true)
    fetch(`/api/stock/${symbol}/vs-index?index=${index}`)
      .then(r => r.json())
      .then((j: Resp) => { if (alive) setData(j) })
      .catch(() => { if (alive) setData({ stock: [], indexCloses: [] }) })
      .finally(() => { if (alive) setLoad(false) })
    return () => { alive = false }
  }, [symbol, index])

  // Trading days both series share, oldest first
  const aligned = useMemo(() => {
    if (!data) return []
    const im = new Map(data.indexCloses.map(x => [x.d, x.c]))
    return data.stock.filter(x => im.has(x.d)).map(x => ({ d: x.d, s: x.c, i: im.get(x.d)! }))
  }, [data])

  // A range is offered only when the history reaches back that far
  const first = aligned[0]?.d, last = aligned[aligned.length - 1]?.d
  const available = (months: number) => !!first && !!last && (months === 0 || first <= rangeStart(last, months))
  const fallback = [...RANGES].reverse().find(r => available(r.months))?.key
  const activeRange: RangeKey = available(RANGES.find(r => r.key === range)!.months) ? range : (fallback ?? range)

  const points = useMemo(() => {
    if (aligned.length < 2 || !last) return []
    const months = RANGES.find(r => r.key === activeRange)!.months
    const from = months === 0 ? '' : rangeStart(last, months)
    const slice = aligned.filter(x => x.d >= from)
    const rows = slice.length >= 2 ? slice : aligned
    const s0 = rows[0].s, i0 = rows[0].i
    return rows.map(x => ({ d: x.d, s: (x.s / s0 - 1) * 100, i: (x.i / i0 - 1) * 100, rs: x.s, ri: x.i }))
  }, [aligned, activeRange, last])

  const idxLabel = INDICES.find(x => x.code === index)!.label
  const end = points[points.length - 1]
  const gap = end ? end.s - end.i : 0

  // Scales
  const vals = points.flatMap(p => [p.s, p.i, 0])
  const lo = Math.min(...vals), hi = Math.max(...vals)
  const span = hi - lo || 1
  const yMin = lo - span * 0.08, yMax = hi + span * 0.08
  const x = (k: number) => (points.length > 1 ? (k / (points.length - 1)) * (W - PAD_R) : 0)
  const y = (v: number) => PAD_T + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD_T - PAD_B)
  const path = (key: 's' | 'i') => points.map((p, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ')

  // Quiet gridlines at round steps
  const ticks = useMemo(() => {
    if (!points.length) return []
    const raw = (yMax - yMin) / 5   // aim for 4–6 gridlines
    const mag = 10 ** Math.floor(Math.log10(raw))
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) ?? raw
    const out: number[] = []
    for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) out.push(+v.toFixed(6))
    return out
  }, [points.length, yMin, yMax])

  function onMove(clientX: number) {
    const el = svgRef.current
    if (!el || points.length < 2) return
    const r = el.getBoundingClientRect()
    const px = ((clientX - r.left) / r.width) * W
    const k = Math.round((Math.min(Math.max(px, 0), W - PAD_R) / (W - PAD_R)) * (points.length - 1))
    setHover(k)
  }
  // Last hovered day: the guide, dots and tooltip glide there and stay while fading out
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => { if (hover != null) setAt(hover) }, [hover])
  useEffect(() => { setAt(null); setHover(null) }, [index, activeRange])
  const tipRef = useRef<HTMLDivElement>(null)
  const [tipW, setTipW] = useState(170)
  useEffect(() => { if (tipRef.current) setTipW(tipRef.current.offsetWidth) }, [at])
  const ap = at != null ? points[at] : null

  // Draw like the Compare tab: wait until the chart is on screen, paint it at 0,
  // then let each line trace itself in. Replays when the index or period changes.
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = sectionRef.current
    if (!el || seen) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  const drawKey = `${index}|${activeRange}|${points.length}|${points[0]?.d ?? ''}`
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setReady(false)
    if (!seen || points.length < 2) return
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setReady(true)) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [drawKey, seen])  // eslint-disable-line react-hooks/exhaustive-deps
  const go = ready
  const DRAW = 'cubic-bezier(.25,.75,.25,1)', GLIDE = 'cubic-bezier(.3,.7,.3,1)'

  return (
    <section ref={sectionRef} className={`${PANEL} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeading>{symbol} vs {INDICES.length > 1 ? 'Index' : INDICES[0].label}</SectionHeading>
        <div className="flex flex-wrap items-center gap-2">
          {INDICES.length > 1 && (
            <Segmented items={INDICES.map(i => ({ key: i.code, label: i.label }))} value={index} onChange={setIndex} label="Benchmark index" />
          )}
          <Segmented items={RANGES.map(r => ({ key: r.key, label: r.key, disabled: !loading && aligned.length > 1 && !available(r.months) }))}
            value={activeRange} onChange={k => setRange(k as RangeKey)} label="Period" />
        </div>
      </div>

      {loading ? (
        <div className="h-[300px] rounded-lg" style={{ backgroundColor: 'var(--bg-hover)' }} />
      ) : points.length < 2 ? (
        <p className="text-sm py-16 text-center" style={{ color: 'var(--text-secondary)' }}>
          Price history for {symbol} and {idxLabel} is not available right now
        </p>
      ) : (
        <>
          {/* Headline figures: stock, index, and the gap between them */}
          <div className="grid grid-cols-1 sm:grid-cols-3 mb-5 rounded-xl border border-[var(--bg-border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--bg-border)]">
            <Stat
              label={<><span className="inline-block w-3 h-[2px] rounded" style={{ background: GOLD }} />{symbol}</>}
              value={pct(end.s)} tone={end.s}
              note={<>Rs {fmtNum(points[0].rs, 2)} <span aria-hidden>→</span> Rs {fmtNum(end.rs, 2)}</>} />
            <Stat
              label={<><span className="inline-block w-3 h-[2px] rounded" style={{ background: 'var(--text-muted)' }} />{idxLabel}</>}
              value={pct(end.i)} tone={end.i}
              note={<>{fmtNum(points[0].ri, 0)} <span aria-hidden>→</span> {fmtNum(end.ri, 0)} pts</>} />
            <Stat
              label={<>Difference</>}
              value={`${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(2)} pts`} tone={gap}
              note={Math.abs(gap) < 0.005 ? <>In line with the {idxLabel}</>
                : <>{gap > 0 ? 'Outperformed' : 'Underperformed'} since {fmtDate(points[0].d)}</>} />
          </div>

          {/* Chart */}
          <div ref={boxRef} className="relative">
            <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block select-none" role="img"
              aria-label={`${symbol} ${pct(end.s)} vs ${idxLabel} ${pct(end.i)} over ${activeRange}`}
              onMouseMove={e => onMove(e.clientX)} onMouseLeave={() => setHover(null)}
              onTouchStart={e => onMove(e.touches[0].clientX)} onTouchMove={e => onMove(e.touches[0].clientX)} onTouchEnd={() => setHover(null)}>
              {ticks.map(t => (
                <g key={t}>
                  <line x1={0} x2={W - PAD_R} y1={y(t)} y2={y(t)} stroke="var(--bg-border)" strokeWidth={1}
                    strokeDasharray={t === 0 ? undefined : '2 4'} />
                  <text x={W - PAD_R + 8} y={y(t) + 4} fontSize={11} fill="var(--text-secondary)" className="tabular-nums">
                    {t > 0 ? '+' : t < 0 ? '−' : ''}{Math.abs(t).toFixed(Math.abs(t) < 10 && t % 1 ? 1 : 0)}%
                  </text>
                </g>
              ))}
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={GOLD} stopOpacity={0.16} />
                  <stop offset="100%" stopColor={GOLD} stopOpacity={0} />
                </linearGradient>
              </defs>

              {/* Soft area under the stock line, fades in once the lines are drawn */}
              <path d={`${path('s')} L${x(points.length - 1).toFixed(1)},${y(Math.max(yMin, 0)).toFixed(1)} L0,${y(Math.max(yMin, 0)).toFixed(1)} Z`}
                fill={`url(#${gradId})`} className="vsidx-motion"
                style={{ opacity: go ? 1 : 0, transition: go ? 'opacity 1.2s ease 1.6s' : 'none' }} />

              {/* Hover guide: one line that glides between days */}
              {at != null && (
                <line x1={0} x2={0} y1={PAD_T} y2={H - PAD_B} stroke="var(--text-secondary)" strokeOpacity={0.45} strokeDasharray="3 3"
                  className="vsidx-motion"
                  style={{ transform: `translateX(${x(at)}px)`, opacity: hover != null ? 1 : 0, transition: `transform .28s ${GLIDE}, opacity .2s ease` }} />
              )}

              {/* Lines trace in along their own path: stock first, index 160ms behind */}
              {([['s', GOLD, 2, 0], ['i', 'var(--text-muted)', 1.6, 1]] as const).map(([k, color, w, si]) => (
                <g key={k}>
                  <path d={path(k)} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"
                    pathLength={1} strokeDasharray="1 1" strokeDashoffset={go ? 0 : 1} className="vsidx-motion"
                    style={{ transition: go ? `stroke-dashoffset 2.6s ${DRAW} ${si * 160}ms` : 'none' }} />
                  {/* end-point dot */}
                  <circle cx={x(points.length - 1)} cy={y(end[k])} r={2.8} fill={color} stroke="var(--bg-card)" strokeWidth={1.5}
                    className="vsidx-motion"
                    style={{ opacity: go ? 1 : 0, transition: go ? `opacity .4s ease ${2.4 + si * 0.16}s` : 'none' }} />
                  {/* hover dot that glides along the line */}
                  {ap && at != null && (
                    <circle cx={0} cy={0} r={4.5} fill={color} stroke="var(--bg-card)" strokeWidth={2} className="vsidx-motion"
                      style={{ transform: `translate(${x(at)}px, ${y(ap[k])}px)`, opacity: hover != null ? 1 : 0,
                        transition: `transform .28s ${GLIDE}, opacity .2s ease` }} />
                  )}
                </g>
              ))}

              {/* First and last dates */}
              <text x={0} y={H - 6} fontSize={11} fill="var(--text-secondary)">{fmtDate(points[0].d)}</text>
              <text x={W - PAD_R} y={H - 6} fontSize={11} fill="var(--text-secondary)" textAnchor="end">{fmtDate(end.d)}</text>
            </svg>
            <style>{`@media (prefers-reduced-motion: reduce) { .vsidx-motion { transition: none !important; } }`}</style>

            {ap && at != null && (() => {
              // Sit right of the guide, flip left near the edge; slides either way
              const gx = x(at)
              const left = gx + 12 + tipW > W - PAD_R ? gx - 12 - tipW : gx + 12
              return (
                <div ref={tipRef} className="vsidx-motion pointer-events-none absolute top-2 z-10 rounded-lg border border-[var(--bg-border)] bg-[var(--bg-card)] px-3 py-2 text-[12px] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.25)]"
                  style={{ left: 0, transform: `translateX(${Math.max(0, left)}px)`, opacity: hover != null ? 1 : 0,
                    transition: `transform .28s ${GLIDE}, opacity .2s ease` }}>
                  <p className="mb-1" style={{ color: 'var(--text-secondary)' }}>{fmtDate(ap.d)}</p>
                  <Row swatch={GOLD} label={symbol} v={ap.s} />
                  <Row swatch="var(--text-muted)" label={idxLabel} v={ap.i} />
                  <p className="mt-1 pt-1 border-t border-[var(--bg-border)] flex justify-between gap-4" style={{ color: 'var(--text-primary)' }}>
                    Gap <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>{(ap.s - ap.i >= 0 ? '+' : '−') + Math.abs(ap.s - ap.i).toFixed(2)} pts</span>
                  </p>
                </div>
              )
            })()}
          </div>

          <p className="mt-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Price return from daily closes, dividends not included · Data: Capital Stake
          </p>
        </>
      )}
    </section>
  )
}

const fmtNum = (v: number, dp: number) => v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })

function Stat({ label, value, tone, note }: { label: React.ReactNode; value: string; tone: number; note: React.ReactNode }) {
  return (
    <div className="px-4 py-3.5">
      <p className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--text-primary)' }}>{label}</p>
      <p className={`${FIG} text-[28px] leading-none mt-2`} style={{ color: Math.abs(tone) < 0.005 ? 'var(--text-primary)' : tone > 0 ? '#16a34a' : '#dc2626' }}>{value}</p>
      <p className="mt-2 text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>{note}</p>
    </div>
  )
}

function Row({ swatch, label, v }: { swatch: string; label: string; v: number }) {
  return (
    <p className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
        <span className="inline-block w-2 h-2 rounded-full" style={{ background: swatch }} />{label}
      </span>
      <span className="tabular-nums font-medium" style={{ color: 'var(--text-primary)' }}>{pct(v)}</span>
    </p>
  )
}

function Segmented({ items, value, onChange, label }: {
  items: { key: string; label: string; disabled?: boolean }[]; value: string; onChange: (k: string) => void; label: string
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-[var(--bg-border)] p-0.5">
      {items.map(it => {
        const on = it.key === value
        return (
          <button key={it.key} type="button" disabled={it.disabled} aria-pressed={on} onClick={() => onChange(it.key)}
            title={it.disabled ? 'Not enough price history for this period' : undefined}
            className={`h-7 px-2.5 rounded-md text-[12px] transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${FOCUS} ${on ? 'font-medium' : ''}`}
            style={on ? { background: 'var(--bg-hover)', color: 'var(--text-primary)' } : { color: 'var(--text-secondary)' }}>
            {it.label}
          </button>
        )
      })}
    </div>
  )
}

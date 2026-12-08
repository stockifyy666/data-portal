'use client'

import { useState, useEffect, useMemo } from 'react'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import SymbolLogo from '@/components/ui/SymbolLogo'
import { FIG, FOCUS } from '@/lib/ui/editorial'
import type { EnrichedHolding } from '../types'
import { fmtPKR } from '../format'
import { Pill } from '../ui'
import { buildSectors, ALLOC_COLORS } from './sectors'

// Sector allocation donut with drill-down (like the Indices sector wheel):
// click a sector → the wheel spins in and shows that sector's holdings (shades of the
// sector colour); click a holding → its stock page; click the centre / "All sectors" → back.
// 0 → 1 over `ms` with ease-out, restarting whenever `key` changes (drives the wheel sweep).
// requestAnimationFrame + a plain SVG attribute update = smooth 60fps, no layout work.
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

export default function SectorAllocation({ holdings, centerLabel = 'Total value', wide = false }: { holdings: EnrichedHolding[]; centerLabel?: string; wide?: boolean }) {
  const sectors = useMemo(() => buildSectors(holdings), [holdings])
  const [hover,  setHover]  = useState<number | null>(null)
  const [selSec, setSelSec] = useState<string | null>(null)
  useEffect(() => { setHover(null) }, [selSec])
  // Sector disappeared (e.g. last holding sold) → back to all sectors
  useEffect(() => { if (selSec && !sectors.some(s => s.name === selSec)) setSelSec(null) }, [sectors, selSec])

  const secIdx = selSec ? sectors.findIndex(s => s.name === selSec) : -1
  const drill  = secIdx >= 0
  const secCol = drill ? ALLOC_COLORS[secIdx % ALLOC_COLORS.length] : ''

  type Item = { key: string; label: string; sub?: string; value: number; pnl: number; count?: number; color: string; shade: number }
  const items: Item[] = useMemo(() => {
    if (drill) {
      const hs = sectors[secIdx].holdings.map(h => {
        const cost = h.quantity * h.average_price
        const val  = h.ltp > 0 ? h.quantity * h.ltp : cost
        return { key: h.symbol, label: h.symbol, sub: h.name, value: val, pnl: val - cost }
      }).sort((a, b) => b.value - a.value)
      return hs.map((h, i) => ({ ...h, color: secCol, shade: Math.max(0.35, 1 - (i / Math.max(1, hs.length - 1)) * 0.65) }))
    }
    return sectors.map((s, i) => ({ key: s.name, label: s.name, value: s.value, pnl: s.pnl, count: s.holdings.length,
      color: ALLOC_COLORS[i % ALLOC_COLORS.length], shade: 1 }))
  }, [drill, sectors, secIdx, secCol])

  const total = items.reduce((a, s) => a + s.value, 0) || 1
  const totalPnl = items.reduce((a, s) => a + s.pnl, 0)
  const R = 62, C = 2 * Math.PI * R, GAP = 2.5
  // Every slice stays visible: tiny ones (e.g. 0.2%) get a minimum length taken from the
  // bigger ones. Labels and % always use the real values.
  const MIN  = items.length > 1 ? Math.min(9, C / items.length / 2) : 0
  const raw  = items.map(s => (s.value / total) * C)
  const bump = raw.reduce((a, l) => a + Math.max(0, MIN - l), 0)
  const big  = raw.reduce((a, l) => a + (l > MIN ? l : 0), 0) || 1
  const lens = raw.map(l => l <= MIN ? MIN : l - bump * (l / big))
  let acc = 0
  const focus = hover != null ? items[hover] : null
  // Sweep: slices grow clockwise from 12 o'clock; the ring itself never moves
  const sweep = useSweep(selSec ?? 'all')

  function pick(i: number) {
    if (drill) window.location.href = `/stocks/${items[i].key}`
    else setSelSec(items[i].key)
  }

  return (
    <div className={`grid grid-cols-1 items-start gap-5 sm:gap-6 ${wide ? 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]' : 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]'}`}>
      {/* Wheel: centred horizontally and vertically in its column */}
      <div className="relative justify-self-center self-center w-[min(260px,100%)] sm:w-[290px] xl:w-[320px] max-w-full aspect-square">
        <div className="w-full h-full" style={{ opacity: 0.25 + sweep * 0.75 }}>
          <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
            <circle cx="80" cy="80" r={R} fill="none" stroke="var(--bg-hover)" strokeWidth="18" />
            {items.map((s, i) => {
              const len = lens[i]
              const el = <circle key={s.key} cx="80" cy="80" r={R} fill="none" stroke={s.color} strokeOpacity={s.shade}
                strokeWidth={hover === i ? 24 : 18}
                strokeDasharray={`${(items.length > 1 ? Math.max(1.5, len - GAP) : len) * sweep} ${C}`} strokeDashoffset={-acc * sweep}
                strokeLinecap="butt"
                style={{ cursor: 'pointer', transition: 'stroke-width .25s cubic-bezier(.22,1,.36,1), opacity .25s ease', opacity: hover == null || hover === i ? 1 : 0.35 }}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => pick(i)}>
                <title>{`${s.label} · ${((s.value / total) * 100).toFixed(1)}%`}</title>
              </circle>
              acc += len
              return el
            })}
            {drill && (
              <circle cx="80" cy="80" r={R - 12} fill="transparent" style={{ cursor: 'pointer' }} onClick={() => setSelSec(null)}>
                <title>Back to all sectors</title>
              </circle>
            )}
          </svg>
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-10">
          {focus ? (
            <>
              <p className="text-[12px] truncate max-w-full" style={{ color: 'var(--text-secondary)' }}>{focus.label}</p>
              <p className={`${FIG} text-[28px] xl:text-[32px] leading-tight`} style={{ color: 'var(--text-primary)' }}>{((focus.value / total) * 100).toFixed(1)}%</p>
              <p className="text-[11px] tabular-nums font-medium" style={{ color: focus.pnl >= 0 ? '#16a34a' : '#dc2626' }}>
                {focus.pnl >= 0 ? '+' : ''}{fmtPKR(focus.pnl)}
              </p>
            </>
          ) : (
            <>
              <p className="text-[12px] truncate max-w-full" style={{ color: 'var(--text-secondary)' }}>
                {drill ? selSec : centerLabel}
              </p>
              <p className={`${FIG} text-[28px] xl:text-[32px] leading-tight`} style={{ color: 'var(--text-primary)' }}>{fmtPKR(total).replace('Rs ', '')}</p>
              <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {drill ? `${items.length} stock${items.length === 1 ? '' : 's'}` : `${items.length} sector${items.length === 1 ? '' : 's'}`}
              </p>
              {drill && (
                <p className="text-[10px] font-medium mt-0.5 inline-flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                  <ArrowLeft size={12} strokeWidth={1.5} /> Tap to go back
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <div className="w-full min-w-0 space-y-1"
        style={{ opacity: 0.2 + sweep * 0.8, transform: `translateX(${(1 - sweep) * 10}px)` }}>
        {/* Legend header: breadcrumb when drilled in */}
        <div className="flex items-center justify-between px-2.5 pb-2 mb-1" style={{ borderBottom: '1px solid var(--bg-border)' }}>
          {drill ? (
            <button type="button" onClick={() => setSelSec(null)} className={`inline-flex items-center gap-1.5 text-[13px] hover:text-[var(--text-primary)] transition-colors duration-150 rounded ${FOCUS}`}
              style={{ color: 'var(--text-secondary)' }}>
              <ArrowLeft size={16} strokeWidth={1.5} /> All sectors
              <span className="text-[var(--text-primary)]">/ {selSec}</span>
            </button>
          ) : (
            <span className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>Sectors, click one to see its holdings</span>
          )}
          {drill && (
            <span className="text-[11px] font-medium tabular-nums" style={{ color: totalPnl >= 0 ? '#16a34a' : '#dc2626' }}>
              {totalPnl >= 0 ? '+' : ''}{fmtPKR(totalPnl)}
            </span>
          )}
        </div>

        {items.map((s, i) => {
          const pct = (s.value / total) * 100, up = s.pnl >= 0
          const lead = (items[0]?.value ?? 1) / total * 100 || 1
          return (
            <button type="button" key={s.key} onClick={() => pick(i)}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              className={`w-full text-left px-2.5 py-2.5 rounded-lg transition-colors duration-150 ${FOCUS}`} style={{ background: hover === i ? 'var(--bg-hover)' : 'transparent' }}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  {drill
                    ? <SymbolLogo symbol={s.key} size={26} />
                    : <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />}
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>{s.label}</span>
                      {s.count != null && (
                        <span className="text-[12px] tabular-nums shrink-0" style={{ color: 'var(--text-secondary)' }}>
                          {s.count} stock{s.count === 1 ? '' : 's'}
                        </span>
                      )}
                    </span>
                    {s.sub && <span className="block text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>{s.sub}</span>}
                  </span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  <span className={`${FIG} text-[18px]`} style={{ color: 'var(--text-primary)' }}>{pct.toFixed(1)}%</span>
                  {!drill && <ChevronRight size={16} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} />}
                </span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden mt-2" style={{ background: 'var(--bg-hover)' }}>
                <div className="h-full rounded-full transition-[width] duration-500"
                  style={{ width: `${drill ? Math.min(100, (pct / lead) * 100) : pct}%`, background: s.color, opacity: s.shade }} />
              </div>
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtPKR(s.value)}</span>
                <Pill up={up}>{up ? '+' : ''}{fmtPKR(s.pnl)}</Pill>
              </div>
            </button>
          )
        })}
        {drill && (
          <p className="px-2.5 pt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>Click a stock to open its page</p>
        )}
      </div>
    </div>
  )
}

'use client'

// NOT USED on the page right now. Kept here in case you want it back.
import { useState, useEffect, useRef, useMemo } from 'react'
import type { EnrichedHolding } from '../../types'
import { compact, fmtPKR } from '../../format'
import { buildSectors } from '../sectors'

// Full PSX sector universe — all sectors listed on Pakistan Stock Exchange
const PSX_ALL_SECTORS = [
  'Commercial Banks', 'Oil & Gas Exploration Companies', 'Cement',
  'Fertilizer', 'Power Generation & Distribution', 'Oil & Gas Marketing Companies',
  'Technology & Communication', 'Automobile Assembler', 'Pharmaceutical',
  'Steel - Alloy', 'Textile Composite', 'Chemical', 'Refinery',
  'Food & Personal Care Products', 'Engineering', 'Paper & Board',
  'Insurance', 'Glass & Ceramics', 'Cable & Electrical Goods',
  'Sugar & Allied Industries', 'Transport', 'Tobacco', 'Automobile Parts & Accessories',
  'Synthetic & Rayon', 'Leasing Companies', 'Modarabas', 'Real Estate Investment Trust',
  'Woollen', 'Jute', 'Vanaspati & Allied Industries', 'Miscellaneous',
]

const SECTOR_PALETTE = [
  '#FEA500','#3b82f6','#a855f7','#06b6d4','#f59e0b',
  '#10b981','#ef4444','#8b5cf6','#ec4899','#14b8a6',
  '#f97316','#6366f1','#84cc16','#0ea5e9','#d946ef',
  '#e11d48','#0891b2','#7c3aed','#059669','#dc2626',
  '#2563eb','#9333ea','#16a34a','#ca8a04','#0284c7',
  '#7e22ce','#15803d','#b45309','#0e7490','#be123c',
  '#1d4ed8',
]

export default function PSXSectorWheel({ holdings }: { holdings: EnrichedHolding[] }) {
  const canvasRef  = useRef<HTMLCanvasElement>(null)
  const slicesRef  = useRef<{ a0:number; a1:number; r0:number; r1:number; name:string }[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered,  setHovered]  = useState<string | null>(null)

  const portfolioSectors = useMemo(() => buildSectors(holdings), [holdings])
  const portfolioMap = useMemo(() => {
    const m = new Map<string, typeof portfolioSectors[0]>()
    portfolioSectors.forEach(s => m.set(s.name, s))
    // also try fuzzy match: "Technology" → "Technology & Communication"
    portfolioSectors.forEach(s => {
      PSX_ALL_SECTORS.forEach(psx => {
        if (!m.has(psx) && (psx.toLowerCase().includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(psx.toLowerCase().split(' ')[0]))) {
          m.set(psx, s)
        }
      })
    })
    return m
  }, [portfolioSectors])

  const total = portfolioSectors.reduce((s, d) => s + d.value, 0)

  // Merge: PSX sectors + any portfolio sectors not in the PSX list
  const allSectors = useMemo(() => {
    const extra = portfolioSectors.filter(s => !PSX_ALL_SECTORS.some(p => portfolioMap.get(p) === s))
    return [...PSX_ALL_SECTORS, ...extra.map(e => e.name)]
  }, [portfolioSectors, portfolioMap])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    const dpr = window.devicePixelRatio || 1
    const W = canvas.offsetWidth, H = canvas.offsetHeight
    canvas.width = W * dpr; canvas.height = H * dpr; ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, W, H)

    const css     = getComputedStyle(document.documentElement)
    const textPri = css.getPropertyValue('--text-primary').trim()  || '#e2e8f0'
    const textMut = css.getPropertyValue('--text-muted').trim()    || '#7a839e'
    const bgCard  = css.getPropertyValue('--bg-card').trim()       || '#111827'

    // Pie sits in the centre — label zone adds padding on all sides
    const LABEL_PAD = 110
    const cx = W / 2, cy = H / 2
    const Rout  = Math.min(W, H) / 2 - LABEL_PAD
    const Rhole = Rout * 0.44

    // 3-level alternating end-radii so adjacent labels don't collide
    const LEVELS = [Rout + 32, Rout + 55, Rout + 78]

    slicesRef.current = []
    const sw = (Math.PI * 2) / allSectors.length

    allSectors.forEach((name, idx) => {
      const a     = -Math.PI / 2 + idx * sw
      const midA  = a + sw / 2
      const sec   = portfolioMap.get(name)
      const hasHolding = !!sec
      const isAct = selected === name
      const isHov = hovered  === name
      const color = SECTOR_PALETTE[idx % SECTOR_PALETTE.length]

      const push = (isAct || isHov) ? 8 : 0
      const cx2  = cx + Math.cos(midA) * push
      const cy2  = cy + Math.sin(midA) * push

      // Draw slice
      ctx.save()
      if (hasHolding) {
        ctx.shadowColor = isAct ? color + '99' : color + '44'
        ctx.shadowBlur  = isAct ? 16 : 4
      }
      ctx.beginPath()
      ctx.moveTo(cx2, cy2)
      ctx.arc(cx2, cy2, Rout, a, a + sw)
      ctx.arc(cx2, cy2, Rhole, a + sw, a, true)
      ctx.closePath()
      if (hasHolding) {
        const rg = ctx.createRadialGradient(cx2, cy2, Rhole * 0.5, cx2, cy2, Rout)
        rg.addColorStop(0, color + 'cc')
        rg.addColorStop(1, color + (isAct ? 'ff' : 'dd'))
        ctx.fillStyle = rg
      } else {
        ctx.fillStyle = isHov ? 'rgba(100,116,139,0.35)' : 'rgba(71,85,105,0.18)'
      }
      ctx.fill()
      ctx.restore()

      // Border
      ctx.strokeStyle = bgCard + 'cc'; ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(cx2, cy2)
      ctx.arc(cx2, cy2, Rout, a, a + sw)
      ctx.arc(cx2, cy2, Rhole, a + sw, a, true)
      ctx.closePath(); ctx.stroke()

      // Leader line + label
      const lineStart = Rout + 4
      const lineEnd   = LEVELS[idx % 3]
      const sx  = cx + Math.cos(midA) * lineStart
      const sy  = cy + Math.sin(midA) * lineStart
      const ex  = cx + Math.cos(midA) * lineEnd
      const ey  = cy + Math.sin(midA) * lineEnd
      const onRight = ex >= cx

      // Elbow: radial segment → short horizontal tick
      const TICK = 10
      const tx  = ex + (onRight ? TICK : -TICK)
      const ty  = ey

      const lineColor = hasHolding ? color : 'rgba(100,116,139,0.35)'
      ctx.strokeStyle = lineColor; ctx.lineWidth = hasHolding ? 1.2 : 0.7
      ctx.setLineDash(hasHolding ? [] : [2, 2])
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke()
      ctx.setLineDash([])

      // Label at end of tick
      const labelX = tx + (onRight ? 3 : -3)
      const short  = name.length > 20 ? name.slice(0, 19) + '…' : name
      const fsize  = hasHolding ? 8 : 7
      ctx.font = `${hasHolding ? '700' : '400'} ${fsize}px system-ui`
      ctx.fillStyle   = hasHolding ? (isAct || isHov ? color : 'var(--text-primary, #e2e8f0)') : 'rgba(100,116,139,0.6)'
      ctx.textAlign   = onRight ? 'left' : 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(short, labelX, ty)

      slicesRef.current.push({ a0: a, a1: a + sw, r0: Rhole, r1: Rout, name })
    })

    // Center hole
    ctx.beginPath(); ctx.arc(cx, cy, Rhole - 1, 0, Math.PI * 2)
    ctx.fillStyle = bgCard; ctx.fill()

    // Center text
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    if (selected) {
      const sec = portfolioMap.get(selected)
      const short = selected.length > 13 ? selected.slice(0, 12) + '…' : selected
      ctx.fillStyle = textMut; ctx.font = '600 8px system-ui'
      ctx.fillText(short, cx, cy - 14)
      if (sec) {
        ctx.fillStyle = textPri; ctx.font = 'bold 13px system-ui'
        const mv = compact(sec.value, 1)
        ctx.fillText(mv, cx, cy)
        ctx.fillStyle = sec.pnl >= 0 ? '#4ade80' : '#f87171'
        ctx.font = '600 8px system-ui'
        ctx.fillText(`${sec.pnl >= 0 ? '+' : ''}${fmtPKR(sec.pnl)}`, cx, cy + 14)
      } else {
        ctx.fillStyle = textMut; ctx.font = '9px system-ui'
        ctx.fillText('No holdings', cx, cy + 4)
      }
    } else {
      ctx.fillStyle = textMut; ctx.font = '600 9px system-ui'; ctx.fillText('PSX Sectors', cx, cy - 14)
      ctx.fillStyle = textPri; ctx.font = 'bold 13px system-ui'
      const tv = compact(total, 1)
      ctx.fillText(tv, cx, cy)
      ctx.fillStyle = textMut; ctx.font = '8px system-ui'
      ctx.fillText(`${portfolioSectors.length} / ${allSectors.length} sectors`, cx, cy + 14)
    }
  }, [allSectors, portfolioMap, selected, hovered, total, portfolioSectors.length])

  function hitTest(e: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!
    const rect   = canvas.getBoundingClientRect()
    const px = (e.clientX - rect.left) * (canvas.offsetWidth  / rect.width)
    const py = (e.clientY - rect.top)  * (canvas.offsetHeight / rect.height)
    const cx = canvas.offsetWidth / 2, cy = canvas.offsetHeight / 2
    const dx = px - cx, dy = py - cy
    const dist = Math.sqrt(dx * dx + dy * dy)
    let ang = Math.atan2(dy, dx)
    if (ang < -Math.PI / 2) ang += Math.PI * 2
    return slicesRef.current.find(s => dist >= s.r0 && dist <= s.r1 + 6 && ang >= s.a0 && ang < s.a1) ?? null
  }

  function onMove(e: React.MouseEvent<HTMLCanvasElement>) {
    const sl = hitTest(e)
    e.currentTarget.style.cursor = sl ? 'pointer' : 'default'
    setHovered(sl ? sl.name : null)
  }

  function onClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const sl = hitTest(e)
    setSelected(prev => sl ? (prev === sl.name ? null : sl.name) : null)
  }

  const selectedSec = selected ? portfolioMap.get(selected) : null

  return (
    <div className="flex flex-col sm:grid gap-6" style={{ gridTemplateColumns: '520px 1fr', alignItems: 'start' }}>
      {/* Wheel */}
      <canvas ref={canvasRef} onMouseMove={onMove} onMouseLeave={() => setHovered(null)} onClick={onClick}
        style={{ width: '100%', height: 480, display: 'block', cursor: 'default' }} />

      {/* Right panel */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
        {/* Header */}
        {!selected ? (
          <>
            <p style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>
              Your Holdings by Sector
            </p>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: '0 0 8px' }}>
              {portfolioSectors.length} of {allSectors.length} PSX sectors · click a slice to explore
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {portfolioSectors.map((sec, idx) => {
                const color = SECTOR_PALETTE[allSectors.indexOf(sec.name) % SECTOR_PALETTE.length] || SECTOR_PALETTE[idx]
                const share = total > 0 ? ((sec.value / total) * 100).toFixed(2) : '0.00'
                const up    = sec.pnl >= 0
                return (
                  <button key={sec.name} onClick={() => setSelected(prev => prev === sec.name ? null : sec.name)}
                    style={{
                      display: 'grid', gridTemplateColumns: '10px 1fr auto',
                      alignItems: 'center', gap: 8, padding: '7px 8px',
                      borderRadius: 6, border: '1px solid transparent',
                      background: 'var(--bg-hover)', cursor: 'pointer', width: '100%',
                    }}>
                    <div style={{ width: 10, height: 10, borderRadius: 3, background: color }} />
                    <div style={{ minWidth: 0, textAlign: 'left' }}>
                      <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sec.name}</div>
                      <div style={{ fontSize: 9, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>{share}% · {sec.holdings.length} stock{sec.holdings.length !== 1 ? 's' : ''}</div>
                    </div>
                    <div style={{ fontSize: 10, fontWeight: 500, color: up ? '#4ade80' : '#f87171', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                      {up ? '+' : ''}{fmtPKR(sec.pnl)}
                    </div>
                  </button>
                )
              })}
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <button onClick={() => setSelected(null)} style={{
                fontSize: 10, color: 'var(--text-muted)', background: 'var(--bg-hover)',
                border: '1px solid var(--bg-border)', borderRadius: 5, padding: '3px 10px', cursor: 'pointer',
              }}>← Back</button>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)' }}>{selected}</span>
            </div>

            {selectedSec ? (
              <>
                {/* Sector summary strip */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 8 }}>
                  {[
                    ['Market Value', fmtPKR(selectedSec.value)],
                    ['Unrealised P&L', `${selectedSec.pnl >= 0 ? '+' : ''}${fmtPKR(selectedSec.pnl)}`],
                    ['Portfolio Share', `${total > 0 ? ((selectedSec.value / total) * 100).toFixed(2) : '0.00'}%`],
                  ].map(([lbl, val]) => (
                    <div key={lbl} style={{ background: 'var(--bg-hover)', borderRadius: 8, padding: '8px 10px' }}>
                      <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 2 }}>{lbl}</div>
                      <div style={{ fontSize: 12, fontWeight: 500, color: lbl === 'Unrealised P&L' ? (selectedSec.pnl >= 0 ? '#4ade80' : '#f87171') : 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{val}</div>
                    </div>
                  ))}
                </div>
                {/* Holdings in this sector */}
                <p style={{ fontSize: 10, fontWeight: 500, color: 'var(--text-muted)', margin: '0 0 6px' }}>
                  Holdings in this sector
                </p>
                {selectedSec.holdings.map(h => {
                  const cost  = h.quantity * h.average_price
                  const mktV  = h.ltp > 0 ? h.quantity * h.ltp : cost
                  const pnl   = mktV - cost
                  const pct   = cost > 0 ? (pnl / cost) * 100 : 0
                  const up    = pnl >= 0
                  const dayPnl = h.ltp > 0 && h.prevClose > 0 ? h.quantity * (h.ltp - h.prevClose) : null
                  return (
                    <div key={h.id} style={{
                      border: '1px solid var(--bg-border)', borderRadius: 10, padding: '10px 12px',
                      marginBottom: 6, background: 'var(--bg-hover)',
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                        <div>
                          <a href={`/stocks/${h.symbol}`} style={{ fontSize: 13, fontWeight: 500, color: '#FEA500', textDecoration: 'none' }}>{h.symbol}</a>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>{h.name}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 13, fontWeight: 500, color: up ? '#4ade80' : '#f87171', fontVariantNumeric: 'tabular-nums' }}>
                            {up ? '+' : ''}{pct.toFixed(2)}%
                          </div>
                          <div style={{ fontSize: 10, color: up ? '#4ade80' : '#f87171', fontVariantNumeric: 'tabular-nums' }}>
                            {up ? '+' : ''}{fmtPKR(pnl)}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
                        {[
                          ['Mkt Val', fmtPKR(mktV)],
                          ['LTP', h.ltp > 0 ? `${h.ltp.toFixed(2)}` : '—'],
                          ['Avg', `${h.average_price.toFixed(2)}`],
                          ['Qty', h.quantity.toLocaleString()],
                        ].map(([lbl, val]) => (
                          <div key={lbl}>
                            <div style={{ fontSize: 8, color: 'var(--text-muted)' }}>{lbl}</div>
                            <div style={{ fontSize: 10, fontWeight: 500, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>{val}</div>
                          </div>
                        ))}
                      </div>
                      {dayPnl !== null && (
                        <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--bg-border)', fontSize: 9, color: 'var(--text-muted)' }}>
                          Today: <span style={{ fontWeight: 500, color: dayPnl >= 0 ? '#4ade80' : '#f87171', fontVariantNumeric: 'tabular-nums' }}>
                            {dayPnl >= 0 ? '+' : ''}{fmtPKR(dayPnl)}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: 32, marginBottom: 8 }}>📭</div>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', marginBottom: 4 }}>No holdings in this sector</div>
                <div style={{ fontSize: 11 }}>You don&apos;t have any stocks from the <strong>{selected}</strong> sector in your portfolio.</div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ─── Sunburst: sector outer + companies inner ──────────────────────────────────

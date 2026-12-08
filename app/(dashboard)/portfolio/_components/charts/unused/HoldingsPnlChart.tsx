'use client'

// NOT USED on the page right now. Kept here in case you want it back.
import { useState, useEffect, useRef } from 'react'
import type { EnrichedHolding } from '../../types'
import { compact, fmtPKR } from '../../format'

// ─── Premium P&L Histogram ────────────────────────────────────────────────────

export default function HoldingsPnlChart({ holdings }: { holdings: EnrichedHolding[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const barsRef = useRef<{ x: number; w: number; h: EnrichedHolding; pnl: number; pct: number; mktVal: number }[]>([])
  const [tip, setTip] = useState<{ x: number; y: number; h: EnrichedHolding; pnl: number; pct: number; mktVal: number } | null>(null)

  const data = holdings.map(h => {
    const mktVal = h.ltp > 0 ? h.quantity * h.ltp : h.quantity * h.average_price
    const cost   = h.quantity * h.average_price
    const pnl    = mktVal - cost
    const pct    = cost > 0 ? (pnl / cost) * 100 : 0
    return { h, pnl, pct, mktVal }
  }).sort((a, b) => b.pnl - a.pnl)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !data.length) return
    const ctx = canvas.getContext('2d')!
    const dpr = window.devicePixelRatio || 1
    const W = canvas.offsetWidth, H = canvas.offsetHeight
    canvas.width = W * dpr; canvas.height = H * dpr; ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, W, H)

    const css     = getComputedStyle(document.documentElement)
    const textMut = css.getPropertyValue('--text-muted').trim()  || '#7a839e'
    const border  = css.getPropertyValue('--bg-border').trim()   || '#1e2232'
    const textPri = css.getPropertyValue('--text-primary').trim() || '#e2e8f0'

    const PAD = { top: 24, right: 20, bottom: 72, left: 72 }
    const cW   = W - PAD.left - PAD.right
    const cH   = H - PAD.top  - PAD.bottom

    const maxPnl  = Math.max(...data.map(d => d.pnl), 1)
    const minPnl  = Math.min(...data.map(d => d.pnl), -1)
    const range   = maxPnl - minPnl || 1
    const toY     = (v: number) => PAD.top + cH - ((v - minPnl) / range) * cH
    const z0      = toY(0)

    // Grid lines
    const steps = 5
    for (let i = 0; i <= steps; i++) {
      const v = minPnl + (range / steps) * i
      const y = toY(v)
      ctx.strokeStyle = border; ctx.lineWidth = 0.5; ctx.setLineDash([3, 4])
      ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(W - PAD.right, y); ctx.stroke()
      ctx.setLineDash([])
      const lbl = compact(v, 1)
      ctx.fillStyle = textMut; ctx.font = '9px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
      ctx.fillText(lbl, PAD.left - 6, y)
    }

    // Zero line
    ctx.strokeStyle = 'rgba(254,165,0,0.4)'; ctx.lineWidth = 1; ctx.setLineDash([5, 4])
    ctx.beginPath(); ctx.moveTo(PAD.left, z0); ctx.lineTo(W - PAD.right, z0); ctx.stroke()
    ctx.setLineDash([])

    const gW   = cW / data.length
    const bW   = Math.max(Math.min(gW * 0.62, 36), 8)
    barsRef.current = []

    data.forEach((d, i) => {
      const cx  = PAD.left + i * gW + gW / 2
      const bx  = cx - bW / 2
      const top = Math.min(toY(d.pnl), z0)
      const bh  = Math.max(Math.abs(toY(d.pnl) - z0), 1)
      const up  = d.pnl >= 0

      // Shadow glow
      ctx.save()
      ctx.shadowColor = up ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)'
      ctx.shadowBlur  = 8

      // Gradient bar
      const grad = ctx.createLinearGradient(0, top, 0, top + bh)
      if (up) {
        grad.addColorStop(0, '#4ade80')
        grad.addColorStop(1, '#15803d')
      } else {
        grad.addColorStop(0, '#f87171')
        grad.addColorStop(1, '#991b1b')
      }
      ctx.fillStyle = grad
      const r = Math.min(4, bW / 2)
      ctx.beginPath()
      if (up) {
        ctx.moveTo(bx + r, top); ctx.lineTo(bx + bW - r, top)
        ctx.quadraticCurveTo(bx + bW, top, bx + bW, top + r)
        ctx.lineTo(bx + bW, top + bh); ctx.lineTo(bx, top + bh)
        ctx.lineTo(bx, top + r); ctx.quadraticCurveTo(bx, top, bx + r, top)
      } else {
        ctx.moveTo(bx, top); ctx.lineTo(bx + bW, top)
        ctx.lineTo(bx + bW, top + bh - r); ctx.quadraticCurveTo(bx + bW, top + bh, bx + bW - r, top + bh)
        ctx.lineTo(bx + r, top + bh); ctx.quadraticCurveTo(bx, top + bh, bx, top + bh - r)
        ctx.lineTo(bx, top)
      }
      ctx.closePath(); ctx.fill()
      ctx.restore()

      // Thin white highlight strip at top of bar
      ctx.fillStyle = 'rgba(255,255,255,0.15)'
      ctx.fillRect(bx + 1, up ? top : top, bW - 2, 2)

      // % label — always above/below the zero line, never in the axis label zone
      const fontSize = Math.min(9, gW / 3.5)
      const pctStr   = `${d.pct >= 0 ? '+' : ''}${d.pct.toFixed(2)}%`
      ctx.fillStyle = up ? '#4ade80' : '#f87171'
      ctx.font = `600 ${fontSize}px system-ui`
      ctx.textAlign = 'center'
      if (up) {
        // above bar top
        ctx.textBaseline = 'bottom'
        ctx.fillText(pctStr, cx, top - 3)
      } else {
        // just above zero line so it never touches the x-axis labels
        ctx.textBaseline = 'bottom'
        ctx.fillText(pctStr, cx, z0 - 4)
      }

      // X-axis label (symbol)
      ctx.fillStyle = textMut; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
      const label = d.h.symbol.length > 5 ? d.h.symbol.slice(0, 5) : d.h.symbol
      ctx.fillText(label, cx, H - PAD.bottom + 10)

      // Mkt val under label
      if (gW > 28) {
        const mv = compact(d.mktVal, 1)
        ctx.fillStyle = 'rgba(122,131,158,0.65)'; ctx.font = '8px system-ui'
        ctx.fillText(mv, cx, H - PAD.bottom + 23)
      }

      barsRef.current.push({ x: bx - 4, w: bW + 8, h: d.h, pnl: d.pnl, pct: d.pct, mktVal: d.mktVal })
    })

    // Y-axis label
    ctx.save(); ctx.translate(12, PAD.top + cH / 2); ctx.rotate(-Math.PI / 2)
    ctx.fillStyle = textMut; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('Unrealised P&L (PKR)', 0, 0); ctx.restore()

    // Legend
    const legItems = [
      { color: '#4ade80', label: 'Profit' },
      { color: '#f87171', label: 'Loss' },
    ]
    let lx = PAD.left
    const ly = H - 10
    legItems.forEach(({ color, label }) => {
      ctx.fillStyle = color; ctx.fillRect(lx, ly - 6, 10, 7)
      ctx.fillStyle = textMut; ctx.font = '9px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'
      ctx.fillText(label, lx + 13, ly)
      lx += ctx.measureText(label).width + 26
    })
  }, [data])

  function onMove(e: React.MouseEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const px   = (e.clientX - rect.left) * (e.currentTarget.offsetWidth / rect.width)
    const bar  = barsRef.current.find(b => px >= b.x && px < b.x + b.w)
    if (!bar) { setTip(null); e.currentTarget.style.cursor = 'default'; return }
    e.currentTarget.style.cursor = 'pointer'
    setTip({ ...bar, x: e.clientX - rect.left + 14, y: e.clientY - rect.top - 8 })
  }

  return (
    <div style={{ position: 'relative' }}>
      <canvas ref={ref} onMouseMove={onMove} onMouseLeave={() => setTip(null)}
        style={{ width: '100%', height: 260, display: 'block' }} />
      {tip && (
        <div style={{
          position: 'absolute', left: tip.x, top: tip.y, pointerEvents: 'none', zIndex: 20,
          background: 'var(--bg-card)', border: '1px solid var(--bg-border)',
          borderRadius: 10, padding: '10px 14px', fontSize: 11, lineHeight: 1.85,
          boxShadow: '0 8px 28px rgba(0,0,0,0.25)', minWidth: 190,
        }}>
          <div style={{ fontWeight: 500, fontSize: 13, color: 'var(--text-primary)', marginBottom: 6 }}>
            {tip.h.symbol}
            <span style={{ fontWeight: 400, fontSize: 10, color: 'var(--text-muted)', marginLeft: 6 }}>{tip.h.name}</span>
          </div>
          {[
            ['Unrealised P&L', `${tip.pnl >= 0 ? '+' : ''}${fmtPKR(tip.pnl)}`, tip.pnl >= 0 ? '#4ade80' : '#f87171'],
            ['Return',         `${tip.pct >= 0 ? '+' : ''}${tip.pct.toFixed(2)}%`, tip.pct >= 0 ? '#4ade80' : '#f87171'],
            ['Market Value',   fmtPKR(tip.mktVal), 'var(--text-primary)'],
            ['Qty',            tip.h.quantity.toLocaleString(), 'var(--text-secondary)'],
            ['Avg Price',      `Rs ${tip.h.average_price.toFixed(2)}`, 'var(--text-secondary)'],
            ['LTP',            tip.h.ltp > 0 ? `Rs ${tip.h.ltp.toFixed(2)}` : '—', 'var(--text-secondary)'],
          ].map(([lbl, val, color]) => (
            <div key={lbl} style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>{lbl}</span>
              <span style={{ fontWeight: 500, color, fontVariantNumeric: 'tabular-nums' }}>{val}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Sector Donut Pie Chart ───────────────────────────────────────────────────

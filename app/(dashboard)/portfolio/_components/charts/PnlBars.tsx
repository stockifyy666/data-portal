'use client'

import Link from 'next/link'
import SymbolLogo from '@/components/ui/SymbolLogo'
import { EASE, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'
import type { EnrichedHolding } from '../types'
import { fmtPKR } from '../format'
import { Pill } from '../ui'

// Unrealised P&L per holding: one diverging bar each, best to worst
export default function PnlBars({ holdings }: { holdings: EnrichedHolding[] }) {
  const rows = holdings.map(h => {
    const cost = h.quantity * h.average_price
    const val  = h.ltp > 0 ? h.quantity * h.ltp : cost
    const pnl  = val - cost
    return { sym: h.symbol, name: h.name, pnl, pct: cost > 0 ? (pnl / cost) * 100 : 0 }
  }).sort((a, b) => b.pnl - a.pnl)
  const max = Math.max(1, ...rows.map(r => Math.abs(r.pnl)))
  return (
    <div className="space-y-1">
      {rows.map(r => {
        const up = r.pnl >= 0, c = up ? '#16a34a' : '#dc2626', w = (Math.abs(r.pnl) / max) * 50
        return (
          <div key={r.sym} className={`group grid grid-cols-[minmax(0,92px)_1fr_auto] sm:grid-cols-[minmax(0,140px)_1fr_auto] items-center gap-2 sm:gap-3 px-1 sm:px-2 py-2 rounded-lg transition-colors duration-150 ${EASE} [@media(hover:hover)]:hover:bg-[var(--bg-hover)]`}>
            <Link href={`/stocks/${r.sym}`} className={`flex items-center gap-2 min-w-0 rounded ${FOCUS}`}>
              <span className="hidden min-[400px]:inline-flex shrink-0"><SymbolLogo symbol={r.sym} size={32} /></span>
              <span className="min-w-0">
                <span className={`block text-[13px] font-medium truncate text-[var(--text-primary)] ${ACCENT_HOVER} transition-colors duration-150`}>{r.sym}</span>
                <span className="block text-[12px] truncate" style={{ color: 'var(--text-secondary)' }}>{r.name}</span>
              </span>
            </Link>
            <div className="relative h-2 rounded-full" style={{ background: 'var(--bg-hover)' }}>
              <span className="absolute -top-1 -bottom-1 w-px left-1/2 -translate-x-1/2" style={{ background: 'var(--text-muted)', opacity: 0.5 }} />
              <span className="absolute top-0 bottom-0 rounded-full"
                style={{ background: c, width: `${w}%`, ...(up ? { left: '50%' } : { right: '50%' }) }} />
            </div>
            <div className="text-right space-y-0.5 min-w-[72px] sm:min-w-[92px]">
              <p className="text-[13px] tabular-nums whitespace-nowrap" style={{ color: c }}>{up ? '+' : ''}{fmtPKR(r.pnl)}</p>
              <Pill up={up}>{up ? '+' : ''}{r.pct.toFixed(2)}%</Pill>
            </div>
          </div>
        )
      })}
      <div className="flex justify-between text-[12px] px-2 pt-3" style={{ color: 'var(--text-secondary)' }}>
        <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-[#dc2626]" /> Loss</span>
        <span className="flex items-center gap-2">Profit <span className="w-2 h-2 rounded-full bg-[#16a34a]" /></span>
      </div>
    </div>
  )
}

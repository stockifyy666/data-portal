'use client'

// One holding on phones and tablets
import Link from 'next/link'
import { Loader2, Trash2, Pencil } from 'lucide-react'
import { SHOW_HOLDING_EDIT_DELETE } from './HoldingRow'
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'
import { formatPrice } from '@/lib/utils/format'
import { FOCUS } from '@/lib/ui/editorial'
import type { EnrichedHolding } from '../types'
import { fmtPKR, holdingMetrics } from '../format'
import { QUIET_BTN, UP, DOWN } from '../styles'

export default function HoldingCard({ h, index, deleting, onSell, onEdit, onDelete }: {
  h: EnrichedHolding; index: number; deleting: boolean; onSell: () => void; onEdit: () => void; onDelete: () => void
}) {
  const { mktVal, pnl, pnlPct, todayPnl, up, todayUp } = holdingMetrics(h)
  const live = h.ltp > 0
  const muted = { color: 'var(--text-secondary)' }
  const stats: [string, React.ReactNode, string?, boolean?][] = [
    ['Qty',           h.quantity.toLocaleString(),                         'var(--text-secondary)', true],
    ['Avg',           formatPrice(h.average_price),                        'var(--text-secondary)'],
    ['Current price', live ? formatPrice(h.ltp) : '—',                    'var(--text-primary)', true],
    ['Mkt Val',       live ? fmtPKR(mktVal) : '—',                         'var(--text-primary)'],
    ['P&L',           live ? `${up ? '+' : ''}${fmtPKR(pnl)}` : '—',       up ? UP : DOWN, true],
    ['Return',        live ? `${up ? '+' : ''}${pnlPct.toFixed(2)}%` : '—', up ? UP : DOWN, true],
  ]

  return (
    <div className="rounded-xl p-4" style={{ border: '1px solid var(--bg-border)' }}>
      {/* Symbol + actions */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-block min-w-[14px] text-[12px] font-medium tabular-nums" style={muted}>{index + 1}</span>
            <Link href={`/stocks/${h.symbol}`} className={`font-medium text-sm text-[var(--text-primary)] rounded ${FOCUS}`}>{h.symbol}</Link>
            {isKMI(h.indexKeys, h.symbol) && <KMIBadge />}
          </div>
          <p className="text-[11px] truncate mt-0.5" style={muted}>{h.name}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={onSell} className={`h-8 px-3 rounded-lg text-[13px] transition-colors duration-150 ${QUIET_BTN}`}>Sell</button>
          {SHOW_HOLDING_EDIT_DELETE && (<>
          <button onClick={onEdit} aria-label={`Edit ${h.symbol}`} title="Edit holding"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}>
            <Pencil size={16} strokeWidth={1.5} />
          </button>
          <button onClick={onDelete} disabled={deleting} aria-label={`Remove ${h.symbol}`}
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[#dc2626] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS} disabled:opacity-40`}>
            {deleting ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> : <Trash2 size={16} strokeWidth={1.5} />}
          </button>
          </>)}
        </div>
      </div>

      {/* Key figures */}
      <div className="grid grid-cols-3 gap-x-3 gap-y-2 text-[11px]">
        {stats.map(([label, value, color, strong]) => (
          <div key={label}>
            <div className="text-[12px]" style={muted}>{label}</div>
            <div className={`tabular-nums ${strong ? 'font-medium' : ''}`} style={{ color }}>{value}</div>
          </div>
        ))}
      </div>

      {/* Today */}
      {live && h.prevClose > 0 && (
        <div className="mt-2 pt-2 flex items-center justify-between text-[10px]" style={{ borderTop: '1px solid var(--bg-border)' }}>
          <span style={{ color: 'var(--text-muted)' }}>Today</span>
          <span className="tabular-nums font-medium" style={{ color: todayUp ? UP : DOWN }}>{todayUp ? '+' : ''}{fmtPKR(todayPnl)}</span>
        </div>
      )}
    </div>
  )
}

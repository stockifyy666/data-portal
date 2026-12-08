'use client'

// One holding as a desktop table row
import Link from 'next/link'
import { Loader2, Trash2, Pencil } from 'lucide-react'
import SymbolLogo from '@/components/ui/SymbolLogo'
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'
import { formatPrice } from '@/lib/utils/format'
import { EASE, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'
import type { EnrichedHolding } from '../types'
import { fmtPKR, fmtDate, holdingMetrics } from '../format'
import { QUIET_BTN, UP, DOWN } from '../styles'

export const HOLDING_COLUMNS = ['#', 'Symbol', 'Company', 'Qty', 'Avg price', 'Invested', 'Current price', 'Market value', 'P&L', 'Today', 'Return', 'vs KSE-100', 'Added', 'Action']
/** Columns 3–11 are figures, right-aligned, and so is Action (13) */
export const isRightCol = (i: number) => (i >= 3 && i <= 11) || i === 13

export default function HoldingRow({ h, index, kse100Chg, deleting, onSell, onEdit, onDelete }: {
  h: EnrichedHolding; index: number; kse100Chg: number | null; deleting: boolean; onSell: () => void; onEdit: () => void; onDelete: () => void
}) {
  const { cost, mktVal, pnl, pnlPct, todayPnl, up, todayUp } = holdingMetrics(h)
  const live = h.ltp > 0, hasToday = live && h.prevClose > 0
  const muted = 'var(--text-muted)'
  const num = 'py-2.5 px-3 text-right tabular-nums whitespace-nowrap'

  // How the stock moved today compared with the KSE-100
  const vsIndex = hasToday && kse100Chg !== null
    ? ((h.ltp - h.prevClose) / h.prevClose) * 100 - kse100Chg
    : null

  return (
    <tr className={`group border-b border-[var(--bg-border)] last:border-b-0 hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE}`}>
      <td className="py-2.5 px-3 w-8 tabular-nums text-[var(--text-secondary)]">{index + 1}</td>
      <td className="py-2.5 px-3">
        <div className="flex items-center gap-2">
          <SymbolLogo symbol={h.symbol} size={28} />
          <Link href={`/stocks/${h.symbol}`} className={`font-medium text-[var(--text-primary)] ${ACCENT_HOVER} transition-colors duration-150 rounded ${FOCUS}`}>{h.symbol}</Link>
          {isKMI(h.indexKeys, h.symbol) && <KMIBadge />}
        </div>
      </td>
      <td className="py-2.5 px-3 max-w-[140px] truncate"><Link href={`/stocks/${h.symbol}`} tabIndex={-1} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150">{h.name}</Link></td>
      <td className={`${num} text-[var(--text-secondary)]`}>{h.quantity.toLocaleString()}</td>
      <td className={`${num} text-[var(--text-secondary)]`}>{formatPrice(h.average_price)}</td>
      <td className={`${num} text-[var(--text-primary)]`}>{fmtPKR(cost)}</td>
      <td className={`${num} text-[var(--text-primary)]`}>{live ? formatPrice(h.ltp) : '—'}</td>
      <td className={`${num} text-[var(--text-primary)]`}>{live ? fmtPKR(mktVal) : '—'}</td>
      <td className={num} style={{ color: live ? (up ? UP : DOWN) : muted }}>{live ? `${up ? '+' : ''}${fmtPKR(pnl)}` : '—'}</td>
      <td className={num} style={{ color: hasToday ? (todayUp ? UP : DOWN) : muted }}>{hasToday ? `${todayUp ? '+' : ''}${fmtPKR(todayPnl)}` : '—'}</td>
      <td className={num} style={{ color: live ? (up ? UP : DOWN) : muted }}>{live ? `${up ? '+' : ''}${pnlPct.toFixed(2)}%` : '—'}</td>
      <td className={num}>
        {vsIndex !== null
          ? <span style={{ color: vsIndex >= 0 ? UP : DOWN }}>{vsIndex >= 0 ? '+' : ''}{vsIndex.toFixed(2)}%</span>
          : <span style={{ color: muted }}>—</span>}
      </td>
      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">{fmtDate(h.updated_at)}</td>
      <td className="py-2.5 px-3">
        <div className="flex items-center justify-end gap-1">
          <button onClick={onSell} title="Sell" className={`h-8 px-3 rounded-lg text-[13px] transition-colors duration-150 ${QUIET_BTN}`}>Sell</button>
          <button onClick={onEdit} aria-label={`Edit ${h.symbol}`} title="Edit holding"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors duration-150 ${FOCUS}`}>
            <Pencil size={16} strokeWidth={1.5} />
          </button>
          <button onClick={onDelete} disabled={deleting} aria-label={`Remove ${h.symbol}`} title="Remove holding"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[#dc2626] hover:bg-[var(--bg-card)] transition-colors duration-150 ${FOCUS} disabled:opacity-40`}>
            {deleting ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> : <Trash2 size={16} strokeWidth={1.5} />}
          </button>
        </div>
      </td>
    </tr>
  )
}

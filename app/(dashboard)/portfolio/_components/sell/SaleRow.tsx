'use client'

// One sale as a desktop table row
import Link from 'next/link'
import SymbolLogo from '@/components/ui/SymbolLogo'
import { formatPrice } from '@/lib/utils/format'
import { EASE, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'
import type { Transaction } from '../types'
import { fmtPKR, fmtDate, saleMetrics } from '../format'
import { UP, DOWN } from '../styles'
import DeleteButton from '../DeleteButton'

// Deleting a sale is switched off for now (users reset the whole portfolio instead). Set true to bring it back.
export const SHOW_SALE_DELETE = false

export const SALE_COLUMNS = ['#', 'Symbol', 'Qty sold', 'Buy price', 'Sell price', 'Commission', 'Realized P&L', 'Return', 'Sold on', ...(SHOW_SALE_DELETE ? ['Action'] : [])]
/** Columns 2–7 are figures, right-aligned, and so is Action (9) */
export const isRightCol = (i: number) => (i >= 2 && i <= 7) || i === 9

export default function SaleRow({ t, index, onDelete }: { t: Transaction; index: number; onDelete: () => Promise<void> }) {
  const { realized, returnPct, isProfit } = saleMetrics(t)
  const color = isProfit ? UP : DOWN
  const num = 'py-2.5 px-3 text-right tabular-nums'
  return (
    <tr className={`group border-b border-[var(--bg-border)] last:border-b-0 hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE}`}>
      <td className="py-2.5 px-3 w-8 tabular-nums text-[var(--text-secondary)]">{index + 1}</td>
      <td className="py-2.5 px-3">
        <div className="flex items-center gap-2">
          <SymbolLogo symbol={t.symbol} size={28} />
          <Link href={`/stocks/${t.symbol}`} className={`font-medium text-[var(--text-primary)] ${ACCENT_HOVER} transition-colors duration-150 rounded ${FOCUS}`}>{t.symbol}</Link>
        </div>
      </td>
      <td className={`${num} text-[var(--text-secondary)]`}>{t.quantity.toLocaleString()}</td>
      <td className={`${num} text-[var(--text-secondary)]`}>{formatPrice(t.buy_price)}</td>
      <td className={`${num} text-[var(--text-primary)]`}>{formatPrice(t.sell_price)}</td>
      <td className={`${num} text-[var(--text-secondary)]`}>{t.commission > 0 ? fmtPKR(t.commission) : '—'}</td>
      <td className={`${num} whitespace-nowrap`} style={{ color }}>{isProfit ? '+' : ''}{fmtPKR(realized)}</td>
      <td className={num} style={{ color }}>{isProfit ? '+' : ''}{returnPct.toFixed(2)}%</td>
      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">{fmtDate(t.sold_at)}</td>
      {SHOW_SALE_DELETE && <td className="py-2.5 px-3 text-right"><DeleteButton symbol={t.symbol} what="sell" hint="Shares go back into holdings and the cash is taken back" onDelete={onDelete} /></td>}
    </tr>
  )
}

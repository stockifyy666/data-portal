'use client'

// One sale on phones and tablets
import Link from 'next/link'
import { formatPrice } from '@/lib/utils/format'
import { FOCUS } from '@/lib/ui/editorial'
import type { Transaction } from '../types'
import { fmtPKR, fmtDate, saleMetrics } from '../format'
import { UP, DOWN } from '../styles'
import DeleteButton from '../DeleteButton'
import { SHOW_SALE_DELETE } from './SaleRow'

export default function SaleCard({ t, index, onDelete }: { t: Transaction; index: number; onDelete: () => Promise<void> }) {
  const { realized, returnPct, isProfit } = saleMetrics(t)
  const color = isProfit ? UP : DOWN
  const muted = { color: 'var(--text-secondary)' }
  return (
    <div className="rounded-xl p-4" style={{ border: '1px solid var(--bg-border)' }}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block min-w-[14px] text-[12px] font-medium tabular-nums" style={muted}>{index + 1}</span>
            <Link href={`/stocks/${t.symbol}`} className={`font-medium text-sm text-[var(--text-primary)] rounded ${FOCUS}`}>{t.symbol}</Link>
          </span>
          <p className="text-[10px] mt-0.5" style={muted}>{fmtDate(t.sold_at)}</p>
        </div>
        <div className="flex items-start gap-2">
          <div className="text-right" style={{ color }}>
            <div className="tabular-nums font-medium text-sm">{isProfit ? '+' : ''}{fmtPKR(realized)}</div>
            <div className="tabular-nums text-[10px]">{isProfit ? '+' : ''}{returnPct.toFixed(2)}%</div>
          </div>
          {SHOW_SALE_DELETE && <DeleteButton symbol={t.symbol} what="sell" hint="Shares go back into holdings and the cash is taken back" onDelete={onDelete} />}
        </div>
      </div>
      <div className="grid grid-cols-2 min-[400px]:grid-cols-4 gap-2 text-[11px]">
        {[
          ['Qty', t.quantity.toLocaleString()],
          ['Buy', formatPrice(t.buy_price)],
          ['Sell', formatPrice(t.sell_price)],
          ['Comm.', t.commission > 0 ? fmtPKR(t.commission) : '—'],
        ].map(([lbl, val]) => (
          <div key={lbl}>
            <div className="text-[12px]" style={muted}>{lbl}</div>
            <div className="tabular-nums" style={muted}>{val}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

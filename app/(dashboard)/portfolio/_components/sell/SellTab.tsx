'use client'

// Sell tab: every recorded sale, PDF export, and a sector chart of what was sold
import { useMemo, useState } from 'react'
import { History, Download, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { serif, PANEL } from '@/lib/ui/editorial'
import type { StockQuote } from '@/types/market'
import { exportSalesPdf } from '@/lib/portfolio/exportPdf'
import type { EnrichedHolding, Transaction } from '../types'
import { QUIET_BTN } from '../styles'
import { ChartCard } from '../ui'
import SectorAllocation from '../charts/SectorAllocation'
import SaleCard from './SaleCard'
import SaleRow, { SALE_COLUMNS, isRightCol } from './SaleRow'
import { saleMetrics } from '../format'
import { useSortedRows, SortLabel, type SortGetters } from '../sortable'

// What each sales column sorts by
const SALE_SORT: SortGetters<Transaction> = {
  'Symbol':       t => t.symbol,
  'Qty sold':     t => t.quantity,
  'Buy price':    t => t.buy_price,
  'Sell price':   t => t.sell_price,
  'Commission':   t => t.commission,
  'Realized P&L': t => saleMetrics(t).realized,
  'Return':       t => saleMetrics(t).returnPct,
  'Sold on':      t => t.sold_at,
}
const SALE_TEXT = ['Symbol']

export default function SellTab({ transactions, quotes, loading, onDelete }: {
  transactions: Transaction[]; quotes: StockQuote[]; loading: boolean; onDelete: (id: string) => Promise<void>
}) {
  const [pdfBusy, setPdfBusy] = useState(false)
  const { sorted, col: sortCol, dir: sortDir, toggle, sortable } = useSortedRows(transactions, SALE_SORT, SALE_TEXT)

  // Each sold stock as a holding-shaped row for the chart (value = net proceeds, P&L = realized)
  const soldAsHoldings = useMemo<EnrichedHolding[]>(() => {
    const qmap = new Map(quotes.map(q => [q.symbol, q]))
    const agg  = new Map<string, { qty: number; cost: number; net: number; last: string }>()
    for (const t of transactions) {
      const a = agg.get(t.symbol) ?? { qty: 0, cost: 0, net: 0, last: t.sold_at }
      a.qty += t.quantity; a.cost += t.quantity * t.buy_price; a.net += t.quantity * t.sell_price - t.commission
      if (t.sold_at > a.last) a.last = t.sold_at
      agg.set(t.symbol, a)
    }
    return Array.from(agg.entries()).map(([sym, a]) => ({
      id: `sold-${sym}`, symbol: sym, quantity: a.qty, avg_buy_price: a.cost / a.qty, updated_at: a.last,
      name: qmap.get(sym)?.name ?? sym, ltp: a.net / a.qty, prevClose: a.net / a.qty, average_price: a.cost / a.qty,
      indexKeys: qmap.get(sym)?.indexKeys, sector: qmap.get(sym)?.sector,
    }))
  }, [transactions, quotes])

  async function exportPdf() {
    setPdfBusy(true)
    try {
      const names = new Map(quotes.map(q => [q.symbol, q.name ?? q.symbol]))
      await exportSalesPdf(transactions.map(t => ({ ...t, name: names.get(t.symbol) ?? t.symbol })))
    } catch { toast.error('Could not create the PDF') }
    finally { setPdfBusy(false) }
  }

  return (
    <>
      <div className={`${PANEL} p-4 sm:p-5 overflow-x-auto`}>
        {loading ? (
          <div className="space-y-3 p-1">
            {[1, 2, 3].map(i => <div key={i} className="h-8 rounded-lg bg-[var(--bg-hover)]" />)}
          </div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2 text-center">
            <History size={18} strokeWidth={1.5} className="mb-2" style={{ color: 'var(--text-secondary)' }} />
            <p className={`${serif.className} text-[24px] leading-tight`} style={{ color: 'var(--text-primary)' }}>No Sales Yet</p>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Click <strong>Sell</strong> on any holding to record a sale
            </p>
          </div>
        ) : (
          <>
            {/* Header + export */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3" style={{ borderBottom: '1px solid var(--bg-border)' }}>
              <div className="flex items-center gap-3 flex-wrap w-full min-[420px]:w-auto">
                <p className={`${serif.className} text-[22px] leading-tight`} style={{ color: 'var(--text-primary)' }}>
                  {transactions.length} Trade{transactions.length !== 1 ? 's' : ''} Recorded
                </p>
                <button onClick={exportPdf} disabled={pdfBusy}
                  className={`w-full min-[420px]:w-auto h-8 inline-flex items-center justify-center gap-2 px-3 rounded-lg text-[13px] transition-colors duration-150 disabled:opacity-60 ${QUIET_BTN}`}>
                  {pdfBusy ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> : <Download size={16} strokeWidth={1.5} />} Export PDF
                </button>
              </div>
            </div>

            {/* Phones and tablets */}
            <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-2">
              {sorted.map((t, i) => <SaleCard key={t.id} t={t} index={i} onDelete={() => onDelete(t.id)} />)}
            </div>

            {/* Desktop */}
            <table className="hidden lg:table w-full text-[13px]">
              <thead>
                <tr className="bg-[var(--bg-hover)]">
                  {SALE_COLUMNS.map((col, ci) => (
                    <th key={col}
                      aria-sort={sortable(col) ? (sortCol === col ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}
                      className={`py-2.5 px-3 text-[12px] font-normal whitespace-nowrap text-[var(--text-secondary)] first:rounded-l-lg last:rounded-r-lg ${isRightCol(ci) ? 'text-right' : 'text-left'}`}>
                      {sortable(col)
                        ? <SortLabel label={col} active={sortCol === col} dir={sortDir} right={isRightCol(ci)} onClick={() => toggle(col)} />
                        : col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((t, i) => <SaleRow key={t.id} t={t} index={i} onDelete={() => onDelete(t.id)} />)}
              </tbody>
            </table>
          </>
        )}
      </div>

      {soldAsHoldings.length > 0 && (
        <ChartCard title="Sector Allocation" sub="Share of sold value by sector · realized P&L">
          <SectorAllocation holdings={soldAsHoldings} centerLabel="Total sold" wide />
        </ChartCard>
      )}
    </>
  )
}

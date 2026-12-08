'use client'

// Buy tab: your holdings (cards on phones, a table on desktop) and two charts
import { Plus, Briefcase } from 'lucide-react'
import { serif, PANEL } from '@/lib/ui/editorial'
import type { EnrichedHolding } from '../types'
import { PRIMARY } from '../styles'
import { ChartCard } from '../ui'
import PnlBars from '../charts/PnlBars'
import SectorAllocation from '../charts/SectorAllocation'
import HoldingCard from './HoldingCard'
import HoldingRow, { HOLDING_COLUMNS, isRightCol } from './HoldingRow'

export default function BuyTab({ holdings, loading, deleting, kse100Chg, cash, onAdd, onSell, onEdit, onDelete }: {
  holdings: EnrichedHolding[]; loading: boolean; deleting: string | null; kse100Chg: number | null; cash: number
  onAdd: () => void; onSell: (h: EnrichedHolding) => void; onEdit: (h: EnrichedHolding) => void; onDelete: (id: string) => void
}) {
  return (
    <>
      <div className={`${PANEL} p-4 sm:p-5 overflow-x-auto`}>
        {loading ? (
          <div className="space-y-3 p-1">
            {[1, 2, 3].map(i => <div key={i} className="h-8 rounded-lg bg-[var(--bg-hover)]" />)}
          </div>
        ) : holdings.length === 0 ? (
          <div className="text-center py-16 px-6">
            <Briefcase size={18} strokeWidth={1.5} className="mx-auto mb-4 text-[var(--text-secondary)]" />
            <p className={`${serif.className} text-[24px] leading-tight mb-2`} style={{ color: 'var(--text-primary)' }}>No Holdings Yet</p>
            <p className="text-sm mb-6 max-w-sm mx-auto" style={{ color: 'var(--text-secondary)' }}>
              {cash > 0
                ? <>Buy stocks with your demo cash. We&apos;ll track market value and profit &amp; loss using live PSX prices.</>
                : <>Start by depositing demo cash, then buy stocks with it. We&apos;ll track market value and profit &amp; loss using live PSX prices.</>}
            </p>
            <button onClick={onAdd}
              className={`h-10 inline-flex items-center gap-2 px-4 rounded-xl text-sm font-medium transition-colors duration-150 ${PRIMARY}`}>
              <Plus size={16} strokeWidth={1.5} /> {cash > 0 ? 'Buy your first stock' : 'Deposit cash'}
            </button>
          </div>
        ) : (
          <>
            {/* Phones and tablets */}
            <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-2">
              {holdings.map((h, i) => (
                <HoldingCard key={h.id} h={h} index={i} deleting={deleting === h.id}
                  onSell={() => onSell(h)} onEdit={() => onEdit(h)} onDelete={() => onDelete(h.id)} />
              ))}
            </div>

            {/* Desktop */}
            <table className="hidden lg:table w-full text-[13px]">
              <thead>
                <tr className="bg-[var(--bg-hover)]">
                  {HOLDING_COLUMNS.map((col, ci) => (
                    <th key={col + ci}
                      className={`py-2.5 px-3 text-[12px] font-normal whitespace-nowrap text-[var(--text-secondary)] first:rounded-l-lg last:rounded-r-lg ${isRightCol(ci) ? 'text-right' : 'text-left'}`}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {holdings.map((h, i) => (
                  <HoldingRow key={h.id} h={h} index={i} kse100Chg={kse100Chg} deleting={deleting === h.id}
                    onSell={() => onSell(h)} onEdit={() => onEdit(h)} onDelete={() => onDelete(h.id)} />
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      {holdings.length > 0 && !loading && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ChartCard title="Unrealised P&L per Holding" sub="Best to worst, at the latest price">
            <PnlBars holdings={holdings} />
          </ChartCard>
          <ChartCard title="Sector Allocation" sub="Share of portfolio value by sector">
            <SectorAllocation holdings={holdings} />
          </ChartCard>
        </div>
      )}
    </>
  )
}

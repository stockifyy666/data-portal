'use client'

// Split tab: every recorded split and reverse split
import { ArrowRight, Split, Merge } from 'lucide-react'
import type { PortfolioEvent } from '../types'
import { fmtDate } from '../format'
import { Change } from '../ui'
import EventTable from '../charts/EventTable'

export default function SplitTab({ splits, nameOf, onDelete }: {
  splits: PortfolioEvent[]; nameOf: (symbol: string) => string; onDelete: (e: PortfolioEvent) => Promise<void>
}) {
  const tag = (text: React.ReactNode, color: string) => (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap" style={{ color }}>{text}</span>
  )
  return (
    <EventTable rows={splits} nameOf={nameOf} title="Splits" icon={<Split size={18} strokeWidth={1.5} />} accent="#3b82f6"
      onDelete={onDelete} deleteWhat="split" deleteHint="Your holding goes back to its quantity and average before the split"
      empty={{ title: 'No Splits Yet', hint: <>Use <strong>Add transaction → Split</strong> when a company splits its shares</> }}
      cols={[
        { label: 'Ratio',     cell: e => <span className="inline-flex items-center gap-1 font-medium tabular-nums">{e.ratioOld}<ArrowRight size={12} strokeWidth={1.5} style={{ opacity: 0.6 }} />{e.ratioNew}</span>, strong: true },
        { label: 'Type',      cell: e => (e.ratioNew ?? 0) > (e.ratioOld ?? 0)
            ? tag(<><Split size={14} strokeWidth={1.5} />Split</>, 'var(--text-primary)')
            : tag(<><Merge size={14} strokeWidth={1.5} />Reverse</>, '#dc2626') },
        { label: 'Shares',    cell: e => e.qtyBefore != null ? <Change from={e.qtyBefore.toLocaleString()} to={(e.qtyAfter ?? 0).toLocaleString()} /> : '—' },
        { label: 'Avg price', cell: e => e.avgBefore != null ? <Change from={e.avgBefore.toFixed(2)} to={(e.avgAfter ?? 0).toFixed(2)} /> : '—' },
        { label: 'Ex-date',   cell: e => <span className="whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtDate(e.date)}</span> },
      ]} />
  )
}

'use client'

// Dividend tab: every recorded payout, gross, tax and net
import { Coins } from 'lucide-react'
import type { PortfolioEvent } from '../types'
import { fmtPKR, fmtDate } from '../format'
import EventTable from '../charts/EventTable'

export default function DividendTab({ dividends, nameOf, onDelete }: {
  dividends: PortfolioEvent[]; nameOf: (symbol: string) => string; onDelete: (e: PortfolioEvent) => Promise<void>
}) {
  return (
    <EventTable rows={dividends} nameOf={nameOf} title="Dividends" icon={<Coins size={18} strokeWidth={1.5} />} accent="#16a34a"
      onDelete={onDelete} deleteWhat="dividend" deleteHint="The record is removed and its cash is taken back"
      empty={{ title: 'No Dividends Yet', hint: <>Use <strong>Add transaction → Dividend</strong> when you receive a payout</> }}
      cols={[
        { label: 'Per share', cell: e => `Rs ${(e.perShare ?? 0).toFixed(2)}`, strong: true, right: true },
        { label: 'Shares',    cell: e => (e.shares ?? 0).toLocaleString(), right: true },
        { label: 'Gross',     cell: e => fmtPKR(e.gross ?? 0), right: true },
        { label: 'Tax',       cell: e => e.taxPct ? <span>{fmtPKR((e.gross ?? 0) - (e.net ?? 0))} <span style={{ color: 'var(--text-secondary)' }}>· {e.taxPct}%</span></span> : '—', right: true },
        { label: 'Net',       cell: e => <span className="inline-flex items-center gap-1.5 whitespace-nowrap" style={{ color: '#16a34a' }}>+{fmtPKR(e.net ?? 0)}</span>, right: true },
        { label: 'Paid on',   cell: e => <span className="whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtDate(e.date)}</span> },
      ]} />
  )
}

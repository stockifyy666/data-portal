'use client'

import Link from 'next/link'
import SymbolLogo from '@/components/ui/SymbolLogo'
import { serif, FIG, PANEL, EASE, FOCUS } from '@/lib/ui/editorial'
import type { PortfolioEvent } from '../types'
import DeleteButton from '../DeleteButton'

// ─── Buy / Split / Dividend record tables ────────────────────────────────────

export type EventCol = { label: string; cell: (e: PortfolioEvent) => React.ReactNode; strong?: boolean; right?: boolean }
export type EventStat = { label: string; value: string; color?: string; sub?: string }

export default function EventTable({ rows, cols, nameOf, title, icon, accent, stats = [], empty, onDelete, deleteWhat = 'record', deleteHint }: {
  rows:   PortfolioEvent[]
  cols:   EventCol[]
  nameOf: (symbol: string) => string
  title:  string
  icon:   React.ReactNode
  accent: string                       // colour of the header chip
  stats?: EventStat[]                  // the page's top cards show the totals, so usually none
  empty:  { title: string; hint: React.ReactNode }
  onDelete?:   (e: PortfolioEvent) => Promise<void>   // adds a trash button to each record
  deleteWhat?: string                                  // "split", "dividend"
  deleteHint?: string
}) {
  const del = (e: PortfolioEvent) => onDelete
    ? <DeleteButton symbol={e.symbol} what={deleteWhat} hint={deleteHint} onDelete={() => onDelete(e)} />
    : null
  const head = (
    <div className="flex items-center gap-3">
      <div>
        <h3 className={`${serif.className} text-[22px] leading-tight font-normal`} style={{ color: 'var(--text-primary)' }}>{title}</h3>
        <p className="text-[13px] mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
          {rows.length} record{rows.length !== 1 ? 's' : ''} · newest first
        </p>
      </div>
    </div>
  )

  if (rows.length === 0) return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      {head}
      <div className="flex flex-col items-center justify-center py-14 gap-2 mt-5 rounded-xl text-center px-6"
        style={{ background: 'var(--bg-hover)' }}>
        <span className="mb-2" style={{ color: 'var(--text-secondary)' }}>{icon}</span>
        <p className={`${serif.className} text-[20px] leading-tight`} style={{ color: 'var(--text-primary)' }}>{empty.title}</p>
        <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>{empty.hint}</p>
      </div>
    </div>
  )

  const symbolCell = (e: PortfolioEvent) => (
    <div className="flex items-center gap-2.5 min-w-0">
      <SymbolLogo symbol={e.symbol} size={32} />
      <div className="min-w-0">
        <p className="flex items-center gap-1.5">
          <Link href={`/stocks/${e.symbol}`} className={`text-[13px] font-medium text-[var(--text-primary)] hover:text-[#986300] dark:hover:text-[#FEA500] transition-colors duration-150 rounded ${FOCUS}`}>{e.symbol}</Link>
          {e.external && (
            <span className="text-[11px] px-1.5 rounded-md"
              style={{ color: 'var(--text-secondary)', border: '1px solid var(--bg-border)' }}
              title="Not in your holdings: recorded only">Not held</span>
          )}
          {e.opening && (
            <span className="text-[11px] px-1.5 rounded-md"
              style={{ color: 'var(--text-secondary)', border: '1px solid var(--bg-border)' }}>Opening</span>
          )}
        </p>
        <p className="text-[11px] truncate max-w-[200px]" style={{ color: 'color-mix(in srgb, var(--text-primary) 70%, transparent)' }}>{nameOf(e.symbol)}</p>
      </div>
    </div>
  )

  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      {/* Header + stat tiles */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        {head}
        {/* Summary figures: plain text split by thin dividers, the last one is the headline */}
        {stats.length > 0 && <div className="flex items-stretch w-full sm:w-auto">
          {stats.map((st, i) => {
            const last = i === stats.length - 1
            return (
              <div key={st.label} className={`flex-1 sm:flex-none min-w-0 ${i ? 'pl-4 sm:pl-6' : ''} ${last ? '' : 'pr-4 sm:pr-6'} sm:text-right`}
                style={{ borderRight: last ? undefined : '1px solid var(--bg-border)' }}>
                <p className="text-[10.5px] font-medium whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>{st.label}</p>
                <p className={`${FIG} ${last ? 'text-[24px]' : 'text-[18px]'} leading-tight mt-0.5 whitespace-nowrap`}
                  style={{ color: st.color ?? 'var(--text-primary)' }}>
                  {st.value}
                  {st.sub && <span className="ml-1.5 text-[10.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>{st.sub}</span>}
                </p>
              </div>
            )
          })}
        </div>}
      </div>

      {/* Phone: cards */}
      <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-2">
        {rows.map((e, ri) => (
          <div key={e.id} className="rounded-xl p-4" style={{ border: '1px solid var(--bg-border)' }}>
            <div className="mb-2.5 flex items-center gap-2.5"><span className="inline-block min-w-[14px] text-[12px] font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>{ri + 1}</span>{symbolCell(e)}{onDelete && <span className="ml-auto">{del(e)}</span>}</div>
            <div className="grid grid-cols-2 min-[400px]:grid-cols-3 gap-x-2 gap-y-2.5 text-[11.5px]">
              {cols.map(c => (
                <div key={c.label} className="min-w-0">
                  <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{c.label}</div>
                  <div className={`tabular-nums truncate ${c.strong ? 'font-medium' : ''}`} style={{ color: c.strong ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{c.cell(e)}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop: table */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr style={{ background: 'var(--bg-hover)' }}>
              <th className="py-2.5 pl-3 pr-0 w-8 text-left text-[12px] font-normal rounded-l-lg" style={{ color: 'var(--text-secondary)' }}>#</th>
              {['Symbol', ...cols.map(c => c.label)].map((col, i) => (
                <th key={col}
                  className={`py-2.5 px-3 text-[12px] font-normal whitespace-nowrap last:rounded-r-lg ${i > 0 && cols[i - 1].right ? 'text-right' : 'text-left'}`}
                  style={{ color: 'var(--text-secondary)' }}>{col}</th>
              ))}
              {onDelete && <th className="py-2.5 px-3 text-right text-[12px] font-normal whitespace-nowrap rounded-r-lg" style={{ color: 'var(--text-secondary)' }}>Action</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((e, ri) => (
              <tr key={e.id} className={`transition-colors duration-150 ${EASE} hover:bg-[var(--bg-hover)]`}
                style={{ borderTop: ri ? '1px solid var(--bg-border)' : undefined }}>
                <td className="py-3 pl-3 pr-0 w-8"><span className="inline-block min-w-[14px] text-[12px] font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>{ri + 1}</span></td>
                <td className="py-3 px-3">{symbolCell(e)}</td>
                {cols.map(c => (
                  <td key={c.label}
                    className={`py-3 px-3 tabular-nums whitespace-nowrap ${c.strong ? 'font-medium' : ''} ${c.right ? 'text-right' : ''}`}
                    style={{ color: c.strong ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{c.cell(e)}</td>
                ))}
                {onDelete && <td className="py-3 px-3 text-right">{del(e)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

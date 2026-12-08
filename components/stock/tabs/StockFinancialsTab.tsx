'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, FileText, Table2, BarChart3 } from 'lucide-react'
import { StatementTable } from '../StockStatementTable'
import { StatementChart } from '../StockStatementChart'
import { SHOW_STATEMENT_CHART } from '@/lib/features'
import { LoadingRows, SectionHeading } from '../stock-detail-helpers'
import { PANEL, RAISED, EASE, FOCUS } from '@/lib/ui/editorial'
import type { StatementData } from '../stock-detail-types'

interface Props {
  stmtData:    StatementData | null
  stmtLoad:    boolean
  stmtType:    'income' | 'balance' | 'cashflow'
  setStmtType: (t: 'income' | 'balance' | 'cashflow') => void
  stmtInt:     'annual' | 'quarterly'
  setStmtInt:  (i: 'annual' | 'quarterly') => void
  stmtPdfs:    { title: string; url: string; type: string }[]
}

/** One segmented control style for statement, period and view */
const SEG_WRAP = 'flex gap-1 p-1 rounded-xl bg-[var(--bg-hover)]'
const seg = (on: boolean) =>
  `inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors duration-150 ${EASE} ${FOCUS} ${
    on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}` : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`

const STMT_LABEL = { income: 'Income', balance: 'Balance sheet', cashflow: 'Cash flow' } as const
const STMT_TITLE = { income: 'Income Statement', balance: 'Balance Sheet Statement', cashflow: 'Cash Flow Statement' } as const

export function StockFinancialsTab({
  stmtData, stmtLoad, stmtType, setStmtType, stmtInt, setStmtInt, stmtPdfs,
}: Props) {
  const isAnnual    = (t: string) => /annual|year ended|full.?year|transmission/i.test(t)
  const isQuarterly = (t: string) => /q[1-4]|quarter|half.?year|period ended/i.test(t)
  const filteredPdfs = stmtPdfs.filter(p =>
    stmtInt === 'annual' ? isAnnual(p.title) || !isQuarterly(p.title) : isQuarterly(p.title)
  )
  const pdfList = filteredPdfs.length ? filteredPdfs : stmtPdfs

  // Table / Chart view, remembered per browser
  const [savedView, setView] = useState<'table' | 'chart'>('chart')
  const view = SHOW_STATEMENT_CHART ? savedView : 'table'   // chart hidden while the flag is off
  useEffect(() => { try { const v = localStorage.getItem('stmt-view'); if (v === 'chart' || v === 'table') setView(v) } catch {} }, [])
  const pickView = (v: 'table' | 'chart') => { setView(v); try { localStorage.setItem('stmt-view', v) } catch {} }

  return (
    <div className="space-y-6">
      <div className={`${PANEL} p-5 sm:p-6`}>
        {/* Title, basis and units */}
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <SectionHeading>{STMT_TITLE[stmtType]}</SectionHeading>
            <p className="text-[13px] -mt-2 flex flex-wrap items-center gap-x-2 gap-y-1" style={{ color: 'var(--text-secondary)' }}>
              {stmtData && typeof stmtData.consolidated === 'boolean' && (
                <>
                  <span style={{ color: 'var(--text-primary)' }}
                    title={stmtData.consolidated ? 'Group figures: the company together with its subsidiaries' : 'Standalone figures: the listed company only'}>
                    {stmtData.consolidated ? 'Consolidated' : 'Unconsolidated'}
                  </span>
                  <span aria-hidden style={{ color: 'var(--text-muted)' }}>·</span>
                </>
              )}
              <span>{stmtInt === 'annual' ? 'Annual' : 'Quarterly'}</span>
              <span aria-hidden style={{ color: 'var(--text-muted)' }}>·</span>
              <span>
                {view === 'chart'
                  ? 'Rs Mn or Bn, scale shown on each chart'
                  : <>Rs <span className="tabular-nums">&apos;000</span> unless stated</>}
              </span>
            </p>
          </div>
          {SHOW_STATEMENT_CHART && (
            <div role="group" aria-label="View" className={SEG_WRAP}>
              {([['table', 'Table', Table2], ['chart', 'Chart', BarChart3]] as const).map(([v, label, Icon]) => (
                <button key={v} onClick={() => pickView(v)} aria-pressed={view === v} className={seg(view === v)}>
                  <Icon size={16} strokeWidth={1.5} /> {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Statement and period */}
        <div className="flex flex-wrap items-center gap-2 mt-5">
          <div role="tablist" aria-label="Statement" className={`${SEG_WRAP} overflow-x-auto hide-scrollbar`}>
            {(['income', 'balance', 'cashflow'] as const).map(t => (
              <button key={t} role="tab" aria-selected={stmtType === t} onClick={() => setStmtType(t)} className={seg(stmtType === t)}>
                {STMT_LABEL[t]}
              </button>
            ))}
          </div>
          <div role="tablist" aria-label="Period" className={`${SEG_WRAP} sm:ml-auto`}>
            {(['annual', 'quarterly'] as const).map(i => (
              <button key={i} role="tab" aria-selected={stmtInt === i} onClick={() => setStmtInt(i)} className={seg(stmtInt === i)}>
                {i === 'annual' ? 'Annual' : 'Quarterly'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6">
          {stmtLoad
            ? <LoadingRows />
            : stmtData
              ? view === 'chart'
                ? <StatementChart key={stmtType + stmtInt} data={stmtData} stmtType={stmtType} maxCols={stmtInt === 'quarterly' ? 8 : 6} />
                : <StatementTable data={stmtData} maxCols={stmtInt === 'quarterly' ? 8 : 6} />
              : <p className="py-12 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>No statement data for this period</p>
          }
        </div>
      </div>

      {/* Filed reports */}
      {pdfList.length > 0 && (
        <div className={`${PANEL} p-5 sm:p-6`}>
          <SectionHeading>Filed Reports</SectionHeading>
          <ul className="-mt-1">
            {pdfList.map((pdf, idx) => (
              <li key={idx} className="border-b last:border-b-0 border-[var(--bg-border)]">
                <a href={pdf.url} target="_blank" rel="noopener noreferrer"
                  className={`group flex items-center gap-3 -mx-2 px-2 py-3 rounded-lg hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
                  <FileText size={16} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-secondary)' }} />
                  <span className="flex-1 min-w-0 text-[13px] truncate" style={{ color: 'var(--text-primary)' }}>{pdf.title}</span>
                  <span className="inline-flex items-center gap-1 text-[12px] shrink-0 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors">
                    PDF <ArrowUpRight size={14} strokeWidth={1.5} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

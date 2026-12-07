'use client'

import { useRef, useEffect } from 'react'
import { serif } from '@/lib/ui/editorial'

// =============================================================================
// FILE: components/stock/StockStatementTable.tsx
// PURPOSE: Renders financial statement data (income, balance sheet, cash flow).
//          Values from Capital Stake API are in thousands (000s) — EPS is raw PKR.
//          Negative values shown in (parentheses) following Capital Stake convention.
// =============================================================================

type StatementData = {
  periods:  Array<{ year: string; quarter?: string; period_end: string }>
  fields:   Array<{ label: string; values: (number | null)[]; is_heading?: boolean }>
}

function fmtStmt(label: string, val: number | null): string {
  // Missing and zero values both show as a dash, so empty cells look the same in every column
  if (val == null || val === 0) return '—'
  const isEps = /\beps\b/i.test(label)
  if (isEps) return val.toFixed(2)
  const abs = Math.abs(Math.round(val))
  if (abs === 0) return '—'                    // tiny values that round to 0
  const str = abs.toLocaleString('en-US')
  return val < 0 ? `(${str})` : str
}

// Column order for statements: picks the latest `maxCols` periods and returns their original
// indexes (into fields[].values) sorted oldest → newest, with TTM / MRQ always last.
// Sorts by period_end (then year + quarter) so it doesn't depend on the API's ordering.
export function periodOrder(periods: StatementData['periods'], maxCols: number): number[] {
  const qn = (q?: string) => Number(q?.match(/\d/)?.[0] ?? 0)
  const key = (p: StatementData['periods'][number]) => {
    if (/^(TTM|MRQ)$/i.test(p.year)) return Number.MAX_SAFE_INTEGER
    const t = Date.parse(p.period_end)
    return Number.isFinite(t) ? t : Date.UTC(Number(p.year) || 0, qn(p.quarter) * 3)
  }
  return periods.map((p, i) => ({ i, k: key(p) }))
    .sort((a, b) => b.k - a.k).slice(0, maxCols)   // newest maxCols
    .sort((a, b) => a.k - b.k).map(x => x.i)        // then oldest → newest
}

export function StatementTable({ data, maxCols = 6 }: { data: StatementData; maxCols?: number }) {
  // API sends newest first; show the latest `maxCols` periods oldest → newest (TTM / latest last),
  // the same order as the charts. `cols` keeps each period's original index into f.values.
  const cols = periodOrder(data.periods, maxCols).map(idx => ({ p: data.periods[idx], idx }))
  const periods = cols.map(c => c.p)
  // On narrow screens the table scrolls sideways: start scrolled to the newest (right-most) column
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = scrollRef.current; if (el) el.scrollLeft = el.scrollWidth }, [data])
  const last = cols.length - 1
  return (
    <div className="space-y-3">
      <div ref={scrollRef} className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="bg-[var(--bg-hover)] text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              <th className="sticky left-0 z-10 bg-[var(--bg-hover)] text-left py-2.5 px-3 min-w-[200px] font-normal rounded-l-lg">
                Item
              </th>
              {periods.map((p, k) => (
                <th key={p.period_end}
                    className={`text-right py-2.5 px-3 whitespace-nowrap tabular-nums last:rounded-r-lg ${k === last ? 'font-medium' : 'font-normal'}`}
                    style={k === last ? { color: 'var(--text-primary)' } : undefined}>
                  {p.quarter ? `${p.year} ${p.quarter}` : p.year}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.fields.map((f, i) => {
              if (f.is_heading) {
                return (
                  <tr key={i}>
                    <td colSpan={periods.length + 1}
                        className={`${serif.className} sticky left-0 pt-6 pb-2 px-3 text-[16px] font-normal`}
                        style={{ color: 'var(--text-primary)' }}>
                      {f.label}
                    </td>
                  </tr>
                )
              }
              const isBold = /^(sales|gross profit|profit (from|before|after)|total)/i.test(f.label.trim())
              return (
                <tr key={i} className="group border-b border-[var(--bg-border)]">
                  <td className={`sticky left-0 bg-[var(--bg-card)] group-hover:bg-[var(--bg-hover)] py-2.5 px-3 transition-colors ${isBold ? 'font-medium' : ''}`}
                      style={{ color: isBold ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                    {f.label}
                  </td>
                  {cols.map(({ idx: j }, k) => {
                    const val = f.values[j]
                    const display = fmtStmt(f.label, val)
                    const isNeg = (val ?? 0) < 0
                    const strong = isBold || k === last
                    return (
                      <td key={j} className={`text-right py-2.5 px-3 tabular-nums whitespace-nowrap group-hover:bg-[var(--bg-hover)] transition-colors ${isBold ? 'font-medium' : ''}`}
                          style={{ color: isNeg ? '#dc2626' : display === '—' ? 'var(--text-muted)' : strong ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                        {display}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
        Thousands of rupees except EPS. Negatives in brackets. Source: Capital Stake
      </p>
    </div>
  )
}

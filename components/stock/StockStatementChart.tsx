'use client'

// =============================================================================
// FILE: components/stock/StockStatementChart.tsx
// PURPOSE: Chart view of a financial statement (income / balance / cash flow).
//          One small chart per line with data (key lines first), 2 per row.
//          Same data as the table (Capital Stake values in thousands; EPS excluded).
// =============================================================================

import { useEffect, useMemo, useState } from 'react'
import { ComposedChart, Line, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, ResponsiveContainer, Cell } from 'recharts'
import { periodOrder } from './StockStatementTable'

type StatementData = {
  periods: Array<{ year: string; quarter?: string; period_end: string }>
  fields:  Array<{ label: string; values: (number | null)[]; is_heading?: boolean }>
}
type StmtType = 'income' | 'balance' | 'cashflow'

const BAR = '#22c55e', NEG = '#ef4444'   // bars: green; negative values: red
const COLORS = ['#FFBB55', '#3b82f6', '#15803d', '#a855f7', '#ef4444', '#06b6d4', '#eab308', '#ec4899', '#84cc16', '#6366f1', '#f97316', '#14b8a6']

// Key lines shown by default, matched by label (labels differ between companies / banks)
const DEFAULTS: Record<StmtType, RegExp[]> = {
  income: [
    /^(net )?(sales|revenue|turnover)|mark-?up.*earned|^total income/i,
    /gross profit|net mark-?up|net interest income/i,
    /profit from operations|operating profit/i,
    /profit after tax|net profit|profit for the (year|period)/i,
  ],
  balance: [
    /^total assets/i,
    /^total liabilities/i,
    /total equity|shareholders'? equity|net assets/i,
    /^cash and (bank|cash equivalents)|^cash /i,
  ],
  cashflow: [
    /operating activities/i,
    /investing activities/i,
    /financing activities/i,
    /net (increase|decrease|change).*cash/i,
  ],
}

const isEps = (label: string) => /\beps\b|per share/i.test(label)
const hasData = (f: StatementData['fields'][number]) => f.values.some(v => v != null && v !== 0)

/** Values are in thousands (000s): pick Bn or Mn for the whole chart. */
function unitFor(maxAbsThousands: number) {
  return maxAbsThousands >= 1_000_000 ? { div: 1_000_000, label: 'Rs Bn' } : { div: 1_000, label: 'Rs Mn' }
}
const fmtNum = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 2 })

/** true below 1280px (one chart per row or a squeezed card) — tighter axis text and short period labels on phones */
function useNarrow() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1279px)')
    const on = () => setNarrow(mq.matches)
    on(); mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return narrow
}

export function StatementChart({ data, stmtType, maxCols = 6 }: { data: StatementData; stmtType: StmtType; maxCols?: number }) {
  const narrow = useNarrow()
  // Oldest → newest, left to right (TTM / MRQ last)
  const order = useMemo(() => periodOrder(data.periods, maxCols), [data, maxCols])
  // Only lines that have something to draw in the periods actually shown. Values are in
  // thousands and drawn in Mn/Bn to 2 decimals, so anything under ~10 (thousand) rounds to 0.
  const lines = useMemo(() => data.fields.filter(f =>
    !f.is_heading && !isEps(f.label) && hasData(f) &&
    order.some(i => Math.abs(f.values[i] ?? 0) >= 10)), [data, order])

  // Default selection: one match per key-line pattern, else the first few lines with data
  const defaults = useMemo(() => {
    const picked: string[] = []
    for (const re of DEFAULTS[stmtType]) {
      const hit = lines.find(f => re.test(f.label.trim()) && !picked.includes(f.label))
      if (hit) picked.push(hit.label)
    }
    for (const f of lines) { if (picked.length >= 3) break; if (!picked.includes(f.label)) picked.push(f.label) }
    return picked.slice(0, 4)
  }, [lines, stmtType])

  // Show every line with data: key lines first, then the rest in statement order
  const selected = [...defaults, ...lines.map(f => f.label).filter(l => !defaults.includes(l))]

  const periods = data.periods
  const nameOf  = (p: StatementData['periods'][number]) =>
    p.quarter ? (narrow ? `${p.quarter} '${p.year.slice(-2)}` : `${p.year} ${p.quarter}`) : p.year

  const colorOf = (label: string) => COLORS[selected.indexOf(label) % COLORS.length] ?? COLORS[0]

  if (!lines.length) return <p className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>No chartable data.</p>

  return (
    <div className="space-y-3">
      <p className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
        Source: Capital Stake{periods.some(p => /^(TTM|MRQ)$/i.test(p.year)) ? ' · striped bar = TTM / latest quarter' : ''}
      </p>

      {/* One chart per line, 2 per row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5 sm:gap-3">
        {selected.map(l => {
          const vals = (lines.find(f => f.label === l)?.values ?? []).slice(0, maxCols)
          const u    = unitFor(Math.max(0, ...vals.map(v => Math.abs(v ?? 0))))
          const data = order.map(i => {
            const v = vals[i]
            return { period: nameOf(periods[i]), partial: /^(TTM|MRQ)$/i.test(periods[i].year), value: v == null || v === 0 ? null : +(v / u.div).toFixed(2) }
          })
          const c = BAR, sid = `stripe-${selected.indexOf(l)}`
          return (
            <div key={l} className="rounded-xl p-2.5 sm:p-3 min-w-0 [&_*:focus]:outline-none" style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="flex items-center gap-1.5 text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: colorOf(l) }} />
                  <span className="truncate" title={l}>{l}</span>
                </p>
                <span className="text-[11px] font-semibold shrink-0" style={{ color: 'var(--text-secondary)' }}>{u.label}</span>
              </div>
              {/* Never squeeze the bars: below ~60px per period the chart scrolls sideways */}
              <div className="overflow-x-auto overscroll-x-contain -mx-1 px-1 pb-1">
              <div className="h-[180px] sm:h-[210px]" style={{ minWidth: data.length * 60 + 40 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data} margin={{ top: 10, right: 6, left: 0, bottom: 0 }} barCategoryGap="30%">
                    <defs>
                      <pattern id={sid} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <rect width="5" height="5" fill={c} opacity="0.35" />
                        <line x1="0" y1="0" x2="0" y2="5" stroke={c} strokeWidth="3" />
                      </pattern>
                      <pattern id={`${sid}-neg`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <rect width="5" height="5" fill={NEG} opacity="0.35" />
                        <line x1="0" y1="0" x2="0" y2="5" stroke={NEG} strokeWidth="3" />
                      </pattern>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--bg-border)" strokeDasharray="3 4" />
                    <XAxis dataKey="period" tick={{ fontSize: narrow ? 10 : 11, fontWeight: 600, fill: 'var(--text-primary)' }} axisLine={{ stroke: 'var(--bg-border)' }} tickLine={false} interval={0} />
                    <YAxis tick={{ fontSize: narrow ? 10 : 11, fontWeight: 600, fill: 'var(--text-primary)' }} axisLine={false} tickLine={false} width={narrow ? 36 : 44} tickFormatter={(v: number) => fmtNum(v)} />
                    <ReferenceLine y={0} stroke="var(--text-muted)" strokeOpacity={0.5} />
                    <Tooltip
                      cursor={{ fill: 'var(--bg-hover)', opacity: 0.5 }}
                      contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)', borderRadius: 10, fontSize: 12 }}
                      labelStyle={{ color: 'var(--text-primary)', fontWeight: 700, marginBottom: 4 }}
                      formatter={(v: unknown) => [v == null ? '—' : `${fmtNum(Number(v))} ${u.label}`, l]}
                    />
                    <Bar dataKey="value" name={l} maxBarSize={40} radius={[6, 6, 0, 0]} fill={c} isAnimationActive={false}>
                      {data.map((r, i) => (
                        <Cell key={i} fill={(r.value ?? 0) < 0 ? (r.partial ? `url(#${sid}-neg)` : NEG) : (r.partial ? `url(#${sid})` : c)} />
                      ))}
                    </Bar>
                    <Line dataKey="value" type="monotone" stroke="#FEA500" strokeWidth={2} connectNulls
                      dot={{ r: 3.5, fill: '#FEA500', stroke: '#FEA500' }} activeDot={{ r: 5 }} isAnimationActive={false}
                      legendType="none" tooltipType="none" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

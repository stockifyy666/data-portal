'use client'

// =============================================================================
// FILE: components/stock/StockStatementChart.tsx
// PURPOSE: Chart view of a financial statement (income / balance / cash flow).
//          Thin grouped bars per period for a few key lines; chips add/remove lines.
//          Same data as the table (Capital Stake values in thousands; EPS excluded).
// =============================================================================

import { useMemo, useRef, useState } from 'react'
import { ComposedChart, Line, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, ResponsiveContainer, Cell } from 'recharts'
import { Plus, X } from 'lucide-react'

type StatementData = {
  periods: Array<{ year: string; quarter?: string; period_end: string }>
  fields:  Array<{ label: string; values: (number | null)[]; is_heading?: boolean }>
}
type StmtType = 'income' | 'balance' | 'cashflow'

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

export function StatementChart({ data, stmtType, maxCols = 6 }: { data: StatementData; stmtType: StmtType; maxCols?: number }) {
  const lines = useMemo(() => data.fields.filter(f => !f.is_heading && !isEps(f.label) && hasData(f)), [data])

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

  const [chosen, setChosen] = useState<string[] | null>(null)
  const selected = (chosen ?? defaults).filter(l => lines.some(f => f.label === l))
  const [adding, setAdding] = useState(false)
  // Open the "Add line" menu under its button; flip to right-align if it would overflow the card
  const chipsRef = useRef<HTMLDivElement>(null)
  const addRef   = useRef<HTMLDivElement>(null)
  const [alignRight, setAlignRight] = useState(false)
  const openAdd = () => {
    const box = chipsRef.current?.getBoundingClientRect(), btn = addRef.current?.getBoundingClientRect()
    if (box && btn) setAlignRight(btn.left + Math.min(288, box.width) > box.right)
    setAdding(a => !a)
  }

  // Oldest → newest, left to right (TTM / MRQ last)
  const periods = data.periods.slice(0, maxCols)
  const order   = periods.map((_, i) => i).reverse()
  const nameOf  = (p: StatementData['periods'][number]) => (p.quarter ? `${p.year} ${p.quarter}` : p.year)

  const toggle = (label: string) => {
    const cur = chosen ?? defaults
    setChosen(cur.includes(label) ? cur.filter(l => l !== label) : [...cur, label])
  }
  const colorOf = (label: string) => COLORS[(chosen ?? defaults).indexOf(label) % COLORS.length] ?? COLORS[0]

  if (!lines.length) return <p className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>No chartable data.</p>

  return (
    <div className="space-y-3">
      <p className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
        Source: Capital Stake{periods.some(p => /^(TTM|MRQ)$/i.test(p.year)) ? ' · striped bar = TTM / latest quarter' : ''}
      </p>

      {/* Line chips */}
      <div ref={chipsRef} className="flex flex-wrap items-center gap-1.5">
        {selected.map(l => (
          <button key={l} type="button" onClick={() => toggle(l)}
            className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full text-[11px] font-semibold max-w-full"
            style={{ background: `color-mix(in srgb, ${colorOf(l)} 14%, transparent)`, color: 'var(--text-primary)', border: `1px solid color-mix(in srgb, ${colorOf(l)} 45%, transparent)` }}>
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: colorOf(l) }} />
            <span className="truncate max-w-[60vw] sm:max-w-none">{l}</span>
            <X size={11} style={{ color: 'var(--text-muted)' }} />
          </button>
        ))}
        {lines.some(f => !selected.includes(f.label)) && (
        <div ref={addRef} className="relative">
          <button type="button" onClick={openAdd}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold"
            style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)', border: '1px dashed var(--bg-border)' }}>
            <Plus size={11} /> Add line
          </button>
          {adding && <div className="fixed inset-0 z-10" onClick={() => setAdding(false)} aria-hidden />}
          {adding && (
            <div className={`absolute z-20 top-full mt-1 ${alignRight ? "right-0" : "left-0"} w-72 max-w-[calc(100vw-32px)] max-h-72 overflow-y-auto rounded-xl p-1 shadow-xl`}
              style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }}>
              {lines.filter(f => !selected.includes(f.label)).map(f => (
                <button key={f.label} type="button" onClick={() => { toggle(f.label); setAdding(false) }}
                  className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-[var(--bg-hover)]"
                  style={{ color: 'var(--text-primary)' }}>
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>
        )}
      </div>

      {/* One chart per line, 2 per row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
        {selected.map(l => {
          const vals = (lines.find(f => f.label === l)?.values ?? []).slice(0, maxCols)
          const u    = unitFor(Math.max(0, ...vals.map(v => Math.abs(v ?? 0))))
          const data = order.map(i => {
            const v = vals[i]
            return { period: nameOf(periods[i]), partial: /^(TTM|MRQ)$/i.test(periods[i].year), value: v == null || v === 0 ? null : +(v / u.div).toFixed(2) }
          })
          const c = colorOf(l), sid = `stripe-${(chosen ?? defaults).indexOf(l)}`
          return (
            <div key={l} className="rounded-xl p-2.5 sm:p-3 min-w-0" style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="flex items-center gap-1.5 text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: colorOf(l) }} />
                  <span className="truncate" title={l}>{l}</span>
                </p>
                <span className="text-[10px] font-medium shrink-0" style={{ color: 'var(--text-muted)' }}>{u.label}</span>
              </div>
              <div className="h-[180px] sm:h-[210px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data} margin={{ top: 10, right: 6, left: 0, bottom: 0 }} barCategoryGap="30%">
                    <defs>
                      <pattern id={sid} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <rect width="5" height="5" fill={c} opacity="0.35" />
                        <line x1="0" y1="0" x2="0" y2="5" stroke={c} strokeWidth="3" />
                      </pattern>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--bg-border)" strokeDasharray="3 4" />
                    <XAxis dataKey="period" tick={{ fontSize: 10, fill: 'var(--text-secondary)' }} axisLine={{ stroke: 'var(--bg-border)' }} tickLine={false} interval="preserveStartEnd" minTickGap={4} />
                    <YAxis tick={{ fontSize: 10, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} width={44} tickFormatter={(v: number) => fmtNum(v)} />
                    <ReferenceLine y={0} stroke="var(--text-muted)" strokeOpacity={0.5} />
                    <Tooltip
                      cursor={{ fill: 'var(--bg-hover)', opacity: 0.5 }}
                      contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)', borderRadius: 10, fontSize: 12 }}
                      labelStyle={{ color: 'var(--text-primary)', fontWeight: 700, marginBottom: 4 }}
                      formatter={(v: unknown) => [v == null ? '—' : `${fmtNum(Number(v))} ${u.label}`, l]}
                    />
                    <Bar dataKey="value" name={l} maxBarSize={40} radius={[6, 6, 0, 0]} fill={c} isAnimationActive={false}>
                      {data.map((r, i) => (
                        <Cell key={i} fill={r.partial ? `url(#${sid})` : c} fillOpacity={(r.value ?? 0) < 0 ? 0.55 : 1} />
                      ))}
                    </Bar>
                    <Line dataKey="value" type="monotone" stroke="#15803d" strokeWidth={2} connectNulls
                      dot={{ r: 3.5, fill: '#15803d', stroke: '#15803d' }} activeDot={{ r: 5 }} isAnimationActive={false}
                      legendType="none" tooltipType="none" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

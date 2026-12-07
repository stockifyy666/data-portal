'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, X } from 'lucide-react'
import { serif, FIG, FOCUS, EASE } from '@/lib/ui/editorial'

type StatementData = {
  periods:  Array<{ year: string; quarter?: string; period_end: string }>
  fields:   Array<{ label: string; values: (number | null)[]; is_heading?: boolean }>
}

type Row = { label: string; values: (number | null)[]; color: string }

type Section = { title: string; subtitle: string; keys: string[]; accent: string }

// One calm hue per holder category: they only need to tell the categories apart
const SECTIONS: Section[] = [
  { title: 'Government and state',    subtitle: 'Federal and public sector entities',         accent: '#5b7fa6', keys: ['president', 'government', 'public sector', 'federal', 'state'] },
  { title: 'Corporate and promoters', subtitle: 'Associated companies and strategic holders', accent: '#FEA500', keys: ['associated', 'undertaking', 'related part', 'promoter', 'director', 'sponsor'] },
  { title: 'Institutional',           subtitle: 'Banks, NBFIs, funds and insurance',          accent: '#4c9a8f', keys: ['bank', 'financial institution', 'modaraba', 'mutual fund', 'insurance', 'nbfi', 'leasing', 'investment compan', 'investment corporation'] },
  { title: 'Foreign',                 subtitle: 'Foreign individuals and companies',          accent: '#9a7fb0', keys: ['foreign'] },
  { title: 'Retail and local',        subtitle: 'Individuals and local investors',            accent: '#8fb3d1', keys: ['individual', 'local', 'general public'] },
  { title: 'Management',              subtitle: 'Directors, executives and employees',        accent: '#b58b6b', keys: ['executive', 'employee', 'staff', 'nit ', 'nit,'] },
  { title: 'Others',                  subtitle: 'Remaining shareholders',                     accent: '#a3a3a3', keys: ['other', 'joint stock'] },
]

const pct  = (v: number | null | undefined, d = 2) => (v == null ? '—' : `${(v * 100).toFixed(d)}%`)
const sectionOf = (label: string) => {
  const l = label.toLowerCase()
  return SECTIONS.find(s => s.keys.some(k => l.includes(k))) ?? SECTIONS[SECTIONS.length - 1]
}

/* ── Change in percentage points vs previous period: plain coloured text ── */
function Change({ now, prev }: { now: number | null; prev: number | null }) {
  if (now == null || prev == null) return <span className="text-[13px]" style={{ color: 'var(--text-muted)' }}>—</span>
  const pp = (now - prev) * 100
  const flat = Math.abs(pp) < 0.005
  const up = pp > 0
  return (
    <span className="text-[13px] tabular-nums whitespace-nowrap"
      style={{ color: flat ? 'var(--text-secondary)' : up ? '#16a34a' : '#dc2626' }}>
      {flat ? '0.00' : `${up ? '+' : '−'}${Math.abs(pp).toFixed(2)}`} pp
    </span>
  )
}

/* ── History mini-chart: one bar per year, oldest → newest, value on top ── */
function HistoryBars({ values, periods, color }: { values: (number | null)[]; periods: StatementData['periods']; color: string }) {
  const pts = periods.map((p, i) => ({ year: p.year, v: values[i] ?? null })).reverse()   // oldest first
  const max = Math.max(0.0001, ...pts.map(p => p.v ?? 0))
  return (
    <div className="flex items-end gap-2 h-[76px]">
      {pts.map((p, i) => {
        const latest = i === pts.length - 1
        const h = p.v == null ? 0 : Math.max(3, (p.v / max) * 40)
        return (
          <div key={p.year + i} className="flex flex-col items-center justify-end h-full w-12">
            <span className={`text-[11px] tabular-nums mb-1 whitespace-nowrap ${latest ? 'font-medium' : ''}`}
              style={{ color: latest ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
              {p.v == null ? '—' : `${(p.v * 100).toFixed(1)}%`}
            </span>
            <div className="w-6 rounded-t" style={{ height: h, background: color, opacity: latest ? 1 : 0.4 }} />
            <span className={`text-[11px] mt-1 tabular-nums ${latest ? 'font-medium' : ''}`}
              style={{ color: latest ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{p.year}</span>
          </div>
        )
      })}
    </div>
  )
}

/* ── Popup: full holder breakdown for one category ── */
function SectionModal({ section, rows, periods, onClose }: {
  section: Section; rows: Row[]; periods: StatementData['periods']; onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  const total = rows.reduce((s, r) => s + (r.values[0] ?? 0), 0)
  const prevTotal = rows.reduce((s, r) => s + (r.values[1] ?? 0), 0)

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={section.title}
        className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl overflow-hidden shadow-[0_24px_64px_-16px_rgba(0,0,0,0.35)]"
        style={{ border: '1px solid var(--bg-border)', background: 'var(--bg-card)' }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-5 border-b border-[var(--bg-border)]">
          <div className="min-w-0">
            <h2 className={`${serif.className} text-[24px] leading-tight font-normal flex items-center gap-2.5`} style={{ color: 'var(--text-primary)' }}>
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: section.accent }} />
              {section.title}
            </h2>
            <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
              {section.subtitle} · {rows.length} {rows.length === 1 ? 'group' : 'groups'}
            </p>
          </div>
          <div className="flex items-start gap-4 shrink-0">
            <div className="text-right">
              <p className={`${FIG} text-[24px] leading-tight`} style={{ color: 'var(--text-primary)' }}>{pct(total)}</p>
              <Change now={total} prev={periods.length > 1 ? prevTotal : null} />
            </div>
            <button type="button" onClick={onClose} aria-label="Close"
              className={`w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors ${FOCUS}`}>
              <X size={18} strokeWidth={1.5} />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto">
          <HolderRows rows={rows} periods={periods} />
        </div>
      </div>
    </div>,
    document.body,
  )
}

/* ── Holder rows ── */
function HolderRows({ rows, periods }: { rows: Row[]; periods: StatementData['periods'] }) {
  return (
    <>
      {rows.map((r, i) => {
        const now = r.values[0] ?? null
        return (
          <div key={r.label}
            className="grid items-center gap-x-6 gap-y-3 px-5 sm:px-6 py-4 md:grid-cols-[minmax(0,1fr)_auto_auto]"
            style={{ borderTop: i ? '1px solid var(--bg-border)' : 'none' }}>
            {/* Name + share bar */}
            <div className="min-w-0">
              <p className="text-[13px] font-medium leading-snug" style={{ color: 'var(--text-primary)' }}>{r.label}</p>
              <div className="mt-2 max-w-md h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-hover)' }}>
                <div className={`h-full rounded-full transition-[width] duration-500 ${EASE}`} style={{
                  width: `${Math.max(1.5, Math.min(100, (now ?? 0) * 100))}%`, background: r.color }} />
              </div>
            </div>

            {/* Current holding + change */}
            <div className="flex md:flex-col items-baseline md:items-end gap-2 md:gap-1 md:w-28">
              <span className={`${FIG} text-[24px] leading-none`} style={{ color: 'var(--text-primary)' }}>{pct(now)}</span>
              <Change now={now} prev={r.values[1] ?? null} />
              {periods[1] && <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>vs {periods[1].year}</span>}
            </div>

            {/* History */}
            <div className="overflow-x-auto">
              <HistoryBars values={r.values} periods={periods} color={r.color} />
            </div>
          </div>
        )
      })}
    </>
  )
}

export function ShareholdersView({ data }: { data: StatementData }) {
  const periods = data.periods.slice(0, 5)
  const [openSection, setOpenSection] = useState<string | null>(null)

  // Rows sorted by latest holding; each takes its category's colour
  const rows: Row[] = useMemo(() =>
    data.fields
      .filter(f => !f.is_heading && f.label.trim() && f.values.length > 0)
      .map(f => ({ label: f.label.trim().replace(/\.$/, ''), values: f.values }))
      .sort((a, b) => (b.values[0] ?? 0) - (a.values[0] ?? 0))
      .map(r => ({ ...r, color: sectionOf(r.label).accent })),
  [data])

  if (!rows.length) {
    return <p className="text-[13px] text-center py-12" style={{ color: 'var(--text-secondary)' }}>No shareholding reported yet</p>
  }

  const grouped = new Map<string, Row[]>(SECTIONS.map(s => [s.title, []]))
  for (const r of rows) grouped.get(sectionOf(r.label).title)!.push(r)
  const stake = (title: string) => (grouped.get(title) ?? []).reduce((s, r) => s + (r.values[0] ?? 0), 0)
  const prevStake = (title: string) => (grouped.get(title) ?? []).reduce((s, r) => s + (r.values[1] ?? 0), 0)

  const total   = rows.reduce((s, r) => s + (r.values[0] ?? 0), 0)
  const largest = rows[0]
  const lead    = largest.values[0] ?? 0
  const present = SECTIONS.filter(s => (grouped.get(s.title) ?? []).length > 0)
  const barTotal = present.reduce((s, x) => s + stake(x.title), 0) || 1

  const stats = [
    { label: 'Largest holder',     value: pct(lead),  sub: largest.label },
    { label: 'Promoters',          value: pct(stake('Corporate and promoters')), sub: 'Associated companies and sponsors' },
    { label: 'Institutional',      value: pct(stake('Institutional') + stake('Government and state')), sub: 'Banks, funds, DFIs and state' },
    { label: 'Retail and foreign', value: pct(stake('Retail and local') + stake('Foreign')), sub: 'Individuals and foreign investors' },
  ]

  return (
    <div className="space-y-6">
      <p className="text-[13px] -mt-2" style={{ color: 'var(--text-secondary)' }}>
        <span className="tabular-nums">{periods[0]?.year}</span>
        {periods[1] && <> compared with <span className="tabular-nums">{periods[1].year}</span></>}
        <span aria-hidden style={{ color: 'var(--text-muted)' }}> · </span>
        {rows.length} holder groups, <span className="tabular-nums">{pct(total)}</span> of shares
      </p>

      {/* Who owns the company: one stacked bar */}
      <div>
        <div className="flex h-3 rounded-full overflow-hidden gap-[2px]" role="img"
          aria-label={present.map(s => `${s.title} ${pct(stake(s.title))}`).join(', ')}>
          {present.map(s => (
            <div key={s.title} title={`${s.title}: ${pct(stake(s.title))}`}
              style={{ width: `${(stake(s.title) / barTotal) * 100}%`, background: s.accent, minWidth: 2 }} />
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
          {present.map(s => (
            <li key={s.title} className="flex items-center gap-1.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: s.accent }} />
              {s.title}
              <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>{pct(stake(s.title), 1)}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Key stakes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
        {stats.map(s => (
          <div key={s.label} className="bg-[var(--bg-card)] p-4 min-w-0">
            <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{s.label}</p>
            <p className={`${FIG} text-[28px] leading-tight mt-1`} style={{ color: 'var(--text-primary)' }}>{s.value}</p>
            <p className="text-[12px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }} title={s.sub}>{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Categories: select one to see its holders */}
      <div className="rounded-xl border border-[var(--bg-border)] overflow-hidden">
        {present.map((s, i) => {
          const n = (grouped.get(s.title) ?? []).length
          return (
            <button key={s.title} type="button" onClick={() => setOpenSection(s.title)}
              className={`group w-full text-left flex items-center justify-between gap-4 px-4 sm:px-5 py-4 hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS} ${i ? 'border-t border-[var(--bg-border)]' : ''}`}>
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.accent }} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>{s.title}</span>
                  <span className="block text-[12px] truncate" style={{ color: 'var(--text-secondary)' }}>
                    {s.subtitle} · {n} {n === 1 ? 'group' : 'groups'}
                  </span>
                </span>
              </span>
              <span className="flex items-center gap-4 shrink-0">
                <span className="hidden sm:inline"><Change now={stake(s.title)} prev={periods.length > 1 ? prevStake(s.title) : null} /></span>
                <span className={`${FIG} text-[20px] w-[84px] text-right`} style={{ color: 'var(--text-primary)' }}>{pct(stake(s.title))}</span>
                <ChevronRight size={16} strokeWidth={1.5} className="text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors" />
              </span>
            </button>
          )
        })}
      </div>
      {openSection && (() => {
        const s = SECTIONS.find(x => x.title === openSection)!
        return <SectionModal section={s} rows={grouped.get(s.title) ?? []} periods={periods} onClose={() => setOpenSection(null)} />
      })()}

      <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
        pp is the percentage-point change in holding against the previous period
      </p>
    </div>
  )
}

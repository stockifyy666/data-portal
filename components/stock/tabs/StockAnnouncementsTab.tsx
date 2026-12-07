'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download, Eye, X, Image as ImageIcon } from 'lucide-react'
import { createPortal } from 'react-dom'
import type { Announcement } from '../stock-detail-types'
import { SectionHeading, LoadingRows } from '../stock-detail-helpers'
import { annualDpsFromPayouts } from '@/lib/fundamentals/derived'
import { FIG, PANEL, RAISED, EASE, FOCUS } from '@/lib/ui/editorial'

/** Quiet bordered button used for View / Download */
const QUIET = `inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--bg-border)] text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`
const QUIET_ICON = `inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[var(--bg-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`

// PSX form types: FR… = financial results, BM… = board meetings (falls back to the title).
// Interest disclosures (INTDISC001) and DQAV1008 filings are grouped with results too.
const RESULTS_FORMS = new Set(['INTDISC001', 'DQAV1008'])
// Extra form types grouped with board meetings
const BOARD_FORMS = new Set(['CBSA3272'])
type AnnTab = 'results' | 'board' | 'payout' | 'others'
const TABS: { key: AnnTab; label: string }[] = [
  { key: 'results', label: 'Financial results' },
  { key: 'board',   label: 'Board meetings'    },
  { key: 'payout',  label: 'Payouts'           },
  { key: 'others',  label: 'Others'            },
]
function tabOf(a: Announcement): AnnTab {
  const ft = (a.form_type ?? '').toUpperCase()
  if (ft.startsWith('FR') || RESULTS_FORMS.has(ft)) return 'results'
  if (ft.startsWith('BM') || BOARD_FORMS.has(ft)) return 'board'
  const t = (a.title ?? '').toLowerCase()
  if (/financial result/.test(t)) return 'results'
  if (/board meeting|bod meeting/.test(t)) return 'board'
  return 'others'
}

export function StockAnnouncementsTab({ symbol, anns, annLoad, price }: { symbol: string; anns: Announcement[]; annLoad: boolean; price?: number }) {
  const [tab, setTab] = useState<AnnTab>('results')

  // Payouts: read from our database (nightly 2 AM PKT sync) — no Capital Stake call
  const [payouts, setPayouts] = useState<PayoutItem[]>([])
  const [payLoad, setPayLoad] = useState(true)
  useEffect(() => {
    let alive = true
    setPayLoad(true)
    fetch(`/api/stock/${encodeURIComponent(symbol)}/payouts`)
      .then(r => r.json())
      .then(j => { if (alive) setPayouts(Array.isArray(j.data) ? j.data : []) })
      .catch(() => { if (alive) setPayouts([]) })
      .finally(() => { if (alive) setPayLoad(false) })
    return () => { alive = false }
  }, [symbol])

  const [preview, setPreview] = useState<{ src: string; title: string } | null>(null)
  useEffect(() => {
    if (!preview) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPreview(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [preview])
  const counts = useMemo(() => {
    const c: Record<AnnTab, number> = { results: 0, board: 0, payout: payouts.length, others: 0 }
    for (const a of anns) c[tabOf(a)]++
    return c
  }, [anns, payouts])
  const shown = useMemo(() => anns.filter(a => tabOf(a) === tab), [anns, tab])

  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      {preview && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={() => setPreview(null)} role="dialog" aria-label={preview.title}>
          <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col rounded-2xl overflow-hidden shadow-[0_24px_64px_-16px_rgba(0,0,0,0.35)]"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--bg-border)' }}>
              <p className="text-[14px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>{preview.title}</p>
              <div className="flex items-center gap-2 shrink-0">
                <a href={`${preview.src}&download=1`} className={QUIET}>
                  <Download size={14} strokeWidth={1.5} /> Download
                </a>
                <button onClick={() => setPreview(null)} aria-label="Close"
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors ${FOCUS}`}>
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>
            </div>
            <div className="overflow-auto p-3 flex items-start justify-center" style={{ background: '#fff' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview.src} alt={preview.title} className="max-w-full h-auto" />
            </div>
          </div>
        </div>,
        document.body
      )}
      <SectionHeading>Corporate announcements</SectionHeading>

      {/* Tabs */}
      <div className="flex gap-1 p-1 mb-5 rounded-xl bg-[var(--bg-hover)] w-fit max-w-full overflow-x-auto hide-scrollbar" role="tablist">
        {TABS.map(t => {
          const on = tab === t.key
          return (
            <button key={t.key} role="tab" aria-selected={on} onClick={() => setTab(t.key)}
              className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors duration-150 ${EASE} ${FOCUS} ${
                on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}` : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
              {t.label}
              <span className="text-[12px] font-normal tabular-nums" style={{ color: 'var(--text-muted)' }}>{counts[t.key]}</span>
            </button>
          )
        })}
      </div>

      {tab === 'payout' ? (
        payLoad ? <LoadingRows n={6} /> : payouts.length ? (
          <PayoutView payouts={payouts} price={price} onPreview={setPreview} />
        ) : (
          <p className="py-12 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>No payouts on record</p>
        )
      ) : annLoad ? <LoadingRows n={6} /> : shown.length ? (
        <div>
          {shown.map((ann, i) => (
            <div key={i}
                 className="flex flex-wrap sm:flex-nowrap items-start sm:items-center gap-x-4 gap-y-1.5 py-3.5 -mx-2 px-2 rounded-lg border-b border-[var(--bg-border)] hover:bg-[var(--bg-hover)] transition-colors duration-150">

              {/* Date */}
              <div className="shrink-0 w-full sm:w-[96px]">
                <p className="text-[12px] whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {new Date(ann.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                </p>
              </div>

              {/* Title (internal PSX form codes like MISV001 / NAPV1019 are not shown to users) */}
              <div className="flex-1 min-w-0 basis-full sm:basis-auto">
                <p className="text-[14px] leading-snug" style={{ color: 'var(--text-primary)' }}>
                  {ann.title}
                </p>
                <div className="flex items-center gap-x-3 gap-y-0.5 mt-1 flex-wrap empty:hidden text-[12px] tabular-nums">
                  {ann.dividend != null && (
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Dividend <span style={{ color: 'var(--text-primary)' }}>Rs {ann.dividend}</span>
                    </span>
                  )}
                  {ann.bonus != null && (
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Bonus <span style={{ color: 'var(--text-primary)' }}>{ann.bonus}%</span>
                    </span>
                  )}
                  {ann.exDate && (
                    <span style={{ color: 'var(--text-muted)' }}>
                      Ex-date {ann.exDate}
                    </span>
                  )}
                </div>
              </div>

              {/* PDF: view in a new tab, or download */}
              {ann.files?.length ? (
                <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-1.5 shrink-0 pt-1 sm:pt-0">
                  {ann.files.map((file, fi) => (
                    <div key={file} className="flex items-center gap-1.5">
                      {ann.files.length > 1 && (
                        <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>PDF {fi + 1}</span>
                      )}
                      <a href={`/api/proxy/pdf?file=${encodeURIComponent(file)}`} target="_blank" rel="noopener noreferrer"
                        title={`View ${file}`}
                        className={QUIET}>
                        <Eye size={14} strokeWidth={1.5} /> View
                      </a>
                      <a href={`/api/proxy/pdf?file=${encodeURIComponent(file)}&download=1`}
                        title={`Download ${file}`} aria-label={`Download ${file}`}
                        className={QUIET_ICON}>
                        <Download size={14} strokeWidth={1.5} />
                      </a>
                    </div>
                  ))}
                </div>
              ) : ann.images?.length ? (
                /* No PDF — show the announcement image(s) instead */
                <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-1.5 shrink-0 pt-1 sm:pt-0">
                  {ann.images.slice(0, 3).map((img, ii) => {
                    const src = `/api/proxy/pdf?file=${encodeURIComponent(img)}`
                    return (
                      <div key={img} className="flex items-center gap-1.5">
                        {ann.images!.length > 1 && (
                          <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>Image {ii + 1}</span>
                        )}
                        <button type="button" onClick={() => setPreview({ src, title: ann.title })} title="View image"
                          className={QUIET}>
                          <ImageIcon size={14} strokeWidth={1.5} /> View
                        </button>
                        <a href={`${src}&download=1`} title="Download image" aria-label="Download image"
                          className={QUIET_ICON}>
                          <Download size={14} strokeWidth={1.5} />
                        </a>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <span className="text-[12px] shrink-0" style={{ color: 'var(--text-muted)' }}>No file</span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="py-12 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>
          {anns.length ? `No ${TABS.find(t => t.key === tab)!.label.toLowerCase()} announcements` : 'No announcements on record'}
        </p>
      )}
    </div>
  )
}

/* ── Payout tab ──────────────────────────────────────────────────────────── */

type PayoutItem = {
  id: string; title: string; quarter: string; period_ended: string; date: string
  docs: string[]; images: string[]
  payouts: {
    book_closure_from?: string; book_closure_to?: string; entitlement_date?: string; ex_date?: string
    dividend?: number; bonus?: number; right_price?: number; right_issue?: number
    split_num?: number; split_den?: number; rsplit_num?: number; rsplit_den?: number
    sdiv_num?: number; sdiv_den?: number
  }
}

const fmtD = (s?: string) => {
  if (!s) return '—'
  const d = new Date(s)
  return isNaN(d.getTime()) ? s : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
const num = (v: unknown) => Number(v) || 0


type Chip = { label: string; value: string; color: string }

function chipsOf(po: PayoutItem['payouts']): Chip[] {
  const c: Chip[] = []
  // PSX face value is Rs 10, so a Rs 8 dividend = 80%
  if (num(po.dividend) > 0)    c.push({ label: 'Cash dividend',  value: `Rs ${num(po.dividend).toFixed(2)}`, color: '#10b981' })
  if (num(po.bonus) > 0)       c.push({ label: 'Bonus shares',   value: `${num(po.bonus)}%`,                 color: '#3b82f6' })
  if (num(po.right_issue) > 0) c.push({ label: 'Right issue',    value: `${num(po.right_issue)}%${num(po.right_price) ? ` @ Rs ${num(po.right_price)}` : ''}`, color: '#8b5cf6' })
  if (num(po.split_num) > 0)   c.push({ label: 'Stock split',    value: `${po.split_num}:${po.split_den}`,   color: '#f59e0b' })
  if (num(po.rsplit_num) > 0)  c.push({ label: 'Reverse split',  value: `${po.rsplit_num}:${po.rsplit_den}`, color: '#f59e0b' })
  if (num(po.sdiv_num) > 0)    c.push({ label: 'Stock dividend', value: `${po.sdiv_num}:${po.sdiv_den}`,     color: '#06b6d4' })
  return c
}

const periodOf = (p: PayoutItem) => p.quarter === 'YEAR' ? 'Annual' : (p.quarter || 'Interim')

function PayoutView({ payouts, price, onPreview }: { payouts: PayoutItem[]; price?: number; onPreview: (v: { src: string; title: string }) => void }) {
  // Summary: last 12 months of cash dividends (by announcement date)
  const yearAgo = Date.now() - 365 * 86_400e3
  const last12  = payouts.filter(p => Date.parse(p.date) >= yearAgo)
  const div12   = last12.reduce((s, p) => s + num(p.payouts?.dividend), 0)
  // Yield uses the full last financial year (interim + final), or the last 12 months if higher
  const ann     = annualDpsFromPayouts(payouts)
  const fyLabel = `FY${ann.fy.slice(5) === '12-31' ? ann.fy.slice(0, 4) : `${+ann.fy.slice(0, 4) - 1}-${ann.fy.slice(2, 4)}`}`
  const latest  = payouts[0]
  const upcoming = payouts
    .map(p => p.payouts?.ex_date)
    .filter((d): d is string => !!d && Date.parse(d) >= Date.now() - 86_400e3)
    .sort()[0]

  const years  = groupByYear(payouts)
  const maxDiv = Math.max(0, ...payouts.map(p => num(p.payouts?.dividend)))

  const stats = [
    { label: 'Dividend, last 12 months', value: `Rs ${div12.toFixed(2)}`, sub: `${last12.length} payout${last12.length === 1 ? '' : 's'} · ${+(div12 * 10).toFixed(2)}% of face value` },
    { label: 'Dividend yield', value: price && price > 0 && ann.annual > 0 ? `${((ann.annual / price) * 100).toFixed(2)}%` : '—', sub: price && price > 0 ? `${ann.fy && ann.annual > ann.ttm ? fyLabel : 'Last 12 months'} · Rs ${ann.annual.toFixed(2)} ÷ Rs ${price.toFixed(2)}` : 'Price unavailable' },
    { label: 'Latest payout', value: latest ? (chipsOf(latest.payouts)[0]?.value ?? '—') : '—', sub: latest ? `${periodOf(latest)} · announced ${fmtD(latest.date)}` : '—' },
    { label: upcoming ? 'Next ex-date' : 'Last ex-date', value: fmtD(upcoming ?? latest?.payouts?.ex_date), sub: upcoming ? 'Buy before this date to qualify' : 'No upcoming payout announced' },
  ]

  return (
    <div className="space-y-6">
      {/* Summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
        {stats.map(s => (
          <div key={s.label} className="bg-[var(--bg-card)] p-4 min-w-0">
            <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{s.label}</p>
            <p className={`${FIG} text-[28px] leading-tight mt-1 truncate`} style={{ color: 'var(--text-primary)' }}>{s.value}</p>
            <p className="text-[12px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }} title={s.sub}>{s.sub}</p>
          </div>
        ))}
      </div>

      {/* One section per year: annual payout on top, quarterly histogram below */}
      <div className="grid gap-3 items-stretch" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, max(300px, calc((100% - 24px) / 3))), 1fr))" }}>
        {years.map(y => <YearSection key={y.year} y={y} max={maxDiv} onPreview={onPreview} />)}
      </div>
    </div>
  )
}

const Q_ORDER: Record<string, number> = { Q1: 1, Q2: 2, Q3: 3, Q4: 4, YEAR: 5 }
const keyOf  = (p: PayoutItem) => p.id || p.date

type YearGroup = { year: string; label: string; paid: string; items: PayoutItem[]; annual: PayoutItem[]; quarters: PayoutItem[]; total: number }

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monYr = (d: string) => `${MON[+d.slice(5, 7) - 1] ?? ''} ${d.slice(0, 4)}`

// Group by FINANCIAL year: an interim belongs to the year its period falls in, and the final
// (announced a few months after the year ends) to the year it closes. Year-end month comes from
// the annual results (Dec for most, Jun for e.g. HUBC → "FY 2025-26").
function groupByYear(payouts: PayoutItem[]): YearGroup[] {
  const fyEnd = payouts.filter(p => p.quarter === 'YEAR' && /^\d{4}-\d{2}-\d{2}/.test(p.period_ended ?? ''))
    .map(p => p.period_ended.slice(0, 10)).sort().pop()?.slice(5) ?? '12-31'
  const fyOf = (p: PayoutItem) => {
    const d = (p.period_ended || p.date || '').slice(0, 10)
    if (!/^\d{4}/.test(d)) return '—'
    return String(d.slice(5, 10) <= fyEnd || d.length < 10 ? +d.slice(0, 4) : +d.slice(0, 4) + 1)
  }
  const labelOf = (y: string) => y === '—' ? '—' : fyEnd === '12-31' ? `FY ${y}` : `FY ${+y - 1}-${y.slice(2)}`
  const map = new Map<string, PayoutItem[]>()
  for (const p of payouts) {
    const y = fyOf(p)
    if (!map.has(y)) map.set(y, [])
    map.get(y)!.push(p)
  }
  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, items]) => {
      const sorted = [...items].sort((a, b) => (Q_ORDER[a.quarter] ?? 9) - (Q_ORDER[b.quarter] ?? 9) || (a.date || '').localeCompare(b.date || ''))
      // When the cash actually went out: first → last ex-date (announcement date if none)
      const dates = sorted.map(p => (p.payouts?.ex_date || p.date || '').slice(0, 10)).filter(d => /^\d{4}-\d{2}/.test(d)).sort()
      const a = dates[0], b = dates[dates.length - 1]
      const paid = !a ? '' : monYr(a) === monYr(b) ? `Paid ${monYr(a)}` : `Paid ${monYr(a)} – ${monYr(b)}`
      return {
        year, label: labelOf(year), paid, items: sorted,
        annual:   sorted.filter(p => p.quarter === 'YEAR'),
        quarters: sorted.filter(p => p.quarter !== 'YEAR'),
        total:    sorted.reduce((s, p) => s + num(p.payouts?.dividend), 0),
      }
    })
}

function ViewBtn({ p, onPreview }: { p: PayoutItem; onPreview: (v: { src: string; title: string }) => void }) {
  const file  = p.docs?.find(d => /\.pdf$/i.test(d))
  const image = !file ? p.images?.[0] : undefined
  const cls   = `shrink-0 ${QUIET}`
  const st    = undefined
  if (file) return (
    <a href={`/api/proxy/pdf?file=${encodeURIComponent(file)}`} target="_blank" rel="noopener noreferrer" title="View announcement" className={cls} style={st}>
      <Eye size={14} strokeWidth={1.5} /> View
    </a>
  )
  if (image) return (
    <button type="button" onClick={() => onPreview({ src: `/api/proxy/pdf?file=${encodeURIComponent(image)}`, title: p.title })} className={cls} style={st}>
      <ImageIcon size={14} strokeWidth={1.5} /> View
    </button>
  )
  return null
}

// Fixed slots so every year card has the same shape and height
const SLOTS = [
  { q: 'Q1',   label: 'Q1' },
  { q: 'Q2',   label: 'Q2' },
  { q: 'Q3',   label: 'Q3' },
  { q: 'YEAR', label: 'Annual' },
] as const

function YearSection({ y, max, onPreview }: { y: YearGroup; max: number; onPreview: (v: { src: string; title: string }) => void }) {
  // One payout per slot (sum dividends if a slot has more than one)
  const bySlot = SLOTS.map(s => {
    const items = y.items.filter(p => (p.quarter === 'Q4' ? 'YEAR' : p.quarter) === s.q)
    return { ...s, items, div: items.reduce((t, p) => t + num(p.payouts?.dividend), 0), chip: items[0] ? chipsOf(items[0].payouts ?? {})[0] : undefined }
  })
  const latest = [...bySlot].reverse().find(s => s.items.length)
  const [sel, setSel] = useState<string>(latest?.q ?? 'YEAR')
  const cur  = bySlot.find(s => s.q === sel)
  const p    = cur?.items[cur.items.length - 1]
  const po   = p?.payouts ?? {}

  return (
    <div className="rounded-xl border border-[var(--bg-border)] overflow-hidden flex flex-col h-full">
      {/* Header: year + total */}
      <div className="flex items-end justify-between gap-3 px-4 pt-4 pb-3 border-b border-[var(--bg-border)]">
        <div>
          <p className={`${FIG} text-[24px] leading-tight`} style={{ color: 'var(--text-primary)' }}>{y.label}</p>
          {y.paid && <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>{y.paid}</p>}
        </div>
        <div className="text-right">
          <p className={`${FIG} text-[22px] leading-tight`} style={{ color: 'var(--text-primary)' }}>Rs {y.total.toFixed(2)}</p>
          <p className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>{+(y.total * 10).toFixed(2)}% · {y.items.length} payout{y.items.length === 1 ? '' : 's'}</p>
        </div>
      </div>

      {/* Histogram: Q1 · Q2 · Q3 · Annual */}
      <div className="px-4 pt-4">
        <div className="grid grid-cols-4 gap-3 items-end h-[110px]" style={{ borderBottom: '1px solid var(--bg-border)' }}>
          {bySlot.map(s => {
            const on    = s.q === sel
            const has   = s.items.length > 0
            const h     = !has ? 0 : s.div > 0 ? Math.max(10, (s.div / (max || 1)) * 72) : 10
            return (
              <button key={s.q} type="button" disabled={!has} onClick={() => setSel(s.q)} aria-pressed={on}
                aria-label={`${s.label}${has ? `: ${s.div > 0 ? `Rs ${s.div.toFixed(2)}` : s.chip?.value ?? ''}` : ', no payout'}`}
                className={`group flex flex-col items-center justify-end h-full rounded-t-md disabled:cursor-default ${FOCUS}`}>
                <span className={`text-[11px] tabular-nums mb-1 whitespace-nowrap ${on ? 'font-medium' : ''}`}
                  style={{ color: !has ? 'var(--text-muted)' : on ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                  {has ? (s.div > 0 ? `Rs ${s.div.toFixed(2)}` : s.chip?.value ?? '—') : '—'}
                </span>
                <span className={`w-full max-w-[44px] rounded-t-md transition-[height,background-color,opacity] duration-200 ${EASE} ${has && !on ? 'group-hover:opacity-70' : ''}`}
                  style={{ height: `${h}%`, background: on ? '#FEA500' : 'var(--text-muted)', opacity: on ? 1 : 0.35 }} />
              </button>
            )
          })}
        </div>
        <div className="grid grid-cols-4 gap-3 pt-1.5">
          {bySlot.map(s => (
            <button key={s.q} type="button" disabled={!s.items.length} onClick={() => setSel(s.q)}
              className={`text-[12px] text-center rounded disabled:cursor-default ${s.q === sel ? 'font-medium' : ''} ${FOCUS}`}
              style={{ color: s.q === sel ? 'var(--text-primary)' : 'var(--text-muted)' }}>{s.label}</button>
          ))}
        </div>
      </div>

      {/* Selected payout details */}
      <div className="m-4 mt-3 rounded-lg p-3 flex-1 flex flex-col gap-3" style={{ background: 'var(--bg-hover)' }}>
        {p ? (
          <>
            <div className="flex items-start justify-between gap-2 min-w-0">
              <p className="text-[13px] font-medium min-w-0" style={{ color: 'var(--text-primary)' }}>
                {cur?.label}
                {p.period_ended ? <span className="font-normal tabular-nums" style={{ color: 'var(--text-secondary)' }}> · ended {fmtD(p.period_ended)}</span> : null}
              </p>
              <ViewBtn p={p} onPreview={onPreview} />
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {[
                { k: 'Announced',    v: fmtD(p.date) },
                { k: 'Ex-date',      v: fmtD(po.ex_date), hl: true },
              ].map(d => (
                <div key={d.k} className="min-w-0">
                  <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{d.k}</p>
                  <p className={`text-[13px] mt-0.5 whitespace-nowrap tabular-nums ${d.hl ? 'font-medium' : ''}`} title={d.v}
                    style={{ color: 'var(--text-primary)' }}>{d.v}</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-[13px] m-auto" style={{ color: 'var(--text-muted)' }}>No payout details</p>
        )}
      </div>
    </div>
  )
}

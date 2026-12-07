'use client'

// Announcements: upcoming board / general meetings and upcoming payouts
// (cash dividend, bonus, right, split). Data: /api/market/upcoming, built from the
// announcements + payouts we already store in Supabase.

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CalendarClock, HandCoins, Search, MapPin, Clock, FileText, RefreshCw, BarChart3, Newspaper, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { serif, PANEL, RAISED, EASE, FOCUS, ACCENT } from '@/lib/ui/editorial'
import SymbolLogo from '@/components/ui/SymbolLogo'
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'

// Symbols that are Shariah compliant (KMI), loaded once from the quotes feed
const KmiCtx = createContext<Set<string>>(new Set())
import { cachedFetch } from '@/lib/utils/clientCache'

type Tab = 'meetings' | 'payouts' | 'results' | 'news'
type AnnItem = { id: string; symbol: string; name: string; title: string; date: string; topic: string; doc: string | null }
type Result = {
  id: string; symbol: string; name: string; title: string; period: string; date: string
  eps: number | null; epsPrev: number | null; pat: number | null; sales: number | null; price: number; doc: string | null
}
type MeetingKind = 'board' | 'general' | 'briefing'
type Meeting = {
  id: string; symbol: string; name: string; kind: MeetingKind; type: string
  date: string; time: string; place: string; agenda: string; title: string; doc: string | null
}
type Payout = {
  id: string; symbol: string; name: string; title: string
  dividend: number; bonus: number; right: number; rightPrice: number; split: string | null
  exDate: string | null; bookFrom: string | null; bookTo: string | null; entitlement: string | null
  price: number; doc: string | null
}

const KIND_FILTERS: { key: 'all' | MeetingKind; label: string }[] = [
  { key: 'board',    label: 'Board meetings' },
  { key: 'general',  label: 'AGM / EGM' },
  { key: 'briefing', label: 'Briefings' },
  { key: 'all',      label: 'All' },
]

// ── helpers ──────────────────────────────────────────────────────────────────
const fmtDate = (iso: string | null) => iso
  ? new Date(iso + 'T00:00:00').toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  : '—'
const todayStr = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)
const daysLeft = (iso: string) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.parse(todayStr() + 'T00:00:00Z')) / 86_400_000)
/** Last weekday before the ex-date — buy on or before this day to be entitled */
const buyBy = (iso: string) => {
  const d = new Date(iso + 'T00:00:00Z')
  do { d.setUTCDate(d.getUTCDate() - 1) } while (d.getUTCDay() === 0 || d.getUTCDay() === 6)
  return d.toISOString().slice(0, 10)
}

const UP = '#16a34a', DOWN = '#dc2626'
const QUIET = `inline-flex items-center gap-1 h-8 px-3 rounded-lg text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-40 disabled:pointer-events-none`
const chip = (on: boolean) => `shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors duration-150 ${EASE} ${FOCUS} ${
  on ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium shadow-[inset_0_0_0_1px_var(--bg-border)]'
     : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'}`

function DaysBadge({ iso }: { iso: string | null }) {
  if (!iso) return null
  const n = daysLeft(iso)
  const label = n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`
  const hot = n <= 2
  return (
    <span className={`text-[12px] whitespace-nowrap tabular-nums ${hot ? `font-medium ${ACCENT}` : ''}`}
      style={hot ? undefined : { color: 'var(--text-secondary)' }}>
      {label}
    </span>
  )
}

// Meeting type: plain text with a small dot (board meetings carry the accent)
const KIND_DOT: Record<MeetingKind, string> = { board: '#FEA500', general: 'var(--text-secondary)', briefing: 'var(--text-muted)' }
function TypeTag({ m }: { m: Meeting }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: KIND_DOT[m.kind] }} />
      {m.type}
    </span>
  )
}

function PayoutChips({ p }: { p: Payout }) {
  const parts: string[] = []
  if (p.dividend > 0) parts.push(`Rs ${p.dividend.toFixed(2)} cash (${+(p.dividend * 10).toFixed(1)}%)`)
  if (p.bonus > 0)    parts.push(`${p.bonus}% bonus`)
  if (p.right > 0)    parts.push(`${p.right}% right${p.rightPrice ? ` at Rs ${p.rightPrice}` : ''}`)
  if (p.split)        parts.push(p.split)
  return (
    <p className="text-[13px] tabular-nums" style={{ color: 'var(--text-primary)' }}>
      {parts.map((t, i) => (
        <span key={t} className="whitespace-nowrap">{i > 0 && <span style={{ color: 'var(--text-muted)' }}> · </span>}{t}</span>
      ))}
    </p>
  )
}

function Stock({ symbol, name }: { symbol: string; name: string }) {
  const kmi = useContext(KmiCtx)
  if (symbol === 'PSX') return (
    <div className="flex items-center gap-3 min-w-0">
      <span className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-[10px] font-medium border border-[var(--bg-border)]"
        style={{ background: 'var(--bg-hover)', color: 'var(--text-primary)' }}>PSX</span>
      <div className="min-w-0">
        <p className="font-medium text-[13px]" style={{ color: 'var(--text-primary)' }}>PSX</p>
        <p className="text-[12px] truncate max-w-[220px]" style={{ color: 'var(--text-secondary)' }}>{name}</p>
      </div>
    </div>
  )
  return (
    <div className="flex items-center gap-3 min-w-0">
      <SymbolLogo symbol={symbol} size={32} />
      <div className="min-w-0">
        <span className="flex items-center gap-1">
          <Link href={`/stocks/${symbol}`} prefetch={false}
            className={`font-medium text-[13px] text-[var(--text-primary)] hover:text-[#986300] dark:hover:text-[#FEA500] transition-colors duration-150 ${FOCUS} rounded`}>{symbol}</Link>
          {kmi.has(symbol) && <KMIBadge />}
        </span>
        <p className="text-[12px] truncate max-w-[220px]" style={{ color: 'var(--text-secondary)' }} title={name}>{name}</p>
      </div>
    </div>
  )
}

function DocLink({ href }: { href: string | null }) {
  if (!href) return null
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title="View announcement"
      className={`inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[12px] border border-[var(--bg-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}>
      <FileText size={14} strokeWidth={1.5} /> PDF
    </a>
  )
}

// Results: pat / sales arrive in Rs '000
const money = (k: number | null) => {
  if (k === null) return '—'
  const v = k * 1000, a = Math.abs(v)
  const t = a >= 1e9 ? `${(a / 1e9).toFixed(2)} Bn` : a >= 1e6 ? `${(a / 1e6).toFixed(1)} Mn` : a.toLocaleString('en-PK')
  return `${v < 0 ? '-' : ''}Rs ${t}`
}
const PERIOD: Record<string, string> = { Q1: 'Q1', Q2: 'Q2', Q3: 'Q3', HALF: 'Half year', HY: 'Half year', YEAR: 'Full year', FY: 'Full year', NINE: '9 months' }
const periodOf = (r: Result) => PERIOD[r.period] ?? (r.period || '—')
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' })
function EpsChange({ r }: { r: Result }) {
  if (r.eps === null || !r.epsPrev) return <span style={{ color: 'var(--text-muted)' }}>—</span>
  const chg = ((r.eps - r.epsPrev) / Math.abs(r.epsPrev)) * 100, up = chg >= 0
  return (
    <span className="tabular-nums" style={{ color: up ? UP : DOWN }}>
      {up ? '+' : '-'}{Math.abs(chg).toFixed(0)}%
    </span>
  )
}

const yieldOf = (p: Payout) => (p.dividend > 0 && p.price > 0 ? `${((p.dividend / p.price) * 100).toFixed(2)}%` : '—')

export default function AnnouncementsPage() {
  const [tab, setTab]   = useState<Tab>('meetings')
  const [kind, setKind] = useState<'all' | MeetingKind>('board')
  const [q, setQ]       = useState('')
  const [data, setData] = useState<{ meetings: Meeting[]; payouts: Payout[] } | null>(null)
  const [error, setError] = useState(false)
  const [kmi, setKmi] = useState<Set<string>>(new Set())
  useEffect(() => {
    cachedFetch<{ quotes: { symbol: string; indexKeys?: string[] }[] }>('/api/market/quotes', 5 * 60_000)
      .then(j => setKmi(new Set((j.quotes ?? []).filter(x => isKMI(x.indexKeys, x.symbol)).map(x => x.symbol))))
      .catch(() => {})
  }, [])

  const [res, setRes] = useState<Result[] | null>(null)
  const [ann, setAnn] = useState<AnnItem[] | null>(null)
  const [topic, setTopic] = useState('All')
  const [page, setPage]   = useState(0)
  // Results and Announcements load only when their tab is opened (they are the heavy ones)
  const loadResults = (fresh = false) =>
    (fresh ? fetch('/api/market/results?fresh=1', { cache: 'no-store' }).then(r => r.json())
           : cachedFetch<{ results: Result[] }>('/api/market/results', 2 * 60_000))
      .then(j => setRes(j?.results ?? [])).catch(() => setRes([]))
  const loadAnn = (fresh = false) =>
    (fresh ? fetch('/api/market/recent-announcements?fresh=1', { cache: 'no-store' }).then(r => r.json())
           : cachedFetch<{ items: AnnItem[] }>('/api/market/recent-announcements', 2 * 60_000))
      .then(j => setAnn(j?.items ?? [])).catch(() => setAnn([]))
  useEffect(() => {
    if (tab === 'results' && res === null) loadResults()
    if (tab === 'news' && ann === null) loadAnn()
  }, [tab])  // eslint-disable-line react-hooks/exhaustive-deps

  const load = (fresh = false) => {
    setError(false)
    if (fresh && tab === 'results') loadResults(true)
    if (fresh && tab === 'news') loadAnn(true)
    const p = fresh
      ? fetch('/api/market/upcoming?fresh=1', { cache: 'no-store' }).then(r => r.json())
      : cachedFetch<{ meetings: Meeting[]; payouts: Payout[] }>('/api/market/upcoming', 2 * 60_000)
    p.then(j => setData({ meetings: j?.meetings ?? [], payouts: j?.payouts ?? [] }))
     .catch(() => setError(true))
  }
  useEffect(() => { load() }, [])

  const match = (s: { symbol: string; name: string }) => {
    const t = q.trim().toLowerCase()
    return !t || s.symbol.toLowerCase().includes(t) || s.name.toLowerCase().includes(t)
  }
  const allMeetings = data?.meetings ?? []
  const meetings = useMemo(() => allMeetings.filter(m => (kind === 'all' || m.kind === kind) && match(m)), [allMeetings, kind, q])  // eslint-disable-line react-hooks/exhaustive-deps
  const results  = useMemo(() => (res ?? []).filter(match), [res, q])  // eslint-disable-line react-hooks/exhaustive-deps
  const topics   = useMemo(() => ['All', ...Array.from(new Set((ann ?? []).map(a => a.topic))).sort()], [ann])
  const anns     = useMemo(() => (ann ?? []).filter(a => (topic === 'All' || a.topic === topic) && match(a)), [ann, topic, q])  // eslint-disable-line react-hooks/exhaustive-deps
  const PER = 50
  const pages    = Math.max(1, Math.ceil(anns.length / PER))
  const pageNo   = Math.min(page, pages - 1)
  const annPage  = anns.slice(pageNo * PER, pageNo * PER + PER)
  useEffect(() => { setPage(0) }, [topic, q])
  const payouts  = useMemo(() => (data?.payouts ?? []).filter(match), [data, q])                                                     // eslint-disable-line react-hooks/exhaustive-deps
  const kindCount = (k: 'all' | MeetingKind) => (k === 'all' ? allMeetings.length : allMeetings.filter(m => m.kind === k).length)

  const TABS: { key: Tab; label: string; icon: typeof CalendarClock; n: number }[] = [
    { key: 'meetings', label: 'Meetings',          icon: CalendarClock, n: allMeetings.length },
    { key: 'payouts',  label: 'Payouts',           icon: HandCoins,     n: data?.payouts.length ?? 0 },
    { key: 'results',  label: 'Results',           icon: BarChart3,     n: res?.length ?? -1 },
    { key: 'news',     label: 'Announcements',     icon: Newspaper,     n: ann?.length ?? -1 },
  ]
  const th = 'text-left px-4 py-2.5 text-[12px] font-normal whitespace-nowrap'
  const loading = !data && !error

  const Empty = ({ text }: { text: string }) => (
    <p className="px-4 py-12 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>{text}</p>
  )
  const Skeleton = () => (
    <div className="p-4 space-y-3">
      {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-lg" style={{ background: 'var(--bg-hover)' }} />)}
    </div>
  )

  return (
    <KmiCtx.Provider value={kmi}>
    <div className="space-y-5 animate-data">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.01em] font-normal`}
              style={{ color: 'var(--text-primary)' }}>
            Announcements
          </h1>
          <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
            Board meetings, payouts, results and company notices on PSX
          </p>
        </div>
        <button onClick={() => { setData(null); if (tab === 'results') setRes(null); if (tab === 'news') setAnn(null); load(true) }} disabled={loading}
          className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--bg-border)] text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-50`}>
          <RefreshCw size={16} strokeWidth={1.5} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className={`${PANEL} overflow-hidden`}>
        {/* Tabs + search */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-4 border-b border-[var(--bg-border)]">
          <div role="tablist" aria-label="Section" className="flex gap-1 p-1 rounded-xl w-full lg:w-auto overflow-x-auto hide-scrollbar bg-[var(--bg-hover)]">
            {TABS.map(t => {
              const on = tab === t.key
              return (
                <button key={t.key} role="tab" aria-selected={on} onClick={() => setTab(t.key)}
                  className={`flex-1 lg:flex-none inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors duration-200 ${EASE} ${FOCUS} ${
                    on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}`
                       : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                  <t.icon size={16} strokeWidth={1.5} className={on ? ACCENT : ''} /> {t.label}
                  {data && t.n >= 0 && (
                    <span className="text-[12px] font-normal tabular-nums" style={{ color: 'var(--text-secondary)' }}>{t.n}</span>
                  )}
                </button>
              )
            })}
          </div>
          <label className="relative flex items-center w-full lg:w-64">
            <Search size={16} strokeWidth={1.5} className="absolute left-3 pointer-events-none" style={{ color: 'var(--text-secondary)' }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search" aria-label="Search symbol or company"
              className={`w-full h-9 pl-9 pr-9 rounded-xl text-[13px] outline-none border border-[var(--bg-border)] bg-[var(--bg-card)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 ${EASE} focus:border-[#FEA500]`} />
            {q && (
              <button onClick={() => setQ('')} aria-label="Clear search"
                className={`absolute right-1.5 p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors ${FOCUS}`}>
                <X size={16} strokeWidth={1.5} />
              </button>
            )}
          </label>
        </div>

        {/* Meeting type filter */}
        {tab === 'meetings' && (
          <div className="flex gap-1 px-4 sm:px-5 py-2.5 overflow-x-auto hide-scrollbar border-b border-[var(--bg-border)]">
            {KIND_FILTERS.map(f => {
              const on = kind === f.key
              return (
                <button key={f.key} onClick={() => setKind(f.key)} aria-pressed={on} className={chip(on)}>
                  {f.label} <span className="tabular-nums text-[12px] font-normal" style={{ color: 'var(--text-secondary)' }}>{data ? kindCount(f.key) : ''}</span>
                </button>
              )
            })}
          </div>
        )}

        {error ? <Empty text="Couldn't load upcoming events. Try Refresh" />
        : loading || (tab === 'results' && !res) || (tab === 'news' && !ann) ? <Skeleton />
        : tab === 'news' ? (
          <>
            <p className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 text-[12px] border-b border-[var(--bg-border)]" style={{ color: 'var(--text-secondary)' }}>
              <Clock size={14} strokeWidth={1.5} /> Showing announcements from the previous 30 days
            </p>
            <div className="flex gap-1 px-4 sm:px-5 py-2.5 overflow-x-auto hide-scrollbar border-b border-[var(--bg-border)]">
              {topics.map(t => {
                const on = topic === t
                const n = t === 'All' ? (ann ?? []).length : (ann ?? []).filter(a => a.topic === t).length
                return (
                  <button key={t} onClick={() => setTopic(t)} aria-pressed={on} className={chip(on)}>
                    {t} <span className="tabular-nums text-[12px] font-normal" style={{ color: 'var(--text-secondary)' }}>{n}</span>
                  </button>
                )
              })}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full table-fixed text-[13px]" style={{ borderCollapse: 'collapse', minWidth: 820 }}>
                <colgroup><col style={{ width: 260 }} /><col /><col style={{ width: 150 }} /><col style={{ width: 130 }} /><col style={{ width: 90 }} /></colgroup>
                <thead><tr style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                  {['Company', 'Announcement', 'Topic', 'Date', ''].map((h, i) => <th key={i} className={th}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {annPage.map(a => (
                    <tr key={a.id} className="border-t border-[var(--bg-border)] hover:bg-[var(--bg-hover)] transition-colors duration-150">
                      <td className="px-4 py-3 overflow-hidden"><Stock symbol={a.symbol} name={a.name} /></td>
                      <td className="px-4 py-3"><p className="truncate" style={{ color: 'var(--text-primary)' }} title={a.title}>{a.title}</p></td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>{a.topic}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-primary)' }}>{fmtDay(a.date)}</td>
                      <td className="px-4 py-3 text-right"><DocLink href={a.doc} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden">
              {annPage.map(a => (
                <div key={a.id} className="px-4 py-3" style={{ borderTop: '1px solid var(--bg-border)' }}>
                  <div className="flex items-start justify-between gap-2">
                    <Stock symbol={a.symbol} name={a.name} />
                    <DocLink href={a.doc} />
                  </div>
                  <p className="mt-2 text-[13px] font-medium leading-snug" style={{ color: 'var(--text-primary)' }}>{a.title}</p>
                  <p className="mt-1.5 text-[12px] font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    <span style={{ color: 'var(--text-primary)' }}>{a.topic}</span> · {fmtDay(a.date)}
                  </p>
                </div>
              ))}
            </div>
            {anns.length > PER && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-[var(--bg-border)]">
                <p className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {pageNo * PER + 1}–{Math.min(anns.length, pageNo * PER + PER)} of {anns.length}
                </p>
                <div className="flex items-center gap-1">
                  <button onClick={() => setPage(pageNo - 1)} disabled={pageNo === 0} aria-label="Previous page" className={QUIET}>
                    <ChevronLeft size={16} strokeWidth={1.5} /> Prev
                  </button>
                  {Array.from({ length: pages }, (_, i) => i)
                    .filter(i => i === 0 || i === pages - 1 || Math.abs(i - pageNo) <= 1)
                    .map((i, k, arr) => (
                      <span key={i} className="flex items-center gap-1">
                        {k > 0 && i - arr[k - 1] > 1 && <span className="px-1 text-[13px]" style={{ color: 'var(--text-muted)' }} aria-hidden="true">…</span>}
                        <button onClick={() => setPage(i)} aria-current={i === pageNo ? 'page' : undefined}
                          className={`min-w-8 h-8 px-2 rounded-lg text-[13px] tabular-nums transition-colors duration-150 ${EASE} ${FOCUS} ${
                            i === pageNo ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium shadow-[inset_0_0_0_1px_var(--bg-border)]'
                                         : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'}`}>
                          {i + 1}
                        </button>
                      </span>
                    ))}
                  <button onClick={() => setPage(pageNo + 1)} disabled={pageNo >= pages - 1} aria-label="Next page" className={QUIET}>
                    Next <ChevronRight size={16} strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            )}
            {!anns.length && <Empty text={q ? 'No announcements match your search' : 'No other announcements in the last 30 days'} />}
          </>
        )
        : tab === 'results' ? (
          <>
            <p className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 text-[12px] border-b border-[var(--bg-border)]" style={{ color: 'var(--text-secondary)' }}>
              <Clock size={14} strokeWidth={1.5} /> Showing results announced in the previous 15 days
            </p>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13px]" style={{ borderCollapse: 'collapse', minWidth: 1080 }}>
                <thead><tr style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                  {['Company', 'Period', 'EPS', 'EPS last year', 'EPS change', 'Profit after tax', 'Sales / revenue', 'Announced', ''].map((h, i) => <th key={i} className={th}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {results.map(r => (
                    <tr key={r.id} className="border-t border-[var(--bg-border)] hover:bg-[var(--bg-hover)] transition-colors duration-150">
                      <td className="px-4 py-3"><Stock symbol={r.symbol} name={r.name} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 max-w-[380px]">
                          <span className="shrink-0 whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>{periodOf(r)}</span>
                          <p className="text-[11.5px] truncate min-w-0" style={{ color: 'var(--text-secondary)' }} title={r.title}>{r.title}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium tabular-nums" style={{ color: r.eps === null ? 'var(--text-muted)' : r.eps < 0 ? DOWN : 'var(--text-primary)' }}>{r.eps === null ? '—' : `Rs ${r.eps.toFixed(2)}`}</td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>{r.epsPrev === null ? '—' : `Rs ${r.epsPrev.toFixed(2)}`}</td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums"><EpsChange r={r} /></td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium tabular-nums" style={{ color: (r.pat ?? 0) < 0 ? DOWN : 'var(--text-primary)' }}>{money(r.pat)}</td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>{money(r.sales)}</td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-primary)' }}>{fmtDay(r.date)}</td>
                      <td className="px-4 py-3"><DocLink href={r.doc} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden">
              {results.map(r => {
                const Cell = ({ k, v, c }: { k: string; v: React.ReactNode; c?: string }) => (
                  <div className="min-w-0">
                    <p className="text-[12px] leading-4" style={{ color: 'var(--text-secondary)' }}>{k}</p>
                    <p className="mt-0.5 text-[14px] leading-5 truncate" style={{ color: c ?? 'var(--text-primary)' }}>{v}</p>
                  </div>
                )
                return (
                  <div key={r.id} className="px-4 py-3" style={{ borderTop: '1px solid var(--bg-border)' }}>
                    <div className="flex items-start justify-between gap-2">
                      <Stock symbol={r.symbol} name={r.name} />
                      <DocLink href={r.doc} />
                    </div>
                    <p className="mt-2 text-[12px] font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      <span style={{ color: 'var(--text-primary)' }}>{periodOf(r)}</span> · {fmtDay(r.date)}
                    </p>
                    <div className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-2.5 tabular-nums">
                      <Cell k="EPS" v={r.eps === null ? '—' : r.eps.toFixed(2)} c={(r.eps ?? 0) < 0 ? DOWN : undefined} />
                      <Cell k="Last year" v={r.epsPrev === null ? '—' : r.epsPrev.toFixed(2)} />
                      {(() => {
                        const chg = r.eps !== null && r.epsPrev ? ((r.eps - r.epsPrev) / Math.abs(r.epsPrev)) * 100 : null
                        return <Cell k="Change" v={chg === null ? '—' : `${chg >= 0 ? '+' : '-'}${Math.abs(chg).toFixed(0)}%`}
                          c={chg === null ? undefined : chg >= 0 ? UP : DOWN} />
                      })()}
                      <Cell k="Profit" v={money(r.pat)} c={(r.pat ?? 0) < 0 ? DOWN : undefined} />
                      <Cell k="Sales" v={money(r.sales)} />
                    </div>
                  </div>
                )
              })}
            </div>
            {!results.length && <Empty text={q ? 'No results match your search' : 'No financial results announced in the last 15 days'} />}
          </>
        )
        : tab === 'meetings' ? (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13px]" style={{ borderCollapse: 'collapse', minWidth: 900 }}>
                <thead><tr style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                  {['Company', 'Meeting', 'Date', 'Time', 'Place', '', ''].map((h, i) => <th key={i} className={th}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {meetings.map(m => (
                    <tr key={m.id} className="border-t border-[var(--bg-border)] hover:bg-[var(--bg-hover)] transition-colors duration-150">
                      <td className="px-4 py-3"><Stock symbol={m.symbol} name={m.name} /></td>
                      <td className="px-4 py-3">
                        <TypeTag m={m} />
                        {m.agenda && <p className="text-[11.5px] mt-1 max-w-[340px]" style={{ color: 'var(--text-secondary)' }}>{m.agenda}</p>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>{fmtDate(m.date)}</td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>{m.time || '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap capitalize" style={{ color: 'var(--text-secondary)' }}>{m.place ? m.place.toLowerCase() : '—'}</td>
                      <td className="px-4 py-3"><DocLink href={m.doc} /></td>
                      <td className="px-4 py-3 text-right"><DaysBadge iso={m.date} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Phone cards */}
            <div className="md:hidden">
              {meetings.map(m => (
                <div key={m.id} className="px-4 py-3 space-y-2" style={{ borderTop: '1px solid var(--bg-border)' }}>
                  <div className="flex items-start justify-between gap-2"><Stock symbol={m.symbol} name={m.name} /><DaysBadge iso={m.date} /></div>
                  <TypeTag m={m} />
                  {m.agenda && <p className="text-[12.5px]" style={{ color: 'var(--text-primary)' }}>{m.agenda}</p>}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                      <span className="inline-flex items-center gap-1 tabular-nums"><CalendarClock size={14} strokeWidth={1.5} /> {fmtDate(m.date)}{m.time ? ` · ${m.time}` : ''}</span>
                      {m.place && <span className="inline-flex items-center gap-1 capitalize"><MapPin size={14} strokeWidth={1.5} /> {m.place.toLowerCase()}</span>}
                    </p>
                    <DocLink href={m.doc} />
                  </div>
                </div>
              ))}
            </div>
            {!meetings.length && <Empty text={q ? 'No meetings match your search' : 'No upcoming meetings announced yet'} />}
          </>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[13px]" style={{ borderCollapse: 'collapse', minWidth: 960 }}>
                <thead><tr style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                  {['Company', 'Announcement', 'Payout', 'Yield', 'Ex-date', 'Book closure', '', ''].map((h, i) => <th key={i} className={th}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {payouts.map(p => (
                    <tr key={p.id} className="border-t border-[var(--bg-border)] hover:bg-[var(--bg-hover)] transition-colors duration-150">
                      <td className="px-4 py-3"><Stock symbol={p.symbol} name={p.name} /></td>
                      <td className="px-4 py-3 text-[12px] max-w-[240px]" style={{ color: 'var(--text-secondary)' }}>{p.title}</td>
                      <td className="px-4 py-3"><PayoutChips p={p} /></td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>{yieldOf(p)}</td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        <p className="font-medium" style={{ color: 'var(--text-primary)' }}>{fmtDate(p.exDate)}</p>
                        {p.exDate && <p className={`text-[12px] ${ACCENT}`}>Buy by {fmtDate(buyBy(p.exDate))}</p>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {p.bookFrom || p.bookTo ? `${fmtDate(p.bookFrom)} – ${fmtDate(p.bookTo)}` : '—'}
                      </td>
                      <td className="px-4 py-3"><DocLink href={p.doc} /></td>
                      <td className="px-4 py-3 text-right"><DaysBadge iso={p.exDate ?? p.bookTo} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Phone cards */}
            <div className="md:hidden">
              {payouts.map(p => (
                <div key={p.id} className="px-4 py-3 space-y-2" style={{ borderTop: '1px solid var(--bg-border)' }}>
                  <div className="flex items-start justify-between gap-2"><Stock symbol={p.symbol} name={p.name} /><DaysBadge iso={p.exDate ?? p.bookTo} /></div>
                  <PayoutChips p={p} />
                  <div className="grid grid-cols-2 gap-2 text-[11.5px] tabular-nums">
                    <div><p style={{ color: 'var(--text-muted)' }}>Ex-date</p><p className="font-medium" style={{ color: 'var(--text-primary)' }}>{fmtDate(p.exDate)}</p>{p.exDate && <p className={ACCENT}>Buy by {fmtDate(buyBy(p.exDate))}</p>}</div>
                    <div><p style={{ color: 'var(--text-muted)' }}>Book closure</p><p style={{ color: 'var(--text-primary)' }}>{p.bookFrom || p.bookTo ? `${fmtDate(p.bookFrom)} – ${fmtDate(p.bookTo)}` : '—'}</p></div>
                    <div><p style={{ color: 'var(--text-muted)' }}>Yield</p><p className="font-medium" style={{ color: 'var(--text-primary)' }}>{yieldOf(p)}</p></div>
                    <div className="flex items-end justify-end"><DocLink href={p.doc} /></div>
                  </div>
                </div>
              ))}
            </div>
            {!payouts.length && <Empty text={q ? 'No payouts match your search' : 'No upcoming payouts announced right now. New dividends, bonuses and rights appear here as soon as companies announce them.'} />}
          </>
        )}

        <div className="px-4 sm:px-5 py-3 text-[12px] leading-relaxed border-t border-[var(--bg-border)]" style={{ color: 'var(--text-secondary)' }}>
          {tab === 'news'
            ? 'Company announcements on PSX in the last 30 days (board meetings, financial results and payouts are in their own tabs). Open the PDF for the full notice'
            : tab === 'results'
            ? 'Financial results announced on PSX in the last 15 days, newest first. EPS is compared with the same period last year. Open the PDF for the full statement'
            : tab === 'payouts'
            ? 'Buy on or before the "Buy by" date (the last trading day before the ex-date) to be entitled. Cash % is on Rs 10 face value; yield uses the last close. For information only, not investment advice.'
            : 'Meetings announced by listed companies on PSX. Board meetings usually approve financial results and announce payouts'}
        </div>
      </div>
    </div>
    </KmiCtx.Provider>
  )
}

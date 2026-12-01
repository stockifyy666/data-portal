'use client'

// Announcements: upcoming board / general meetings and upcoming payouts
// (cash dividend, bonus, right, split). Data: /api/market/upcoming, built from the
// announcements + payouts we already store in Supabase.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Megaphone, CalendarClock, HandCoins, Search, MapPin, Clock, FileText, RefreshCw } from 'lucide-react'
import SymbolLogo from '@/components/ui/SymbolLogo'
import { cachedFetch } from '@/lib/utils/clientCache'

type Tab = 'meetings' | 'payouts'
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

function DaysBadge({ iso }: { iso: string | null }) {
  if (!iso) return null
  const n = daysLeft(iso)
  const label = n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`
  const hot = n <= 2
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap font-number"
      style={hot ? { background: 'rgba(254,165,0,0.15)', color: '#d97706' } : { background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
      <Clock size={10} /> {label}
    </span>
  )
}

const KIND_COLOR: Record<MeetingKind, string> = { board: '#FEA500', general: '#3b82f6', briefing: '#a855f7' }
function TypeTag({ m }: { m: Meeting }) {
  const c = KIND_COLOR[m.kind]
  return (
    <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap"
      style={{ background: `color-mix(in srgb, ${c} 13%, transparent)`, color: c }}>{m.type}</span>
  )
}

function PayoutChips({ p }: { p: Payout }) {
  const chips: { t: string; c: string }[] = []
  if (p.dividend > 0) chips.push({ t: `Rs ${p.dividend.toFixed(2)} cash (${+(p.dividend * 10).toFixed(1)}%)`, c: '#16a34a' })
  if (p.bonus > 0)    chips.push({ t: `${p.bonus}% bonus`, c: '#3b82f6' })
  if (p.right > 0)    chips.push({ t: `${p.right}% right${p.rightPrice ? ` @ Rs ${p.rightPrice}` : ''}`, c: '#a855f7' })
  if (p.split)        chips.push({ t: p.split, c: '#06b6d4' })
  return (
    <div className="flex flex-wrap gap-1">
      {chips.map(x => (
        <span key={x.t} className="px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap font-number"
          style={{ background: `color-mix(in srgb, ${x.c} 13%, transparent)`, color: x.c }}>{x.t}</span>
      ))}
    </div>
  )
}

function Stock({ symbol, name }: { symbol: string; name: string }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <SymbolLogo symbol={symbol} size={32} />
      <div className="min-w-0">
        <Link href={`/stocks/${symbol}`} prefetch={false} className="font-bold text-[13px] hover:underline" style={{ color: '#FEA500' }}>{symbol}</Link>
        <p className="text-[11px] truncate max-w-[220px]" style={{ color: 'var(--text-secondary)' }} title={name}>{name}</p>
      </div>
    </div>
  )
}

function DocLink({ href }: { href: string | null }) {
  if (!href) return null
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title="View announcement"
      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors hover:border-[#FEA500] hover:text-[#FEA500]"
      style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)' }}>
      <FileText size={12} /> PDF
    </a>
  )
}

const yieldOf = (p: Payout) => (p.dividend > 0 && p.price > 0 ? `${((p.dividend / p.price) * 100).toFixed(2)}%` : '—')

export default function AnnouncementsPage() {
  const [tab, setTab]   = useState<Tab>('meetings')
  const [kind, setKind] = useState<'all' | MeetingKind>('board')
  const [q, setQ]       = useState('')
  const [data, setData] = useState<{ meetings: Meeting[]; payouts: Payout[] } | null>(null)
  const [error, setError] = useState(false)

  const load = (fresh = false) => {
    setError(false)
    const p = fresh
      ? fetch('/api/market/upcoming', { cache: 'no-store' }).then(r => r.json())
      : cachedFetch<{ meetings: Meeting[]; payouts: Payout[] }>('/api/market/upcoming', 10 * 60_000)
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
  const payouts  = useMemo(() => (data?.payouts ?? []).filter(match), [data, q])                                                     // eslint-disable-line react-hooks/exhaustive-deps
  const kindCount = (k: 'all' | MeetingKind) => (k === 'all' ? allMeetings.length : allMeetings.filter(m => m.kind === k).length)

  const TABS: { key: Tab; label: string; icon: typeof Megaphone; n: number }[] = [
    { key: 'meetings', label: 'Upcoming Meetings', icon: CalendarClock, n: allMeetings.length },
    { key: 'payouts',  label: 'Upcoming Payouts',  icon: HandCoins,     n: data?.payouts.length ?? 0 },
  ]
  const th = 'text-left px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap'
  const loading = !data && !error

  const Empty = ({ text }: { text: string }) => (
    <p className="px-4 py-12 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>{text}</p>
  )
  const Skeleton = () => (
    <div className="p-4 space-y-3">
      {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 rounded-lg animate-pulse" style={{ background: 'var(--bg-hover)' }} />)}
    </div>
  )

  return (
    <div className="space-y-5 animate-data">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <Megaphone size={20} style={{ color: '#FEA500' }} /> Announcements
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Upcoming board meetings and corporate payouts on PSX
          </p>
        </div>
        <button onClick={() => { setData(null); load(true) }} disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border disabled:opacity-60"
          style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)', background: 'var(--bg-card)' }}>
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="rounded-xl overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }}>
        {/* Tabs + search */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 sm:px-4 py-3" style={{ borderBottom: '1px solid var(--bg-border)' }}>
          <div className="flex gap-1 p-1 rounded-lg w-full sm:w-auto overflow-x-auto hide-scrollbar" style={{ background: 'var(--bg-hover)' }}>
            {TABS.map(t => {
              const on = tab === t.key
              return (
                <button key={t.key} onClick={() => setTab(t.key)} aria-pressed={on}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors"
                  style={on ? { background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff' } : { color: 'var(--text-secondary)' }}>
                  <t.icon size={13} /> {t.label}
                  <span className="text-[10px] font-bold px-1.5 rounded font-number" style={{ background: on ? 'rgba(255,255,255,0.22)' : 'var(--bg-card)' }}>{data ? t.n : '…'}</span>
                </button>
              )
            })}
          </div>
          <label className="relative flex items-center w-full sm:w-64">
            <Search size={14} className="absolute left-3 pointer-events-none" style={{ color: 'var(--text-muted)' }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search symbol or company…"
              className="w-full h-9 pl-9 pr-3 rounded-lg text-[13px] outline-none focus:border-[#FEA500]"
              style={{ background: 'var(--bg-hover)', border: '1px solid var(--bg-border)', color: 'var(--text-primary)' }} />
          </label>
        </div>

        {/* Meeting type filter */}
        {tab === 'meetings' && (
          <div className="flex gap-1.5 px-3 sm:px-4 py-2.5 overflow-x-auto hide-scrollbar" style={{ borderBottom: '1px solid var(--bg-border)' }}>
            {KIND_FILTERS.map(f => {
              const on = kind === f.key
              return (
                <button key={f.key} onClick={() => setKind(f.key)} aria-pressed={on}
                  className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition-colors"
                  style={on ? { borderColor: '#FEA500', color: '#FEA500', background: 'rgba(254,165,0,0.10)' } : { borderColor: 'var(--bg-border)', color: 'var(--text-secondary)' }}>
                  {f.label} <span className="font-number text-[10px] opacity-80">{data ? kindCount(f.key) : ''}</span>
                </button>
              )
            })}
          </div>
        )}

        {error ? <Empty text="Couldn't load upcoming events. Please try Refresh." />
        : loading ? <Skeleton />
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
                    <tr key={m.id} style={{ borderTop: '1px solid var(--bg-border)' }} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <td className="px-4 py-3"><Stock symbol={m.symbol} name={m.name} /></td>
                      <td className="px-4 py-3">
                        <TypeTag m={m} />
                        {m.agenda && <p className="text-[11.5px] mt-1 max-w-[340px]" style={{ color: 'var(--text-secondary)' }}>{m.agenda}</p>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold font-number" style={{ color: 'var(--text-primary)' }}>{fmtDate(m.date)}</td>
                      <td className="px-4 py-3 whitespace-nowrap font-number" style={{ color: 'var(--text-secondary)' }}>{m.time || '—'}</td>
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
                <div key={m.id} className="px-3 py-3 space-y-2" style={{ borderTop: '1px solid var(--bg-border)' }}>
                  <div className="flex items-start justify-between gap-2"><Stock symbol={m.symbol} name={m.name} /><DaysBadge iso={m.date} /></div>
                  <TypeTag m={m} />
                  {m.agenda && <p className="text-[12.5px]" style={{ color: 'var(--text-primary)' }}>{m.agenda}</p>}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                      <span className="inline-flex items-center gap-1 font-number"><CalendarClock size={12} /> {fmtDate(m.date)}{m.time ? ` · ${m.time}` : ''}</span>
                      {m.place && <span className="inline-flex items-center gap-1 capitalize"><MapPin size={12} /> {m.place.toLowerCase()}</span>}
                    </p>
                    <DocLink href={m.doc} />
                  </div>
                </div>
              ))}
            </div>
            {!meetings.length && <Empty text={q ? 'No meetings match your search.' : 'No upcoming meetings announced yet.'} />}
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
                    <tr key={p.id} style={{ borderTop: '1px solid var(--bg-border)' }} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <td className="px-4 py-3"><Stock symbol={p.symbol} name={p.name} /></td>
                      <td className="px-4 py-3 text-[12px] max-w-[240px]" style={{ color: 'var(--text-secondary)' }}>{p.title}</td>
                      <td className="px-4 py-3"><PayoutChips p={p} /></td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold font-number" style={{ color: 'var(--text-primary)' }}>{yieldOf(p)}</td>
                      <td className="px-4 py-3 whitespace-nowrap font-number">
                        <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{fmtDate(p.exDate)}</p>
                        {p.exDate && <p className="text-[11px]" style={{ color: '#d97706' }}>Buy by {fmtDate(buyBy(p.exDate))}</p>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[12px] font-number" style={{ color: 'var(--text-secondary)' }}>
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
                <div key={p.id} className="px-3 py-3 space-y-2" style={{ borderTop: '1px solid var(--bg-border)' }}>
                  <div className="flex items-start justify-between gap-2"><Stock symbol={p.symbol} name={p.name} /><DaysBadge iso={p.exDate ?? p.bookTo} /></div>
                  <PayoutChips p={p} />
                  <div className="grid grid-cols-2 gap-2 text-[11.5px] font-number">
                    <div><p style={{ color: 'var(--text-muted)' }}>Ex-date</p><p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{fmtDate(p.exDate)}</p>{p.exDate && <p style={{ color: '#d97706' }}>Buy by {fmtDate(buyBy(p.exDate))}</p>}</div>
                    <div><p style={{ color: 'var(--text-muted)' }}>Book closure</p><p style={{ color: 'var(--text-primary)' }}>{p.bookFrom || p.bookTo ? `${fmtDate(p.bookFrom)} – ${fmtDate(p.bookTo)}` : '—'}</p></div>
                    <div><p style={{ color: 'var(--text-muted)' }}>Yield</p><p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{yieldOf(p)}</p></div>
                    <div className="flex items-end justify-end"><DocLink href={p.doc} /></div>
                  </div>
                </div>
              ))}
            </div>
            {!payouts.length && <Empty text={q ? 'No payouts match your search.' : 'No upcoming payouts announced right now. New dividends, bonuses and rights appear here as soon as companies announce them.'} />}
          </>
        )}

        <div className="px-4 py-2.5 text-[11.5px] font-medium" style={{ borderTop: '1px solid var(--bg-border)', color: 'var(--text-secondary)' }}>
          {tab === 'payouts'
            ? 'Buy on or before the "Buy by" date (the last trading day before the ex-date) to be entitled. Cash % is on Rs 10 face value; yield uses the last close. For information only — not investment advice.'
            : 'Meetings announced by listed companies on PSX. Board meetings usually approve financial results and announce payouts.'}
        </div>
      </div>
    </div>
  )
}

'use client'

import { useState, useEffect, useCallback, Fragment } from 'react'
import { RefreshCw } from 'lucide-react'
import { serif, FIG, PANEL, FOCUS, EASE } from '@/lib/ui/editorial'
import type { EndpointStat } from '@/lib/utils/rateLimit'

const POLL_INTERVAL = 30_000 // 30 seconds

type UsageData = {
  used:      number
  remaining: number
  resetIn:   number
  endpoints: EndpointStat[]
}

export default function APIUsagePage() {
  const [usage,     setUsage]     = useState<UsageData | null>(null)
  const [fsCount,   setFsCount]   = useState(0)
  const [scCount,   setScCount]   = useState(0)
  const [tables,    setTables]    = useState<Record<string, number> | null>(null)
  const [loading,   setLoading]   = useState(true)
  const [lastFetch, setLastFetch] = useState('')
  const [countdown, setCountdown] = useState(POLL_INTERVAL / 1000)

  const [offline, setOffline] = useState(false)

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res  = await fetch('/api/admin/api-usage', { cache: 'no-store' })
      const json = await res.json()
      if (res.ok) {
        setUsage(json.usage)
        setFsCount(json.fsCount ?? 0)
        setScCount(json.scCount ?? 0)
        if (json.tables) setTables(json.tables)
        setLastFetch(new Date().toLocaleTimeString('en-PK', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', second: '2-digit' }))
        setOffline(false)
      } else {
        setOffline(true)
      }
    } catch {
      // Network blip (server restarting, connection dropped): keep the last
      // data on screen and try again on the next tick instead of crashing.
      setOffline(true)
    } finally {
      setCountdown(POLL_INTERVAL / 1000)
      setLoading(false)
    }
  }, [])

  // Initial + interval polling (skipped while the tab is hidden)
  useEffect(() => {
    fetchData()
    const id = setInterval(() => { if (!document.hidden) fetchData(true) }, POLL_INTERVAL)
    return () => clearInterval(id)
  }, [fetchData])

  // Countdown ticker
  useEffect(() => {
    const id = setInterval(() => setCountdown(c => c > 0 ? c - 1 : POLL_INTERVAL / 1000), 1000)
    return () => clearInterval(id)
  }, [])

  if (!usage) {
    return (
      <div className="flex items-center justify-center h-52">
        <RefreshCw size={18} strokeWidth={1.5} className="animate-spin text-[var(--text-muted)]" />
      </div>
    )
  }

  const LIMIT      = 10_000
  const pct        = Math.min(100, (usage.used / LIMIT) * 100)
  const resetHours = Math.floor(usage.resetIn / 3600)
  const resetMins  = Math.floor((usage.resetIn % 3600) / 60)
  const isWarning  = usage.used >= 8_000
  const isDanger   = usage.used >= LIMIT
  const statusDot   = isDanger ? '#dc2626' : isWarning ? '#b7791f' : '#16a34a'
  const statusLabel = isDanger ? 'Limit exceeded' : isWarning ? 'Near limit' : 'Healthy'
  const ringColor   = isDanger ? '#dc2626' : '#FEA500'

  // Pace: calls so far vs time elapsed in the 24h window → projected end-of-day total
  const elapsedH   = Math.max(0.25, 24 - usage.resetIn / 3600)
  const perHour    = usage.used / elapsedH
  const projected  = Math.round(usage.used + perHour * (usage.resetIn / 3600))
  const projOver   = projected >= LIMIT

  // Group endpoints into categories
  type Row = EndpointStat & { label: string; variants: number; sync: boolean }
  const groups = new Map<string, { cat: Cat; total: number; rows: Map<string, Row> }>()
  for (const e of usage.endpoints) {
    const cat   = categorize(e.endpoint)
    const label = cleanEndpoint(e.endpoint)
    const sync  = /\[(sync|all)\]/.test(e.endpoint)
    const g = groups.get(cat.key) ?? { cat, total: 0, rows: new Map<string, Row>() }
    g.total += e.count
    const key = label + (sync ? '|sync' : '')
    const r = g.rows.get(key)
    if (r) { r.count += e.count; r.variants++ }
    else g.rows.set(key, { endpoint: e.endpoint, count: e.count, label, variants: 1, sync })
    groups.set(cat.key, g)
  }
  const grouped = Array.from(groups.values())
    .map(g => ({ ...g, rows: Array.from(g.rows.values()).sort((a, b) => b.count - a.count) }))
    .sort((a, b) => b.total - a.total)

  const tableStats = tables ? [
    { label: 'Income statements',    value: (tables.income_annual ?? 0),   sub: `Annual ${(tables.income_annual ?? 0).toLocaleString()}, quarterly ${(tables.income_quarterly ?? 0).toLocaleString()}` },
    { label: 'Balance sheets',       value: (tables.balance_annual ?? 0),  sub: `Annual ${(tables.balance_annual ?? 0).toLocaleString()}, quarterly ${(tables.balance_quarterly ?? 0).toLocaleString()}` },
    { label: 'Cash flow',            value: (tables.cashflow_annual ?? 0), sub: `Annual ${(tables.cashflow_annual ?? 0).toLocaleString()}, quarterly ${(tables.cashflow_quarterly ?? 0).toLocaleString()}` },
    { label: 'Fundamentals',         value: (tables.fundamentals ?? 0),         sub: 'Key metrics per company' },
    { label: 'Profile overview',     value: (tables.profile_overview ?? 0),     sub: 'Company summary' },
    { label: 'Profile detail',       value: (tables.profile_detail ?? 0),       sub: 'Board, auditors, address' },
    { label: 'Shareholders',         value: (tables.shareholders ?? 0),         sub: 'Shareholding pattern' },
    { label: 'Payouts',              value: (tables.payouts ?? 0),              sub: 'Companies with dividends or bonus' },
    { label: 'Insider transactions', value: (tables.insider_transactions ?? 0), sub: 'Director and major-holder trades' },
    { label: 'Announcements',        value: (tables.announcements ?? 0),        sub: 'Companies with filings stored' },
    { label: 'General news',         value: (tables.news_general ?? 0),         sub: 'Articles stored, last 14 days' },
    { label: 'Sector news',          value: (tables.news_sector ?? 0),          sub: 'Sectors with news stored' },
  ] : [
    { label: 'Financial data', value: fsCount, sub: 'Statements and fundamentals' },
    { label: 'Content',        value: scCount, sub: 'Profiles, news, announcements' },
  ]

  // Ring gauge
  const R = 64, C = 2 * Math.PI * R

  const kpis = [
    { label: 'Used today',      value: usage.used.toLocaleString(),      sub: `${perHour.toFixed(0)} per hour on average` },
    { label: 'Remaining',       value: usage.remaining.toLocaleString(), sub: 'Before overage charges' },
    { label: 'Projected today', value: projected.toLocaleString(),       sub: projOver ? 'Over the daily limit' : 'At the current pace', warn: projOver },
    { label: 'Resets in',       value: `${resetHours}h ${resetMins}m`,   sub: 'Rolling 24-hour window' },
  ]

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-tight font-normal text-[var(--text-primary)]`}>API Usage</h1>
          <p className="text-[14px] mt-1 text-[var(--text-secondary)]">
            Capital Stake API, 10,000 requests a day, PKR 10 per extra request
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`inline-flex items-center gap-2 text-[13px] tabular-nums ${offline ? 'text-[#dc2626]' : 'text-[var(--text-secondary)]'}`}>
            <span className={`w-2 h-2 rounded-full ${offline ? 'bg-[#dc2626]' : 'bg-[#16a34a]'}`} aria-hidden />
            {offline ? `Connection lost, retrying in ${countdown}s` : `Live, next refresh in ${countdown}s`}
            {lastFetch && !offline && <span className="text-[var(--text-muted)]">{lastFetch}</span>}
          </span>
          <button onClick={() => fetchData()} disabled={loading} title="Refresh now"
            className={`inline-flex items-center gap-2 h-9 px-3 rounded-lg text-[14px] border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 disabled:opacity-60 ${FOCUS}`}>
            <RefreshCw size={16} strokeWidth={1.5} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </header>

      {/* Budget: gauge + figures */}
      <section className={`${PANEL} p-5 sm:p-6 grid gap-6 lg:grid-cols-[auto_1fr] items-center`}>
        <div className="relative mx-auto w-[168px] h-[168px]">
          <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90" aria-hidden>
            <circle cx="80" cy="80" r={R} fill="none" stroke="var(--bg-border)" strokeWidth="12" />
            <circle cx="80" cy="80" r={R} fill="none" stroke={ringColor} strokeWidth="12" strokeLinecap="round"
              strokeDasharray={`${(Math.max(pct, 0.5) / 100) * C} ${C}`}
              className={`transition-[stroke-dasharray] duration-500 ${EASE}`} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`${FIG} text-[30px] leading-none text-[var(--text-primary)]`}>{usage.used.toLocaleString()}</span>
            <span className="text-[12px] mt-1.5 text-[var(--text-secondary)]">of 10,000 today</span>
            <span className={`${FIG} text-[13px] mt-0.5 text-[var(--text-muted)]`}>{pct.toFixed(1)}%</span>
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Daily Request Budget</h2>
            <span className="inline-flex items-center gap-2 text-[13px] text-[var(--text-primary)]">
              <span className="w-2 h-2 rounded-full" style={{ background: statusDot }} aria-hidden />
              {statusLabel}
            </span>
          </div>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-px rounded-xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
            {kpis.map(k => (
              <div key={k.label} className="bg-[var(--bg-card)] p-4 min-w-0">
                <p className="text-[13px] text-[var(--text-secondary)]">{k.label}</p>
                <p className={`${FIG} text-[24px] leading-tight mt-1 ${k.warn ? 'text-[#dc2626]' : 'text-[var(--text-primary)]'}`}>{k.value}</p>
                <p className="text-[12px] mt-1 truncate text-[var(--text-muted)]">{k.sub}</p>
              </div>
            ))}
          </div>
          {isDanger && (
            <p className="mt-3 text-[13px] px-3 py-2 rounded-lg text-[#dc2626] bg-[#dc2626]/5 border border-[#dc2626]/25 tabular-nums">
              Overage so far: PKR {((usage.used - LIMIT) * 10).toLocaleString()} ({(usage.used - LIMIT).toLocaleString()} extra requests at PKR 10)
            </p>
          )}
        </div>
      </section>

      {/* Category summary */}
      {grouped.length > 0 && (
        <section className={`${PANEL} p-5 sm:p-6`}>
          <div className="flex items-baseline justify-between gap-3 mb-4">
            <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Calls by Category</h2>
            <span className="text-[13px] text-[var(--text-muted)]">Today</span>
          </div>
          <div className="flex h-2.5 rounded-full overflow-hidden gap-px bg-[var(--bg-border)]">
            {grouped.map(g => (
              <div key={g.cat.key} title={`${g.cat.label}: ${g.total}`}
                style={{ width: `${(g.total / Math.max(1, usage.used)) * 100}%`, background: g.cat.color }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 mt-3">
            {grouped.map(g => (
              <span key={g.cat.key} className="inline-flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
                <span className="w-2 h-2 rounded-full" style={{ background: g.cat.color }} aria-hidden />
                {g.cat.label}
                <span className={`${FIG} text-[var(--text-primary)]`}>{g.total.toLocaleString()}</span>
                <span className="tabular-nums text-[var(--text-muted)]">{((g.total / Math.max(1, usage.used)) * 100).toFixed(0)}%</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Endpoint breakdown, grouped */}
      <section className={`${PANEL} overflow-hidden`}>
        <div className="px-5 sm:px-6 pt-5 pb-3">
          <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Endpoint Breakdown</h2>
          <p className="text-[13px] text-[var(--text-secondary)]">Resets with the daily counter</p>
        </div>
        {grouped.length === 0 ? (
          <p className="px-5 py-10 text-center text-[14px] text-[var(--text-muted)]">No API calls recorded yet today</p>
        ) : (
          <div className="overflow-auto max-h-[440px] px-5 sm:px-6 pb-4">
            <table className="w-full min-w-[560px] text-[14px] border-separate border-spacing-0">
              <thead className="sticky top-0 z-10">
                <tr className="text-[12px] text-[var(--text-secondary)]">
                  <th className="text-left font-normal px-3 py-2.5 bg-[var(--bg-hover)] rounded-l-lg">Endpoint</th>
                  <th className="text-right font-normal px-3 py-2.5 bg-[var(--bg-hover)]">Calls</th>
                  <th className="text-left font-normal px-3 py-2.5 bg-[var(--bg-hover)] rounded-r-lg w-[38%]">Share of today</th>
                </tr>
              </thead>
              <tbody>
                {grouped.map(g => (
                  <Fragment key={g.cat.key}>
                    <tr>
                      <td className="px-3 pt-4 pb-2 border-b border-[var(--bg-border)]" colSpan={3}>
                        <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--text-primary)]">
                          <span className="w-2 h-2 rounded-full" style={{ background: g.cat.color }} aria-hidden />
                          {g.cat.label}
                          <span className={`${FIG} font-normal text-[13px] text-[var(--text-muted)]`}>{g.total.toLocaleString()} calls</span>
                        </span>
                      </td>
                    </tr>
                    {g.rows.map(e => {
                      const share = usage.used > 0 ? (e.count / usage.used) * 100 : 0
                      return (
                        <tr key={e.label + (e.sync ? '|sync' : '')} className="hover:bg-[var(--bg-hover)] transition-colors duration-150">
                          <td className="px-3 py-2.5 pl-7 border-b border-[var(--bg-border)]">
                            <span className="font-mono text-[12px] text-[var(--text-primary)]" title={e.endpoint}>{e.label}</span>
                            {e.variants > 1 && (
                              <span className="ml-2 text-[12px] tabular-nums text-[var(--text-muted)]">
                                {e.variants} {e.label.includes('sector') ? 'sectors' : 'symbols'}
                              </span>
                            )}
                            {e.sync && <span className="ml-2 text-[12px] text-[var(--text-secondary)]">Sync</span>}
                          </td>
                          <td className={`${FIG} px-3 py-2.5 text-right border-b border-[var(--bg-border)] text-[var(--text-primary)]`}>{e.count.toLocaleString()}</td>
                          <td className="px-3 py-2.5 border-b border-[var(--bg-border)]">
                            <div className="flex items-center gap-3">
                              <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-[var(--bg-border)]">
                                <div className={`h-full rounded-full transition-[width] duration-500 ${EASE}`} style={{ width: `${Math.max(share, 1)}%`, background: g.cat.color }} />
                              </div>
                              <span className="text-[12px] tabular-nums w-11 text-right text-[var(--text-secondary)]">{share.toFixed(1)}%</span>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Supabase storage */}
      <section>
        <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Stored in Supabase</h2>
        <p className="text-[13px] mb-4 text-[var(--text-secondary)]">Rows served without any API call</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
          {tableStats.map(s => (
            <div key={s.label} className="bg-[var(--bg-card)] p-4 sm:p-5 min-w-0">
              <p className="text-[13px] text-[var(--text-secondary)]">{s.label}</p>
              <p className={`${FIG} text-[26px] leading-tight mt-1 text-[var(--text-primary)]`}>{(Number(s.value) || 0).toLocaleString()}</p>
              <p className="text-[12px] mt-1 text-[var(--text-muted)]">{s.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How the budget is used */}
      <section className={`${PANEL} p-5 sm:p-6`}>
        <h2 className={`${serif.className} text-[22px] mb-4 text-[var(--text-primary)]`}>How Calls Are Scheduled</h2>
        <dl className="grid sm:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-3 text-[13px]">
          {SCHEDULE.map(([what, when]) => (
            <div key={what} className="border-t border-[var(--bg-border)] pt-3">
              <dt className="text-[var(--text-primary)]">{what}</dt>
              <dd className="text-[var(--text-secondary)] mt-0.5">{when}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[12px] mt-4 text-[var(--text-muted)]">This page refreshes every 30 seconds</p>
      </section>
    </div>
  )
}

type Cat = { key: string; label: string; color: string }
const CATS: (Cat & { re: RegExp })[] = [
  { key: 'prices',   label: 'Prices and market',   color: '#FEA500', re: /market\/(tickers|quotes|stocks|quote)/ },
  { key: 'charts',   label: 'Charts',              color: '#5b7fa6', re: /intraday|chart/ },
  { key: 'history',  label: 'Price history',       color: '#7d8f5c', re: /market\/eod/ },   // EOD: one-time back-fill + top-ups (lib/market/priceHistory.ts)
  { key: 'fin',      label: 'Financials',          color: '#4c9a8f', re: /financials|fundamentals/ },
  { key: 'profile',  label: 'Profiles',            color: '#9a7fb0', re: /profile|shareholders/ },
  { key: 'news',     label: 'News and filings',    color: '#8fb3d1', re: /news|announcement/ },
  { key: 'corp',     label: 'Payouts and insider', color: '#b58b6b', re: /payouts|insider/ },
]
const OTHER: Cat = { key: 'other', label: 'Other', color: '#a3a3a3' }

function categorize(endpoint: string): Cat {
  return CATS.find(c => c.re.test(endpoint)) ?? OTHER
}
function cleanEndpoint(e: string) {
  return e.replace(/^GET\s+/, '').replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '').replace(/\s*\[(sync|all)\]\s*$/, '')
}

const SCHEDULE: [string, string][] = [
  ['Prices (tickers, quotes)', 'At most once a minute while PSX is open, none after close'],
  ['General news and announcements', 'Every hour'],
  ['Sector news', 'Every 2 hours, shared by all companies in a sector'],
  ['Financials and fundamentals', 'Daily, overnight'],
  ['Payouts', 'Daily, 2 AM PKT'],
  ['Insider transactions', 'Mon–Fri, 5 PM PKT (1 call)'],
  ['Profiles and shareholders', 'Weekly, Sunday 3–5 AM PKT'],
  ['Company pages', 'Read from Supabase, no call unless data is missing'],
]

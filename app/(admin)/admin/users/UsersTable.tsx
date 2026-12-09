'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, Eye, ChevronLeft, ChevronRight } from 'lucide-react'
import { FIG, PANEL, FOCUS, ACCENT, RAISED, EASE } from '@/lib/ui/editorial'
import RoleSelect       from './RoleSelect'
import DeleteUserButton from './DeleteUserButton'
import { useVisiblePoll } from '@/lib/hooks/useVisiblePoll'

export type AdminUser = {
  id: string; email: string; full_name: string; role: string; is_active: boolean
  last_sign_in: string | null; created_at: string; provider: string
}

const ROLE_FILTERS = ['all', 'user', 'admin', 'superadmin'] as const
type RoleFilter = typeof ROLE_FILTERS[number]

function initials(name: string, email: string) {
  const src = name && name !== '—' ? name : email
  const parts = src.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase()
}
function relative(iso: string | null) {
  if (!iso) return 'Never'
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} hr${h > 1 ? 's' : ''} ago`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d} day${d > 1 ? 's' : ''} ago`
  return new Date(iso).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })
}
const ONLINE_MS = 2 * 60_000, AWAY_MS = 15 * 60_000
type Presence = 'online' | 'away' | 'offline'
function presenceOf(t: number | undefined, now: number): Presence {
  if (!t) return 'offline'
  const d = now - t
  return d <= ONLINE_MS ? 'online' : d <= AWAY_MS ? 'away' : 'offline'
}
const PRESENCE_UI: Record<Presence, { label: string; dot: string; color: string }> = {
  online:  { label: 'Online now', dot: '#16a34a', color: 'text-[#16a34a]' },
  away:    { label: 'Away',       dot: '#b7791f', color: 'text-[var(--text-secondary)]' },
  offline: { label: 'Offline',    dot: 'var(--text-muted)', color: 'text-[var(--text-muted)]' },
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })

const PAGE_SIZE = 100

const SEG_WRAP = 'inline-flex gap-1 p-1 rounded-xl bg-[var(--bg-hover)]'
const seg = (on: boolean) =>
  `inline-flex items-center gap-2 h-8 px-3 rounded-lg text-[13px] transition-colors duration-150 ${EASE} ${FOCUS} ${
    on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}` : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`

export default function UsersTable({ users, viewerRole, viewerId }: {
  users: AdminUser[]; viewerRole: string; viewerId: string
}) {
  const [q, setQ]           = useState('')
  const [roleF, setRoleF]   = useState<RoleFilter>('all')
  const [onlineOnly, setOnlineOnly] = useState(false)
  const [page, setPage]     = useState(1)
  // Any filter change goes back to page 1
  useEffect(() => { setPage(1) }, [q, roleF, onlineOnly])

  // Live presence
  const [seen, setSeen] = useState<Record<string, number>>({})
  const [now,  setNow]  = useState(() => Date.now())
  // Who's online: presence API every 2 min, paused while the tab is hidden
  useVisiblePoll(async () => {
    try {
      const r = await fetch('/api/admin/presence', { cache: 'no-store' })
      if (!r.ok) return
      const j = await r.json()
      setSeen(j.seen ?? {}); setNow(Date.now())
    } catch {}
  }, 120_000)
  // Local clock only (no API call): lets "online" turn into "away" between fetches
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') setNow(Date.now()) }, 30_000)
    return () => clearInterval(t)
  }, [])
  // The admin looking at this page is online, even before their first heartbeat is stored
  const pres = (id: string) => id === viewerId ? 'online' : presenceOf(seen[id], now)
  const onlineCount = users.filter(u => pres(u.id) === 'online').length

  const stats = useMemo(() => {
    const monthAgo = Date.now() - 30 * 86_400_000
    return {
      total:   users.length,
      active:  users.filter(u => u.last_sign_in && new Date(u.last_sign_in).getTime() > monthAgo).length,
      staff:   users.filter(u => u.role === 'admin' || u.role === 'superadmin').length,
      newbies: users.filter(u => new Date(u.created_at).getTime() > monthAgo).length,
      google:  users.filter(u => u.provider === 'google').length,
    }
  }, [users])

  const counts = useMemo(() => {
    const c: Record<RoleFilter, number> = { all: users.length, user: 0, admin: 0, superadmin: 0 }
    for (const u of users) if (u.role in c) c[u.role as RoleFilter]++
    return c
  }, [users])

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return users.filter(u =>
      (roleF === 'all' || u.role === roleF) &&
      (!onlineOnly || pres(u.id) !== 'offline') &&
      (!s || u.full_name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s)))
  }, [users, q, roleF, onlineOnly, seen, now])
  const rowsShown = onlineOnly ? [...shown].sort((a, b) => (seen[b.id] ?? 0) - (seen[a.id] ?? 0)) : shown
  const pages    = Math.max(1, Math.ceil(rowsShown.length / PAGE_SIZE))
  const pageNow  = Math.min(page, pages)
  const pageRows = rowsShown.slice((pageNow - 1) * PAGE_SIZE, pageNow * PAGE_SIZE)
  const first    = rowsShown.length ? (pageNow - 1) * PAGE_SIZE + 1 : 0
  const last     = Math.min(pageNow * PAGE_SIZE, rowsShown.length)
  // Page buttons: first, last, and two either side of the current page
  const pageNums = Array.from({ length: pages }, (_, i) => i + 1)
    .filter(n => n === 1 || n === pages || Math.abs(n - pageNow) <= 2)
  const activeCount = users.filter(u => pres(u.id) !== 'offline').length  // eslint-disable-line react-hooks/exhaustive-deps

  const summary = [
    { label: 'Total users',       value: stats.total,   sub: `${stats.google} via Google, ${stats.total - stats.google} via email` },
    { label: 'Online now',        value: onlineCount,   sub: 'Active in the last 2 minutes', live: true },
    { label: 'Active in 30 days', value: stats.active,  sub: 'Signed in during the last 30 days' },
    { label: 'New in 30 days',    value: stats.newbies, sub: 'Joined in the last 30 days' },
    { label: 'Admins',            value: stats.staff,   sub: 'Admin and superadmin accounts' },
  ]

  return (
    <div className="flex flex-col gap-6">
      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-px rounded-2xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
        {summary.map((s, i) => (
          <div key={s.label} className={`bg-[var(--bg-card)] p-5 min-w-0 ${i === summary.length - 1 ? 'col-span-2 lg:col-span-1' : ''}`}>
            <p className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
              {s.live && <span className="w-2 h-2 rounded-full bg-[#16a34a]" aria-hidden />}
              {s.label}
            </p>
            <p className={`${FIG} text-[28px] leading-tight mt-1 text-[var(--text-primary)]`}>{s.value.toLocaleString()}</p>
            <p className="text-[12px] mt-1.5 truncate text-[var(--text-muted)]">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Table panel */}
      <section className={`${PANEL} overflow-hidden`}>
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className={SEG_WRAP} role="group" aria-label="View">
              {([[false, 'All users', users.length], [true, 'Online now', activeCount]] as const).map(([on, label, n]) => (
                <button key={label} onClick={() => setOnlineOnly(on)} aria-pressed={onlineOnly === on} className={seg(onlineOnly === on)}>
                  {on && <span className="w-2 h-2 rounded-full bg-[#16a34a]" aria-hidden />}
                  {label}
                  <span className="tabular-nums text-[12px] text-[var(--text-muted)]">{n}</span>
                </button>
              ))}
            </div>
            <div className={SEG_WRAP} role="group" aria-label="Role">
              {ROLE_FILTERS.map(r => (
                <button key={r} onClick={() => setRoleF(r)} aria-pressed={roleF === r} className={seg(roleF === r)}>
                  {r === 'all' ? 'All roles' : r[0].toUpperCase() + r.slice(1)}
                  <span className="tabular-nums text-[12px] text-[var(--text-muted)]">{counts[r]}</span>
                </button>
              ))}
            </div>
          </div>
          <label className="relative flex items-center w-full sm:w-72">
            <Search size={16} strokeWidth={1.5} className="absolute left-3 pointer-events-none text-[var(--text-muted)]" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or email" aria-label="Search users"
              className="w-full h-9 pl-9 pr-3 rounded-lg text-[14px] outline-none bg-[var(--bg-hover)] border border-[var(--bg-border)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#FEA500]" />
          </label>
        </div>

        <div className="overflow-x-auto px-4 sm:px-5">
          <table className="w-full min-w-[980px] text-[14px] border-collapse">
            <thead>
              <tr className="bg-[var(--bg-hover)] text-[12px] text-[var(--text-secondary)]">
                {['User', 'Activity', 'Sign-in method', 'Role', 'Status', 'Last sign in', 'Joined', ''].map((h, i, arr) => (
                  <th key={i} className={`text-left font-normal px-3 py-2.5 whitespace-nowrap ${i === 0 ? 'rounded-l-lg' : ''} ${i === arr.length - 1 ? 'rounded-r-lg' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map(u => {
                const isYou = u.id === viewerId
                const p     = pres(u.id)
                const t     = seen[u.id]
                return (
                  <tr key={u.id} className="border-b border-[var(--bg-border)] last:border-b-0 hover:bg-[var(--bg-hover)] transition-colors duration-150">
                    {/* User */}
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="relative w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-medium shrink-0 bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--bg-border)]">
                          {initials(u.full_name, u.email)}
                          {p !== 'offline' && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--bg-card)]"
                              style={{ background: PRESENCE_UI[p].dot }} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium truncate flex items-center gap-2 text-[var(--text-primary)]">
                            {u.full_name}
                            {isYou && <span className={`text-[12px] font-normal ${ACCENT}`}>You</span>}
                          </p>
                          <p className="text-[12px] truncate text-[var(--text-secondary)]">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    {/* Activity */}
                    <td className="px-3 py-3 whitespace-nowrap" title={t ? new Date(t).toLocaleString('en-PK') : 'No activity recorded yet'}>
                      <span className={`inline-flex items-center gap-2 text-[13px] ${PRESENCE_UI[p].color}`}>
                        <span className="w-2 h-2 rounded-full" style={{ background: PRESENCE_UI[p].dot }} />
                        {PRESENCE_UI[p].label}
                      </span>
                      {p !== 'online' && t && (
                        <p className="text-[12px] mt-0.5 text-[var(--text-muted)]">Last active {relative(new Date(t).toISOString())}</p>
                      )}
                    </td>
                    {/* Provider */}
                    <td className="px-3 py-3 text-[13px] text-[var(--text-secondary)]">
                      {u.provider === 'google' ? 'Google' : u.provider === 'facebook' ? 'Facebook' : 'Email'}
                    </td>
                    {/* Role */}
                    <td className="px-3 py-3">
                      <RoleSelect userId={u.id} currentRole={u.role} viewerRole={viewerRole} viewerId={viewerId} />
                    </td>
                    {/* Status */}
                    <td className={`px-3 py-3 text-[13px] ${u.is_active ? 'text-[var(--text-primary)]' : 'text-[#dc2626]'}`}>
                      {u.is_active ? 'Active' : 'Disabled'}
                    </td>
                    {/* Last sign in */}
                    <td className="px-3 py-3 whitespace-nowrap text-[13px] text-[var(--text-primary)]" title={u.last_sign_in ? new Date(u.last_sign_in).toLocaleString('en-PK') : ''}>
                      {relative(u.last_sign_in)}
                    </td>
                    {/* Joined */}
                    <td className="px-3 py-3 whitespace-nowrap text-[13px] tabular-nums text-[var(--text-secondary)]">{fmtDate(u.created_at)}</td>
                    {/* Actions */}
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1">
                      <Link href={`/admin/users/${u.id}`} title="View user details"
                        className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-lg text-[13px] border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition-colors duration-150 ${FOCUS}`}>
                        <Eye size={16} strokeWidth={1.5} /> View
                      </Link>
                      <DeleteUserButton userId={u.id} userEmail={u.email} viewerRole={viewerRole} targetRole={u.role} viewerId={viewerId} />
                      </div>
                    </td>
                  </tr>
                )
              })}
              {shown.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-[14px] text-[var(--text-muted)]">
                  {onlineOnly ? 'Nobody is online right now' : users.length ? 'No users match your search' : 'No users found'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer: count + pages (100 users per page) */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-[var(--bg-border)]">
          <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
            Showing {first.toLocaleString()}–{last.toLocaleString()} of {rowsShown.length.toLocaleString()}
            {rowsShown.length !== users.length && <> (filtered from {users.length.toLocaleString()})</>} users
          </p>
          {pages > 1 && (
            <nav className="flex items-center gap-1" aria-label="Pages">
              <button onClick={() => setPage(pageNow - 1)} disabled={pageNow === 1} aria-label="Previous page"
                className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 disabled:pointer-events-none ${FOCUS}`}>
                <ChevronLeft size={16} strokeWidth={1.5} />
              </button>
              {pageNums.map((n, i) => (
                <span key={n} className="flex items-center gap-1">
                  {i > 0 && n - pageNums[i - 1] > 1 && <span className="px-1 text-[12px] text-[var(--text-muted)]">…</span>}
                  <button onClick={() => setPage(n)} aria-current={n === pageNow ? 'page' : undefined}
                    className={`min-w-[32px] h-8 px-2 rounded-lg text-[13px] tabular-nums transition-colors duration-150 ${FOCUS} ${
                      n === pageNow ? `bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium shadow-[inset_0_0_0_1px_var(--bg-border)]` : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}`}>
                    {n}
                  </button>
                </span>
              ))}
              <button onClick={() => setPage(pageNow + 1)} disabled={pageNow === pages} aria-label="Next page"
                className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 disabled:pointer-events-none ${FOCUS}`}>
                <ChevronRight size={16} strokeWidth={1.5} />
              </button>
            </nav>
          )}
        </div>
      </section>
    </div>
  )
}

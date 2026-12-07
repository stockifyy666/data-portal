import { cookies }            from 'next/headers'
import { redirect }           from 'next/navigation'
import Link                   from 'next/link'
import { createServerClient } from '@supabase/ssr'
import { createServiceClient } from '@/lib/supabase/service'
import { listAllAuthUsers }    from '@/lib/supabase/allUsers'
import { getCSAPIUsage }      from '@/lib/utils/rateLimit'
import { ArrowRight } from 'lucide-react'
import { serif, FIG, PANEL, FOCUS, ACCENT } from '@/lib/ui/editorial'

// Reads the login cookies on every request — never prerender
export const dynamic = 'force-dynamic'

const DAILY_LIMIT = 10_000   // Capital Stake contract: requests per day
const DAY = 86_400_000

function initials(name: string | undefined, email: string) {
  const src = name || email
  const p = src.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean)
  return ((p[0]?.[0] ?? '?') + (p[1]?.[0] ?? '')).toUpperCase()
}
function relative(iso: string | null | undefined) {
  if (!iso) return 'Never'
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} hr${h > 1 ? 's' : ''} ago`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d} day${d > 1 ? 's' : ''} ago`
  return new Date(iso).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })
}
const fmtHours = (s: number) => s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}m`

export default async function AdminDashboardPage() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await supabase.auth.getUser()
  const role = user?.app_metadata?.role as string | undefined
  if (!user || (role !== 'admin' && role !== 'superadmin')) redirect('/dashboard')

  const service = createServiceClient()
  const [allUsers, usage] = await Promise.all([
    listAllAuthUsers(service),     // every page, not just the first 1000
    getCSAPIUsage(),
  ])

  // ── Metrics ────────────────────────────────────────────────────────────────
  const now      = Date.now()
  const today    = new Date(); today.setHours(0, 0, 0, 0)
  const weekAgo  = now - 7 * DAY
  const monthAgo = now - 30 * DAY

  const totalUsers  = allUsers.length
  const joinedToday = allUsers.filter(u => new Date(u.created_at) >= today).length
  const joinedMonth = allUsers.filter(u => new Date(u.created_at).getTime() >= monthAgo).length
  const activeWeek  = allUsers.filter(u => u.last_sign_in_at && new Date(u.last_sign_in_at).getTime() >= weekAgo).length
  const admins      = allUsers.filter(u => u.app_metadata?.role === 'admin' || u.app_metadata?.role === 'superadmin').length
  const google      = allUsers.filter(u => u.app_metadata?.provider === 'google').length
  const emailUsers  = totalUsers - google
  const activePct   = totalUsers ? Math.round((activeWeek / totalUsers) * 100) : 0

  // Signups per day, last 14 days (local dates)
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(today.getTime() - (13 - i) * DAY)
    return { key: d.toDateString(), label: d.toLocaleDateString('en-PK', { day: 'numeric', month: 'short' }), count: 0 }
  })
  const byKey = new Map(days.map(d => [d.key, d]))
  for (const u of allUsers) {
    const k = new Date(u.created_at); k.setHours(0, 0, 0, 0)
    const slot = byKey.get(k.toDateString())
    if (slot) slot.count++
  }
  const maxDay = Math.max(1, ...days.map(d => d.count))
  const signups14 = days.reduce((s, d) => s + d.count, 0)

  // API usage
  const usedPct  = Math.min(100, (usage.used / DAILY_LIMIT) * 100)
  const usageBar = usedPct >= 90 ? 'bg-[#dc2626]' : 'bg-[#FEA500]'
  const topEndpoints = usage.endpoints.slice(0, 4)

  const recent = [...allUsers]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6)

  const stats = [
    { label: 'Total users',      value: totalUsers,  sub: `${joinedMonth} joined in the last 30 days` },
    { label: 'Joined today',     value: joinedToday, sub: `${signups14} in the last 14 days` },
    { label: 'Active this week', value: activeWeek,  sub: `${activePct}% of all users` },
    { label: 'Admins',           value: admins,      sub: 'Admin and superadmin accounts' },
  ]

  const LINK = `inline-flex items-center gap-1 text-[13px] rounded ${ACCENT} hover:underline underline-offset-4 ${FOCUS}`

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-tight font-normal text-[var(--text-primary)]`}>Overview</h1>
          <p className="text-[14px] mt-1 text-[var(--text-secondary)]">Users, sign-ins and data usage across Stockifyy</p>
        </div>
        <p className="text-[13px] text-[var(--text-muted)]">
          {new Date().toLocaleDateString('en-PK', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      </header>

      {/* Key figures */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
        {stats.map(s => (
          <div key={s.label} className="bg-[var(--bg-card)] p-5">
            <p className="text-[13px] text-[var(--text-secondary)]">{s.label}</p>
            <p className={`${FIG} text-[32px] leading-tight mt-1 text-[var(--text-primary)]`}>{s.value.toLocaleString()}</p>
            <p className="text-[12px] mt-2 text-[var(--text-muted)]">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Signups chart + API usage */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* Signups, last 14 days */}
        <section className={`${PANEL} p-5 sm:p-6`}>
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>New signups</h2>
              <p className="text-[13px] text-[var(--text-secondary)]">Last 14 days</p>
            </div>
            <p className={`${FIG} text-[28px] leading-none text-[var(--text-primary)]`}>{signups14}</p>
          </div>
          <div className="flex items-end gap-1.5 h-40">
            {days.map((d, i) => {
              const isToday = i === days.length - 1
              return (
                <div key={d.key} className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0" title={`${d.label}: ${d.count}`}>
                  {d.count > 0 && <span className={`${FIG} text-[11px] text-[var(--text-secondary)]`}>{d.count}</span>}
                  <div
                    className={`w-full rounded-t ${d.count ? (isToday ? 'bg-[#FEA500]' : 'bg-[var(--text-muted)] opacity-35') : 'bg-[var(--bg-border)]'}`}
                    style={{ height: d.count ? `${Math.max(8, (d.count / maxDay) * 100)}%` : 2 }}
                  />
                </div>
              )
            })}
          </div>
          <div className="flex justify-between mt-2 text-[11px] tabular-nums text-[var(--text-muted)]">
            <span>{days[0].label}</span><span>{days[6].label}</span><span>Today</span>
          </div>

          {/* Sign-in method split */}
          <div className="mt-6 pt-5 border-t border-[var(--bg-border)]">
            <div className="flex items-center justify-between text-[13px] mb-2">
              <span className="text-[var(--text-secondary)]">Sign-in method</span>
              <span className="tabular-nums text-[var(--text-muted)]">{totalUsers.toLocaleString()} users</span>
            </div>
            <div className="flex h-2 rounded-full overflow-hidden bg-[var(--bg-border)]">
              {totalUsers > 0 && <>
                <div className="bg-[var(--text-muted)] opacity-50" style={{ width: `${(google / totalUsers) * 100}%` }} />
                <div className="bg-[#FEA500]" style={{ width: `${(emailUsers / totalUsers) * 100}%` }} />
              </>}
            </div>
            <div className="flex gap-5 mt-2.5 text-[13px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[var(--text-muted)] opacity-50" />Google <span className={`${FIG} text-[var(--text-primary)]`}>{google}</span></span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#FEA500]" />Email <span className={`${FIG} text-[var(--text-primary)]`}>{emailUsers}</span></span>
            </div>
          </div>
        </section>

        {/* API usage today */}
        <section className={`${PANEL} p-5 sm:p-6 flex flex-col`}>
          <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Capital Stake API today</h2>
          <p className="text-[13px] text-[var(--text-secondary)]">Resets in {fmtHours(usage.resetIn)}</p>

          <p className="mt-5">
            <span className={`${FIG} text-[36px] leading-none text-[var(--text-primary)]`}>{usage.used.toLocaleString()}</span>
            <span className={`${FIG} text-[15px] ml-1.5 text-[var(--text-muted)]`}>of {DAILY_LIMIT.toLocaleString()}</span>
          </p>
          <div className="h-2 rounded-full overflow-hidden mt-3 bg-[var(--bg-border)]">
            <div className={`h-full rounded-full ${usageBar}`} style={{ width: `${Math.max(usedPct, 1)}%` }} />
          </div>
          <p className="text-[13px] mt-2 tabular-nums text-[var(--text-secondary)]">
            {usedPct.toFixed(1)}% used, <span className="text-[var(--text-primary)]">{usage.remaining.toLocaleString()}</span> requests left
          </p>

          <div className="mt-6 pt-5 flex-1 border-t border-[var(--bg-border)]">
            <p className="text-[13px] mb-3 text-[var(--text-secondary)]">Top endpoints</p>
            {topEndpoints.length ? (
              <ul className="space-y-2">
                {topEndpoints.map(e => (
                  <li key={e.endpoint} className="flex items-center gap-3 text-[13px]">
                    <span className="flex-1 truncate font-mono text-[12px] text-[var(--text-primary)]" title={e.endpoint}>
                      {e.endpoint.replace(/^GET\s+/, '').replace(/^https?:\/\/[^/]+/, '')}
                    </span>
                    <span className={`${FIG} text-[var(--text-secondary)]`}>{e.count.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-[var(--text-muted)]">No API calls yet today</p>
            )}
          </div>
          <Link href="/admin/api-usage" className={`mt-5 self-start ${LINK}`}>
            Full usage report <ArrowRight size={16} strokeWidth={1.5} />
          </Link>
        </section>
      </div>

      {/* Recent signups */}
      <section className={`${PANEL} overflow-hidden`}>
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 pb-3">
          <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Recent signups</h2>
          <Link href="/admin/users" className={LINK}>
            Manage users <ArrowRight size={16} strokeWidth={1.5} />
          </Link>
        </div>
        <ul>
          {recent.map(u => {
            const r = (u.app_metadata?.role as string) ?? 'user'
            const name = (u.user_metadata?.full_name || u.user_metadata?.name) as string | undefined
            return (
              <li key={u.id} className="flex items-center gap-3 px-5 sm:px-6 py-3 border-t border-[var(--bg-border)]">
                <span className="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-medium shrink-0 bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--bg-border)]">
                  {initials(name, u.email ?? '?')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium truncate text-[var(--text-primary)]">{name || u.email}</p>
                  <p className="text-[12px] truncate text-[var(--text-secondary)]">{u.email}</p>
                </div>
                <span className="hidden sm:inline text-[13px] w-16 text-[var(--text-muted)]">
                  {u.app_metadata?.provider === 'google' ? 'Google' : 'Email'}
                </span>
                <RoleLabel role={r} />
                <p className="hidden md:block w-28 shrink-0 text-right text-[13px] text-[var(--text-secondary)]">{relative(u.created_at)}</p>
              </li>
            )
          })}
          {recent.length === 0 && (
            <li className="px-5 py-10 text-center text-[14px] border-t border-[var(--bg-border)] text-[var(--text-muted)]">No users yet</li>
          )}
        </ul>
      </section>
    </div>
  )
}

function RoleLabel({ role }: { role: string }) {
  const tone = role === 'superadmin' ? ACCENT : role === 'admin' ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
  return <span className={`w-24 shrink-0 text-right text-[13px] capitalize ${tone}`}>{role}</span>
}

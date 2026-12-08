import { cookies }            from 'next/headers'
import { redirect }           from 'next/navigation'
import { createServerClient } from '@supabase/ssr'
import { Check, X } from 'lucide-react'
import { serif, PANEL, ACCENT } from '@/lib/ui/editorial'
import { isPSXOpen } from '@/lib/utils/marketHours'

export const dynamic = 'force-dynamic'

type Row = { label: string; value: string; hint?: string }

const SECTIONS: { title: string; rows: Row[] }[] = [
  {
    title: 'Platform',
    rows: [
      { label: 'Platform name', value: 'Stockifyy' },
      { label: 'Exchange',      value: 'Pakistan Stock Exchange (PSX)' },
      { label: 'Trading hours', value: 'Mon–Fri 9:30 AM – 3:30 PM PKT', hint: 'Friday break 12:00 – 2:30 PM' },
      { label: 'Data provider', value: 'Capital Stake (UAT API)' },
    ],
  },
  {
    title: 'Data Contract Limits',
    rows: [
      { label: 'Daily request limit', value: '10,000 requests / day' },
      { label: 'Overage charge',      value: 'PKR 10 per extra request' },
      { label: 'Rate limit',          value: '5 requests / second', hint: 'Syncs run at 4 / second' },
      { label: 'Live connections',    value: 'Max 3 WebSockets' },
      { label: 'Usage terms',         value: 'Attribution required, no export, no AI training' },
    ],
  },
  {
    title: 'Refresh Schedule',
    rows: [
      { label: 'Prices, tickers, indices', value: 'Every 1 min while open', hint: 'No calls after close, last prices held' },
      { label: 'General news and announcements', value: 'Every hour' },
      { label: 'Sector news',               value: 'Every 2 hours', hint: 'Company news filtered from sector feeds' },
      { label: 'Financials and fundamentals', value: 'Daily, 12:05 – 1:50 AM PKT' },
      { label: 'Profiles and shareholders',   value: 'Weekly, Sunday 2:05 – 3:50 AM PKT' },
    ],
  },
  {
    title: 'Storage and Caching',
    rows: [
      { label: 'Live prices',           value: 'Upstash Redis', hint: '60 s while open, until next open after close' },
      { label: 'Financials',            value: 'Supabase, kept 24 h' },
      { label: 'Profiles, shareholders', value: 'Supabase, kept 7 days' },
      { label: 'News, announcements',   value: 'Supabase, refreshed by sync' },
    ],
  },
  {
    title: 'Authentication',
    rows: [
      { label: 'Provider',   value: 'Supabase Auth' },
      { label: 'Sign-in methods', value: 'Email, Google, Facebook', hint: 'Facebook must be enabled in Supabase' },
      { label: 'Roles',      value: 'User, admin, superadmin' },
      { label: 'Database access', value: 'Row-level security on all tables' },
    ],
  },
  {
    title: 'Infrastructure',
    rows: [
      { label: 'Hosting',   value: 'Vercel (Pro)' },
      { label: 'Framework', value: 'Next.js 14, App Router' },
      { label: 'Scheduled jobs', value: 'Vercel Cron, 4 sync jobs' },
    ],
  },
]

// Required production configuration. Only presence is checked — values are never shown.
const ENV_CHECKS: { key: string; label: string }[] = [
  { key: 'NEXT_PUBLIC_SUPABASE_URL',         label: 'Supabase URL' },
  { key: 'NEXT_PUBLIC_SUPABASE_ANON_KEY',    label: 'Supabase public key' },
  { key: 'SUPABASE_SERVICE_ROLE_KEY',        label: 'Supabase server key' },
  { key: 'CAPITAL_STAKE_BEARER_TOKEN',       label: 'Capital Stake API token' },
  { key: 'CAPITAL_STAKE_UAT_URL',            label: 'Capital Stake API URL' },
  { key: 'UPSTASH_REDIS_REST_URL',           label: 'Redis URL' },
  { key: 'UPSTASH_REDIS_REST_TOKEN',         label: 'Redis token' },
  { key: 'CRON_SECRET',                      label: 'Cron secret (sync jobs)' },
  { key: 'NEXT_PUBLIC_APP_URL',              label: 'Public site URL' },
]

export default async function AdminSettingsPage() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await supabase.auth.getUser()
  const role = user?.app_metadata?.role as string | undefined
  if (!user || (role !== 'admin' && role !== 'superadmin')) redirect('/dashboard')

  const env = ENV_CHECKS.map(c => ({ ...c, ok: !!process.env[c.key]?.trim() }))
  const envOk = env.filter(e => e.ok).length
  const allOk = envOk === env.length
  const open  = isPSXOpen()
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? ''
  const localUrl = /localhost|127\.0\.0\.1/.test(appUrl)

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-tight font-normal text-[var(--text-primary)]`}>Settings</h1>
          <p className="text-[14px] mt-1 text-[var(--text-secondary)]">Platform configuration, data rules and system health</p>
        </div>
        <span className="inline-flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
          <span className={`w-2 h-2 rounded-full ${open ? 'bg-[#16a34a]' : 'bg-[var(--text-muted)]'}`} aria-hidden />
          PSX market {open ? 'open' : 'closed'}
        </span>
      </header>

      {/* Top row: account + configuration health */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        {/* Signed-in admin */}
        <section className={`${PANEL} p-5 sm:p-6 flex flex-col`}>
          <h2 className={`${serif.className} text-[22px] mb-4 text-[var(--text-primary)]`}>Your Account</h2>
          <div className="flex items-center gap-3 mb-4">
            <span className="w-12 h-12 rounded-full flex items-center justify-center text-[14px] font-medium shrink-0 bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--bg-border)]">
              {(user.email ?? '?').slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-medium truncate text-[var(--text-primary)]">
                {(user.user_metadata?.full_name as string) || user.email}
              </p>
              <p className="text-[13px] truncate text-[var(--text-secondary)]">{user.email}</p>
              <p className={`text-[13px] mt-0.5 capitalize ${role === 'superadmin' ? ACCENT : 'text-[var(--text-primary)]'}`}>{role}</p>
            </div>
          </div>
          <p className="text-[13px] mt-auto pt-4 border-t border-[var(--bg-border)] text-[var(--text-secondary)]">
            Last signed in {user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString('en-PK', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' }) : '—'}
          </p>
        </section>

        {/* Configuration health */}
        <section className={`${PANEL} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
            <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Configuration Health</h2>
            <span className={`inline-flex items-center gap-2 text-[13px] tabular-nums ${allOk ? 'text-[var(--text-primary)]' : 'text-[#dc2626]'}`}>
              <span className={`w-2 h-2 rounded-full ${allOk ? 'bg-[#16a34a]' : 'bg-[#dc2626]'}`} aria-hidden />
              {envOk} of {env.length} set
            </span>
          </div>
          <ul className="grid sm:grid-cols-2 gap-x-8">
            {env.map(e => (
              <li key={e.key} className="flex items-center gap-2.5 py-2 border-t border-[var(--bg-border)] text-[14px] min-w-0">
                {e.ok
                  ? <Check size={16} strokeWidth={1.5} className="shrink-0 text-[#16a34a]" aria-label="Set" />
                  : <X size={16} strokeWidth={1.5} className="shrink-0 text-[#dc2626]" aria-label="Missing" />}
                <span className={`truncate ${e.ok ? 'text-[var(--text-primary)]' : 'text-[#dc2626]'}`} title={e.key}>{e.label}</span>
              </li>
            ))}
          </ul>
          {localUrl && (
            <p className="text-[13px] mt-3 text-[#b7791f]">
              Public site URL points to localhost. Set it to your live domain in production
            </p>
          )}
          <p className="text-[12px] mt-3 text-[var(--text-muted)]">
            Only checks that each variable is present. Values are never displayed
          </p>
        </section>
      </div>

      {/* Info sections */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SECTIONS.map(sec => (
          <section key={sec.title} className={`${PANEL} p-5`}>
            <h2 className={`${serif.className} text-[20px] mb-2 text-[var(--text-primary)]`}>{sec.title}</h2>
            <dl>
              {sec.rows.map(r => (
                <div key={r.label} className="py-2.5 border-t border-[var(--bg-border)] first:border-t-0">
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-[13px] shrink-0 text-[var(--text-secondary)]">{r.label}</dt>
                    <dd className="text-[13px] text-right text-[var(--text-primary)]">{r.value}</dd>
                  </div>
                  {r.hint && <p className="text-[12px] text-right mt-0.5 text-[var(--text-muted)]">{r.hint}</p>}
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  )
}

import Link                   from 'next/link'
import { cookies }            from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { createServerClient } from '@supabase/ssr'
import { ArrowLeft }          from 'lucide-react'
import { createServiceClient } from '@/lib/supabase/service'
import { getAllQuotes }      from '@/lib/market/quotes'
import { serif, FIG, PANEL, FOCUS } from '@/lib/ui/editorial'
import ResetPortfolioButton from '../ResetPortfolioButton'

// One user, everything we hold about them: account, portfolio (holdings, cash, sales,
// splits, dividends), watchlists and feedback. Admin only; read with the service role.
export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const UP = '#16a34a', DOWN = '#dc2626'

// Short figure: Rs 24.51K · Rs 10.00B
function short(n: number) {
  const a = Math.abs(n)
  for (const [v, u] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const) if (a >= v) return `${(n / v).toFixed(2)}${u}`
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
}
const rsShort  = (n: number) => `Rs ${short(n)}`
const sgnShort = (n: number) => `${n >= 0 ? '+' : '−'} ${rsShort(Math.abs(n))}`

/** Short figure; hovering (or keyboard focus) shows the full amount in a small card */
function Amount({ short: s, full, label, right }: { short: string; full: string; label: string; right?: boolean }) {
  if (s === full) return <>{s}</>
  return (
    <span tabIndex={0} aria-label={`${label}: ${full}`}
      className="relative inline-block max-w-full cursor-default rounded outline-none group/amt focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEA500]">
      {s}
      <span role="tooltip"
        className={`pointer-events-none absolute ${right ? 'right-0' : 'left-0'} top-full mt-2 z-30 whitespace-nowrap rounded-lg px-3 py-2 text-left
          border border-[var(--bg-border)] bg-[var(--bg-card)] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.25)]
          opacity-0 -translate-y-1 transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]
          group-hover/amt:opacity-100 group-hover/amt:translate-y-0 group-focus-visible/amt:opacity-100 group-focus-visible/amt:translate-y-0`}>
        <span className="block text-[12px] font-normal text-[var(--text-secondary)]">{label}</span>
        <span className="block text-[14px] font-medium tabular-nums text-[var(--text-primary)] mt-0.5">{full}</span>
      </span>
    </span>
  )
}
const amt  = (n: number, label: string, right?: boolean) => <Amount short={rsShort(n)} full={rs(n)} label={label} right={right} />
const samt = (n: number, label: string, right?: boolean) => <Amount short={sgnShort(n)} full={sgn(n)} label={label} right={right} />

const rs   = (n: number) => `Rs ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const sgn  = (n: number) => `${n >= 0 ? '+' : '−'} ${rs(Math.abs(n))}`
const qty  = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 })
const day  = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString('en-PK', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never'

const CASH_LABEL: Record<string, string> = {
  DEPOSIT: 'Deposit', WITHDRAW: 'Withdrawal', BUY: 'Buy', SELL: 'Sale', DIVIDEND: 'Dividend', EDIT: 'Holding edit',
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className={PANEL}>
      <header className="px-5 sm:px-6 pt-5 pb-4 border-b border-[var(--bg-border)]">
        <h2 className={`${serif.className} text-[22px] leading-tight font-normal text-[var(--text-primary)]`}>{title}</h2>
        {sub && <p className="text-[13px] mt-1 text-[var(--text-secondary)]">{sub}</p>}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">{children}</p>
}

/** Simple table: first column left, the rest right-aligned unless listed in `left` */
function Table({ head, rows, left = [0] }: { head: string[]; rows: React.ReactNode[][]; left?: number[] }) {
  return (
    <div className="overflow-x-auto lg:overflow-visible">
      <table className="w-full min-w-[640px] text-[13px] border-collapse">
        <thead>
          <tr className="bg-[var(--bg-hover)] text-[12px] text-[var(--text-secondary)]">
            {head.map((h, i) => (
              <th key={h} className={`font-normal px-3 py-2.5 whitespace-nowrap first:rounded-l-lg last:rounded-r-lg ${left.includes(i) ? 'text-left' : 'text-right'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-[var(--bg-border)] last:border-b-0">
              {r.map((c, ci) => (
                <td key={ci} className={`px-3 py-2.5 whitespace-nowrap tabular-nums ${left.includes(ci) ? 'text-left' : 'text-right'} ${ci === 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  // Admins only
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user: viewer } } = await supabase.auth.getUser()
  const viewerRole = viewer?.app_metadata?.role as string | undefined
  if (!viewer || (viewerRole !== 'admin' && viewerRole !== 'superadmin')) redirect('/dashboard')

  const { id } = await params
  if (!UUID_RE.test(id)) notFound()

  const service = createServiceClient()
  const { data: authData } = await service.auth.admin.getUserById(id)
  const u = authData?.user
  if (!u) notFound()

  const [profileRes, portfoliosRes, watchRes, feedbackRes, quotes] = await Promise.all([
    service.from('profiles').select('full_name, username, phone, role, is_active, created_at, updated_at').eq('id', id).maybeSingle(),
    service.from('portfolios').select('id, name, created_at').eq('user_id', id),
    service.from('watchlists').select('id, name, is_default, created_at, watchlist_items(symbol, added_at)').eq('user_id', id),
    service.from('feedback').select('id, category, status, created_at', { count: 'exact' }).eq('user_id', id).order('created_at', { ascending: false }).limit(5),
    // Latest prices from the shared cache (the same one every market page uses)
    getAllQuotes().catch(() => null),
  ])
  const profile = profileRes.data as any
  const pfIds = ((portfoliosRes.data ?? []) as { id: string }[]).map(p => p.id)

  // Portfolio tables (empty lists when the user never opened Portfolio)
  const none = { data: [] as any[] }
  const [holdingsRes, cashRes, salesRes, eventsRes] = pfIds.length ? await Promise.all([
    service.from('portfolio_holdings').select('id, symbol, quantity, avg_buy_price, updated_at').in('portfolio_id', pfIds).order('symbol'),
    service.from('portfolio_cash').select('id, type, amount, symbol, entry_date, created_at').in('portfolio_id', pfIds).order('created_at', { ascending: false }),
    service.from('portfolio_transactions').select('id, symbol, quantity, price, buy_price, commission, transaction_date').in('portfolio_id', pfIds).eq('type', 'SELL').order('transaction_date', { ascending: false }),
    service.from('portfolio_events').select('id, type, symbol, event_date, ratio_old, ratio_new, per_share, shares, net, external').in('portfolio_id', pfIds).in('type', ['SPLIT', 'DIVIDEND']).order('event_date', { ascending: false }),
  ]) : [none, none, none, none]

  const price = new Map((quotes ?? []).map(q => [q.symbol, Number(q.close) || 0]))
  const holdings = (holdingsRes.data ?? []).map((h: any) => {
    const q = Number(h.quantity), avg = Number(h.avg_buy_price), ltp = price.get(h.symbol) ?? 0
    const cost = q * avg, value = ltp > 0 ? q * ltp : null
    return { ...h, q, avg, ltp, cost, value, pnl: value != null ? value - cost : null }
  })
  const cash     = (cashRes.data ?? []).map((c: any) => ({ ...c, amount: Number(c.amount) }))
  const sales    = salesRes.data ?? []
  const events   = eventsRes.data ?? []
  const watch    = (watchRes.data ?? []) as { id: string; name: string; is_default: boolean; watchlist_items: { symbol: string; added_at: string }[] }[]

  // Running balance for the cash list (stored newest first)
  let run = 0
  const balAfter = new Map<string, number>()
  for (const c of [...cash].reverse()) { run += c.amount; balAfter.set(c.id, run) }

  const sum = (...t: string[]) => cash.filter(c => t.includes(c.type)).reduce((a, c) => a + c.amount, 0)
  const balance   = run
  const invested  = holdings.reduce((a, h) => a + h.cost, 0)
  const priced    = holdings.every(h => h.value != null)
  const mktValue  = holdings.reduce((a, h) => a + (h.value ?? 0), 0)
  const realized  = sales.reduce((a: number, t: any) => a + Number(t.quantity) * (Number(t.price) - Number(t.buy_price ?? t.price)) - Number(t.commission ?? 0), 0)
  const watchCount = watch.reduce((a, w) => a + (w.watchlist_items?.length ?? 0), 0)

  const name     = profile?.full_name || u.user_metadata?.full_name || u.user_metadata?.name || u.email || 'User'
  const role     = (u.app_metadata?.role as string) || profile?.role || 'user'
  const active   = profile?.is_active ?? true
  const provider = (u.app_metadata?.provider as string) ?? 'email'

  const stats: { label: string; value: React.ReactNode; sub: React.ReactNode; color?: string }[] = [
    { label: 'Cash balance',  value: amt(balance, 'Cash balance'),  sub: `${cash.length} cash record${cash.length === 1 ? '' : 's'}` },
    { label: 'Invested',      value: amt(invested, 'Invested'), sub: `${holdings.length} holding${holdings.length === 1 ? '' : 's'}` },
    { label: 'Market value',  value: holdings.length && priced ? amt(mktValue, 'Market value') : '—', sub: holdings.length && priced ? 'At the latest cached prices' : 'Prices not available' },
    { label: 'Unrealised P&L', value: holdings.length && priced ? samt(mktValue - invested, 'Unrealised P&L') : '—', sub: 'Open holdings', color: holdings.length && priced ? (mktValue >= invested ? UP : DOWN) : undefined },
    { label: 'Realised P&L',  value: sales.length ? samt(realized, 'Realised P&L') : '—', sub: `${sales.length} sale${sales.length === 1 ? '' : 's'}`, color: sales.length ? (realized >= 0 ? UP : DOWN) : undefined },
    { label: 'Deposited',     value: amt(sum('DEPOSIT'), 'Deposited'), sub: <>Withdrawn {amt(Math.abs(sum('WITHDRAW')), 'Withdrawn')}</> },
  ]

  const account: [string, React.ReactNode][] = [
    ['Email',            u.email ?? '—'],
    ['Email confirmed',  u.email_confirmed_at ? `Yes, ${day(u.email_confirmed_at)}` : 'No'],
    ['Sign-in method',   provider === 'google' ? 'Google' : provider === 'facebook' ? 'Facebook' : 'Email'],
    ['Username',         profile?.username || '—'],
    ['Phone',            profile?.phone || u.phone || '—'],
    ['Joined',           when(u.created_at)],
    ['Last sign in',     when(u.last_sign_in_at)],
    ['Feedback sent',    String(feedbackRes.count ?? 0)],
    ['User ID',          <span key="id" className="font-mono text-[12px] break-all">{u.id}</span>],
  ]

  const initials = String(name).replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w: string) => w[0]).join('').toUpperCase() || '?'

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/users" className={`inline-flex items-center gap-1.5 w-fit text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded ${FOCUS}`}>
        <ArrowLeft size={16} strokeWidth={1.5} /> All users
      </Link>

      {/* Header */}
      <header className="flex flex-wrap items-center gap-4">
        <span className="w-14 h-14 rounded-full flex items-center justify-center text-[16px] font-medium shrink-0 bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--bg-border)]">{initials}</span>
        <div className="min-w-0">
          <h1 className={`${serif.className} text-[32px] sm:text-[36px] leading-tight font-normal text-[var(--text-primary)] truncate`}>{name}</h1>
          <p className="text-[14px] mt-0.5 text-[var(--text-secondary)] flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{u.email}</span>
            <span className="capitalize">{role}</span>
            <span style={{ color: active ? 'var(--text-primary)' : DOWN }}>{active ? 'Active' : 'Disabled'}</span>
          </p>
        </div>
        {/* Only when there is a portfolio; admins can't wipe a superadmin's */}
        {pfIds.length > 0 && (role !== 'superadmin' || viewerRole === 'superadmin' || viewer.id === u.id) && (
          <div className="ml-auto"><ResetPortfolioButton userId={u.id} userEmail={u.email ?? name} /></div>
        )}
      </header>

      {/* Figures */}
      <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-px rounded-2xl border border-[var(--bg-border)] bg-[var(--bg-border)] [&>*:first-child]:rounded-tl-2xl [&>*:last-child]:rounded-br-2xl">
        {stats.map(s => (
          <div key={s.label} className="bg-[var(--bg-card)] p-5 min-w-0">
            <p className="text-[13px] text-[var(--text-secondary)]">{s.label}</p>
            <p className={`${FIG} text-[24px] leading-tight mt-1 whitespace-nowrap`} style={{ color: s.color ?? 'var(--text-primary)' }}>{s.value}</p>
            <p className="text-[12px] mt-1.5 text-[var(--text-muted)]">{s.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Account */}
        <Section title="Account">
          <dl className="divide-y divide-[var(--bg-border)]">
            {account.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5 text-[13px]">
                <dt className="text-[var(--text-secondary)] shrink-0">{k}</dt>
                <dd className="text-right text-[var(--text-primary)] min-w-0 break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </Section>

        {/* Holdings */}
        <div className="xl:col-span-2">
          <Section title="Holdings" sub={holdings.length ? `${holdings.length} stock${holdings.length === 1 ? '' : 's'} · invested ${rsShort(invested)}` : 'Portfolio'}>
            {holdings.length === 0 ? <Empty>{pfIds.length ? 'No holdings right now' : 'This user has not used Portfolio yet'}</Empty> : (
              <Table head={['Symbol', 'Qty', 'Avg price', 'Invested', 'Price', 'Market value', 'P&L', 'Added']} left={[0, 7]}
                rows={holdings.map(h => [
                  <span key="s" className="font-medium">{h.symbol}</span>, qty(h.q), h.avg.toFixed(2), amt(h.cost, 'Invested', true),
                  h.ltp > 0 ? h.ltp.toFixed(2) : '—', h.value != null ? amt(h.value, 'Market value', true) : '—',
                  h.pnl != null ? <span key="p" style={{ color: h.pnl >= 0 ? UP : DOWN }}>{samt(h.pnl, 'P&L', true)}</span> : '—',
                  day(h.updated_at),
                ])} />
            )}
          </Section>
        </div>
      </div>

      {/* Cash: deposits, withdrawals and every other cash move */}
      <Section title="Cash Activity" sub={`Deposits and withdrawals, plus buys, sales and dividends · balance ${rsShort(balance)}`}>
        {cash.length === 0 ? <Empty>No cash activity</Empty> : (
          <Table head={['Date', 'Type', 'Stock', 'Amount', 'Balance after']} left={[0, 1, 2]}
            rows={cash.map(c => [
              when(c.entry_date), CASH_LABEL[c.type] ?? c.type, c.symbol ?? '—',
              <span key="a" style={{ color: c.amount >= 0 ? UP : DOWN }}>{samt(c.amount, CASH_LABEL[c.type] ?? 'Amount', true)}</span>,
              amt(balAfter.get(c.id) ?? 0, 'Balance after', true),
            ])} />
        )}
      </Section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Sales */}
        <Section title="Sales" sub={sales.length ? `Realised P&L ${sgnShort(realized)}` : undefined}>
          {sales.length === 0 ? <Empty>No sales</Empty> : (
            <Table head={['Date', 'Symbol', 'Qty', 'Buy', 'Sell', 'P&L']} left={[0, 1]}
              rows={sales.map((t: any) => {
                const p = Number(t.quantity) * (Number(t.price) - Number(t.buy_price ?? t.price)) - Number(t.commission ?? 0)
                return [day(t.transaction_date), <span key="s" className="font-medium text-[var(--text-primary)]">{t.symbol}</span>, qty(Number(t.quantity)),
                  Number(t.buy_price ?? 0).toFixed(2), Number(t.price).toFixed(2),
                  <span key="p" style={{ color: p >= 0 ? UP : DOWN }}>{samt(p, 'Realised P&L', true)}</span>]
              })} />
          )}
        </Section>

        {/* Splits and dividends */}
        <Section title="Splits and Dividends">
          {events.length === 0 ? <Empty>No splits or dividends</Empty> : (
            <Table head={['Date', 'Type', 'Symbol', 'Detail']} left={[0, 1, 2]}
              rows={events.map((e: any) => [
                day(e.event_date), e.type === 'SPLIT' ? 'Split' : 'Dividend',
                <span key="s" className="font-medium text-[var(--text-primary)]">{e.symbol}{e.external ? <span className="ml-1.5 text-[11px] font-normal text-[var(--text-muted)]">not held</span> : null}</span>,
                e.type === 'SPLIT' ? `${Number(e.ratio_old)} : ${Number(e.ratio_new)}` : `Rs ${Number(e.per_share).toFixed(2)} × ${qty(Number(e.shares))} · net ${rsShort(Number(e.net))}`,
              ])} />
          )}
        </Section>
      </div>

      {/* Watchlists */}
      <Section title="Watchlist" sub={`${watchCount} stock${watchCount === 1 ? '' : 's'}${watch.length > 1 ? ` in ${watch.length} lists` : ''}`}>
        {watchCount === 0 ? <Empty>No stocks in the watchlist</Empty> : (
          <div className="space-y-4">
            {watch.filter(w => w.watchlist_items?.length).map(w => (
              <div key={w.id}>
                {watch.length > 1 && <p className="text-[13px] font-medium mb-2 text-[var(--text-primary)]">{w.name}</p>}
                <div className="flex flex-wrap gap-2">
                  {[...w.watchlist_items].sort((a, b) => a.symbol.localeCompare(b.symbol)).map(it => (
                    <Link key={it.symbol} href={`/stocks/${it.symbol}`} title={`Added ${day(it.added_at)}`}
                      className={`h-8 px-3 inline-flex items-center rounded-lg text-[13px] font-medium border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}>
                      {it.symbol}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}

// Upcoming board meetings, general meetings and payouts — built from data we
// already store in Supabase (no Capital Stake calls):
//   announcements      (symbol, data[])  → item.meeting  /  item.payouts
//   company_profiles   (kind 'payouts')  → item.payouts
// The announcements table is large (~45k items), so it's read in parallel pages and
// the finished list is cached in Redis for 30 min (announcements sync every 15 min in market hours).
//
//   GET /api/market/upcoming → { meetings: Meeting[], payouts: Payout[], asOf }

import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { withCache, cacheGet, cacheSet, CACHE_KEYS } from '@/lib/redis/cache'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Raw = {
  id?: string; title?: string; form_type?: string; date?: string
  docs?: string[] | null; pdf?: string
  meeting?: { date?: string; time?: string; agenda?: string; location?: string; revised_date?: string | null; revised_time?: string | null; accounts_ended?: string | null } | null
  payouts?: Record<string, number | string | null> | null
}

export type MeetingKind = 'board' | 'general' | 'briefing'
export type Meeting = {
  id: string; symbol: string; name: string
  kind: MeetingKind; type: string            // 'Board Meeting — Financial results', 'AGM', ...
  date: string; time: string; place: string; agenda: string
  title: string; doc: string | null
}
export type Payout = {
  id: string; symbol: string; name: string; title: string
  dividend: number; bonus: number; right: number; rightPrice: number
  split: string | null; exDate: string | null
  bookFrom: string | null; bookTo: string | null; entitlement: string | null
  price: number; doc: string | null
}

const ISO = /^\d{4}-\d{2}-\d{2}$/
const PAGE = 40
const PAGES = 16          // up to 640 symbols

const todayPKT = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)
const plusDays = (d: string, n: number) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) }
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0)
const docUrl = (r: Raw) => (r.docs?.[0] ? `/api/proxy/pdf?file=${encodeURIComponent(r.docs[0])}` : null)

function meetingKind(r: Raw): { kind: MeetingKind; type: string } | null {
  const f = (r.form_type ?? '').toUpperCase(), t = (r.title ?? '').toLowerCase()
  if (f.startsWith('BMOTFR') || /other than financial/.test(t)) return { kind: 'board', type: 'Board Meeting — Other business' }
  if (f.startsWith('BM')    || /board meeting/.test(t))        return { kind: 'board', type: 'Board Meeting — Financial results' }
  if (f.startsWith('NAGM')  || /annual general meeting/.test(t)) return { kind: 'general', type: 'Annual General Meeting' }
  if (f.startsWith('NEGM')  || /extra ?ordinary general meeting/.test(t)) return { kind: 'general', type: 'Extraordinary General Meeting' }
  if (/corporate briefing/.test(t)) return { kind: 'briefing', type: 'Corporate Briefing Session' }
  return null   // e.g. financial results carrying an old meeting date
}

async function build() {
  const sb    = createServiceClient()
  const today = todayPKT()
  const limit = plusDays(today, 400)    // ignore obviously wrong far-future dates in the feed

  // Names + prices for display / yield (already cached in Redis by the quotes APIs)
  const stocks = (await cacheGet<{ symbol: string; name?: string; ldcp?: number }[]>(CACHE_KEYS.allStocks())) ?? []
  const nameOf  = new Map(stocks.map(s => [s.symbol, s.name ?? s.symbol]))
  const priceOf = new Map(stocks.map(s => [s.symbol, s.ldcp ?? 0]))

  // Fast path: database function (migration 012) returns only items with an upcoming date.
  // Fallback (function not installed yet): read every row in parallel pages (~35 s).
  type Row = { symbol: string; data: Raw[] | null }
  let pages: Row[][]
  let payoutRows: Row[] | null
  const rpc = await sb.rpc('upcoming_announcement_items', { p_from: today, p_to: limit })
  if (!rpc.error && Array.isArray(rpc.data)) {
    const items = rpc.data as { source: string; symbol: string; item: Raw }[]
    pages      = [items.filter(i => i.source === 'announcements').map(i => ({ symbol: i.symbol, data: [i.item] }))]
    payoutRows = items.filter(i => i.source === 'payouts').map(i => ({ symbol: i.symbol, data: [i.item] }))
  } else {
    console.warn('[upcoming] RPC unavailable, falling back to full scan:', rpc.error?.message)
    pages = await Promise.all(Array.from({ length: PAGES }, (_, i) =>
      sb.from('announcements').select('symbol,data').range(i * PAGE, i * PAGE + PAGE - 1)
        .then(({ data }) => (data ?? []) as Row[])))
    payoutRows = ((await sb.from('company_profiles').select('symbol,data').eq('kind', 'payouts')).data ?? []) as Row[]
  }

  const meetings = new Map<string, Meeting>()
  const payouts  = new Map<string, Payout>()

  const addPayout = (symbol: string, r: Raw) => {
    const p = r.payouts; if (!p) return
    const dividend = num(p.dividend), bonus = num(p.bonus), right = num(p.right_issue)
    const sN = num(p.split_num), sD = num(p.split_den), rN = num(p.rsplit_num), rD = num(p.rsplit_den)
    const split = sN && sD ? `${sN}:${sD} split` : rN && rD ? `${rN}:${rD} reverse split` : null
    if (!(dividend > 0 || bonus > 0 || right > 0 || split)) return          // EGM book closures etc. — not a payout
    const ex = ISO.test(String(p.ex_date ?? '')) ? String(p.ex_date) : null
    const bTo = ISO.test(String(p.book_closure_to ?? '')) ? String(p.book_closure_to) : null
    const key = ex ?? bTo
    if (!key || key < today || key > limit) return
    const id = `${symbol}:${r.id ?? key}`
    if (payouts.has(id)) return
    payouts.set(id, {
      id, symbol, name: nameOf.get(symbol) ?? symbol, title: r.title ?? '',
      dividend, bonus, right, rightPrice: num(p.right_price), split, exDate: ex,
      bookFrom: ISO.test(String(p.book_closure_from ?? '')) ? String(p.book_closure_from) : null,
      bookTo: bTo, entitlement: ISO.test(String(p.entitlement_date ?? '')) ? String(p.entitlement_date) : null,
      price: priceOf.get(symbol) ?? 0, doc: docUrl(r),
    })
  }

  for (const rows of pages) for (const row of rows) for (const r of row.data ?? []) {
    addPayout(row.symbol, r)
    const m = r.meeting; if (!m) continue
    const date = (m.revised_date && ISO.test(m.revised_date)) ? m.revised_date : m.date
    if (!date || !ISO.test(date) || date < today || date > limit) continue
    const k = meetingKind(r); if (!k) continue
    const key = `${row.symbol}:${date}:${k.type}`                         // same meeting announced twice (e.g. rescheduled)
    const prev = meetings.get(key)
    const agenda = [m.agenda, m.accounts_ended ? `${m.accounts_ended} accounts` : ''].filter(Boolean).join(' · ')
    if (prev) { if (agenda && !prev.agenda.includes(agenda)) prev.agenda = [prev.agenda, agenda].filter(Boolean).join(' · '); continue }
    meetings.set(key, {
      id: key, symbol: row.symbol, name: nameOf.get(row.symbol) ?? row.symbol, ...k,
      date, time: (m.revised_time || m.time || '').trim(), place: (m.location || '').trim(),
      agenda, title: r.title ?? '', doc: docUrl(r),
    })
  }
  for (const row of payoutRows ?? [])
    for (const r of row.data ?? []) addPayout(row.symbol, r)

  return {
    meetings: [...meetings.values()].sort((a, b) => a.date.localeCompare(b.date) || a.symbol.localeCompare(b.symbol)),
    payouts:  [...payouts.values()].sort((a, b) => (a.exDate ?? a.bookTo ?? '').localeCompare(b.exDate ?? b.bookTo ?? '')),
    asOf: new Date().toISOString(),
  }
}

export async function GET(req: Request) {
  try {
    const key = `upcoming:v1:${todayPKT()}`
    // ?fresh=1 (Refresh button) rebuilds from Supabase instead of serving the Redis copy
    const fresh = new URL(req.url).searchParams.get('fresh') === '1'
    const data = fresh
      ? await build().then(async d => { await cacheSet(key, d, 30 * 60); return d })
      : await withCache(key, 30 * 60, build)
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[API /market/upcoming]', e instanceof Error ? e.message : e)
    return NextResponse.json({ meetings: [], payouts: [], error: 'Could not load upcoming events' }, { status: 500 })
  }
}

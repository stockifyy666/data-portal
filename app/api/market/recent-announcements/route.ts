// Other PSX announcements of the last 30 days — everything that is NOT a board meeting,
// a financial result or a payout (those have their own tabs). Built from the
// `announcements` table (no Capital Stake calls). Cached 30 min; the announcements
// sync clears the cache when new items arrive.
//   GET /api/market/recent-announcements[?fresh=1] → { items: Item[], asOf }

import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { withCache, cacheGet, cacheSet, CACHE_KEYS } from '@/lib/redis/cache'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Raw = {
  id?: string; title?: string; date?: string; form_type?: string; docs?: string[] | null
  results?: unknown; payouts?: Record<string, unknown> | null
}
export type AnnItem = { id: string; symbol: string; name: string; title: string; date: string; topic: string; doc: string | null }

const DAYS = 30
const todayPKT = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)
const num = (v: unknown) => Number(v) || 0

/** true for items shown in the other tabs */
function isExcluded(r: Raw) {
  const f = (r.form_type ?? '').toUpperCase(), t = (r.title ?? '').toLowerCase()
  if (f.startsWith('BM') || /board meeting/.test(t)) return true                         // board meetings
  if (f.startsWith('FR') || (r.results && typeof r.results === 'object') || /financial results?/.test(t)) return true  // results
  const p = r.payouts
  if (p && (num(p.dividend) > 0 || num(p.bonus) > 0 || num(p.right_issue) > 0 || num(p.split_num) > 0)) return true    // payouts
  if (/dividend|bonus|right shares|book closure/.test(t)) return true
  return false
}

/** A short topic label from the form type / title */
function topicOf(r: Raw) {
  const f = (r.form_type ?? '').toUpperCase(), t = (r.title ?? '').toLowerCase()
  if (f.startsWith('NAGM') || /annual general meeting/.test(t)) return 'AGM'
  if (f.startsWith('NEGM') || /extra ?ordinary general meeting/.test(t)) return 'EGM'
  if (/corporate briefing|briefing session/.test(t)) return 'Briefing'
  if (f.startsWith('MIV') || /material information/.test(t)) return 'Material info'
  if (/appoint|resign|director|chief|ceo|cfo|secretary|auditor/.test(t)) return 'Management'
  if (/transaction|insider|shares acquired|disposal|buy-?back/.test(t)) return 'Transactions'
  if (/price|unusual movement/.test(t)) return 'Price movement'
  if (/report|accounts|statement/.test(t)) return 'Reports'
  return 'Other'
}

async function build() {
  const sb = createServiceClient()
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10)

  const stocks = (await cacheGet<{ symbol: string; name?: string }[]>(CACHE_KEYS.allStocks())) ?? []
  const nameOf = new Map(stocks.map(s => [s.symbol, s.name ?? s.symbol]))

  let rows: { symbol: string; item: Raw }[]
  const rpc = await sb.rpc('recent_announcement_items', { p_since: since })
  if (!rpc.error && Array.isArray(rpc.data)) rows = rpc.data as typeof rows
  else {
    console.warn('[recent-announcements] RPC unavailable, falling back to full scan:', rpc.error?.message)
    const pages = await Promise.all(Array.from({ length: 16 }, (_, i) =>
      sb.from('announcements').select('symbol,data').range(i * 40, i * 40 + 39)
        .then(({ data }) => (data ?? []) as { symbol: string; data: Raw[] | null }[])))
    rows = pages.flat().flatMap(r => (r.data ?? [])
      .filter(it => (it.date ?? '').slice(0, 10) >= since)
      .map(item => ({ symbol: r.symbol, item })))
  }

  const out = new Map<string, AnnItem>()
  for (const { symbol, item: r } of rows) {
    if (!r.date || !(r.title ?? '').trim() || isExcluded(r)) continue
    const psx = symbol === 'EXCHANGE' || symbol === 'OTHER' || (r.form_type ?? '').toUpperCase() === 'PSX_NOTICE'
    const id = `${symbol}:${r.id ?? r.date}`
    if (out.has(id)) continue
    out.set(id, {
      id, symbol: psx ? 'PSX' : symbol, name: psx ? 'Pakistan Stock Exchange notice' : (nameOf.get(symbol) ?? symbol),
      title: (r.title ?? '').trim(), date: r.date, topic: psx ? 'PSX notice' : topicOf(r),
      doc: r.docs?.[0] ? `/api/proxy/pdf?file=${encodeURIComponent(r.docs[0])}` : null,
    })
  }
  return { items: [...out.values()].sort((a, b) => b.date.localeCompare(a.date)), asOf: new Date().toISOString() }
}

export async function GET(req: Request) {
  try {
    const key = `recentann:v2:${todayPKT()}`
    const fresh = new URL(req.url).searchParams.get('fresh') === '1'
    const data = fresh
      ? await build().then(async d => { await cacheSet(key, d, 30 * 60); return d })
      : await withCache(key, 30 * 60, build)
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[API /market/recent-announcements]', e instanceof Error ? e.message : e)
    return NextResponse.json({ items: [], error: 'Could not load announcements' }, { status: 500 })
  }
}

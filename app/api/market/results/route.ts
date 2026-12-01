// Latest financial results announced on PSX (last 15 days), from the announcements we
// already store in Supabase (no Capital Stake calls). Items carry
//   results: { eps, eps_sply, pat, sales }  (pat / sales in Rs '000)   quarter: 'Q1' | 'HALF' | 'YEAR' …
// Cached 30 min; the announcements sync clears the cache when new items arrive.
//   GET /api/market/results[?fresh=1] → { results: Result[], asOf }

import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { withCache, cacheGet, cacheSet, CACHE_KEYS } from '@/lib/redis/cache'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Raw = { id?: string; title?: string; date?: string; quarter?: string; docs?: string[] | null
  results?: { eps?: number | null; eps_sply?: number | null; pat?: number | null; sales?: number | null } | null }

export type Result = {
  id: string; symbol: string; name: string; title: string; period: string; date: string
  eps: number | null; epsPrev: number | null; pat: number | null; sales: number | null
  price: number; doc: string | null
}

const DAYS = 15
const todayPKT = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)
const n = (v: unknown) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v))

async function build() {
  const sb = createServiceClient()
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10)

  const stocks  = (await cacheGet<{ symbol: string; name?: string; ldcp?: number }[]>(CACHE_KEYS.allStocks())) ?? []
  const nameOf  = new Map(stocks.map(s => [s.symbol, s.name ?? s.symbol]))
  const priceOf = new Map(stocks.map(s => [s.symbol, s.ldcp ?? 0]))

  let rows: { symbol: string; item: Raw }[]
  const rpc = await sb.rpc('recent_result_items', { p_since: since })
  if (!rpc.error && Array.isArray(rpc.data)) rows = rpc.data as typeof rows
  else {
    console.warn('[results] RPC unavailable, falling back to full scan:', rpc.error?.message)
    const pages = await Promise.all(Array.from({ length: 16 }, (_, i) =>
      sb.from('announcements').select('symbol,data').range(i * 40, i * 40 + 39)
        .then(({ data }) => (data ?? []) as { symbol: string; data: Raw[] | null }[])))
    rows = pages.flat().flatMap(r => (r.data ?? [])
      .filter(it => it.results && typeof it.results === 'object' && (it.date ?? '').slice(0, 10) >= since)
      .map(item => ({ symbol: r.symbol, item })))
  }

  const out = new Map<string, Result>()
  for (const { symbol, item: r } of rows) {
    const id = `${symbol}:${r.id ?? r.date}`
    if (out.has(id) || !r.date) continue
    out.set(id, {
      id, symbol, name: nameOf.get(symbol) ?? symbol, title: r.title ?? '',
      period: (r.quarter ?? '').toUpperCase(), date: r.date,
      eps: n(r.results?.eps), epsPrev: n(r.results?.eps_sply), pat: n(r.results?.pat), sales: n(r.results?.sales),
      price: priceOf.get(symbol) ?? 0,
      doc: r.docs?.[0] ? `/api/proxy/pdf?file=${encodeURIComponent(r.docs[0])}` : null,
    })
  }
  return { results: [...out.values()].sort((a, b) => b.date.localeCompare(a.date)), asOf: new Date().toISOString() }
}

export async function GET(req: Request) {
  try {
    const key = `results:v3:${todayPKT()}`
    const fresh = new URL(req.url).searchParams.get('fresh') === '1'
    const data = fresh
      ? await build().then(async d => { await cacheSet(key, d, 30 * 60); return d })
      : await withCache(key, 30 * 60, build)
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[API /market/results]', e instanceof Error ? e.message : e)
    return NextResponse.json({ results: [], error: 'Could not load results' }, { status: 500 })
  }
}

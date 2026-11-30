// PUBLIC (no login): company snapshot for the login page card, built live from Supabase
// (statements + fundamentals) and the live price — no Capital Stake call.
// Cached in Redis for 30 min when every company had a live price; if a price was missing
// (quotes cache expired AND no last close), cache only 60 s so a price-less result
// (Capital Stake's old-price ratios) never sticks.
// Only the fixed symbols below can be requested.

import { NextResponse } from 'next/server'
import { cacheGet, cacheSet, CACHE_KEYS } from '@/lib/redis/cache'
import { buildSnapshot, type Snapshot } from '@/lib/fundamentals/snapshot'

export const dynamic = 'force-dynamic'

const SYMBOLS  = ['FFC', 'LUCK', 'MARI', 'MEBL'] as const
const CACHE_KEY = 'public:login-snapshot:v3'

export async function GET() {
  try {
    const cached = await cacheGet<{ snapshots: Snapshot[] }>(CACHE_KEY).catch(() => null)
    if (cached?.snapshots?.length) return NextResponse.json(cached)

    // Live prices: bulk quotes cache, else the stocks list's last close (ldcp). No API call.
    const [quotes, stocks] = await Promise.all([
      cacheGet<{ symbol: string; close: number }[]>(CACHE_KEYS.allQuotesUAT()).catch(() => null),
      cacheGet<{ symbol: string; ldcp?: number }[]>(CACHE_KEYS.allStocks()).catch(() => null),
    ])
    const priceOf = (s: string) =>
      quotes?.find(q => q.symbol === s)?.close || stocks?.find(q => q.symbol === s)?.ldcp || undefined

    const prices = SYMBOLS.map(s => priceOf(s))
    const list   = await Promise.all(SYMBOLS.map((s, i) => buildSnapshot(s, prices[i]).catch(() => null)))
    const data   = { snapshots: list.filter((x): x is Snapshot => !!x) }

    const allPriced = prices.every(p => p != null && p > 0)
    if (data.snapshots.length) await cacheSet(CACHE_KEY, data, allPriced ? 30 * 60 : 60).catch(() => {})
    return NextResponse.json(data)
  } catch {
    return NextResponse.json({ snapshots: [] })
  }
}

// DEBUG (manual, admin only): call Capital Stake's financials endpoint live from Vercel
// (whitelisted IPs) and show what comes back — used to check whether CONSOLIDATED
// statements are available. Tries a few query variants; ~4 CS calls per open.
//
//   /api/sync/cs-raw?secret=…&symbol=FFC&type=income&interval=annual
//   add &raw=1 to also include the full JSON of each variant.
//
// Auth: ?secret=<CRON_SECRET> (same as the sync routes). Only the financials endpoint
// with a fixed set of variants can be called — no arbitrary Capital Stake URLs.

import { NextRequest, NextResponse } from 'next/server'
import { CS_ENDPOINTS }              from '@/lib/capitalstake/endpoints'
import { trackChartAPICall }         from '@/lib/utils/rateLimit'
import { cronUnauthorized }          from '@/lib/utils/cronAuth'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const TYPES     = ['income', 'balance', 'cashflow'] as const
const INTERVALS = ['annual', 'quarterly'] as const
const VARIANTS  = ['', '&consolidated=true', '&consolidated=1', '&type=consolidated'] as const

type Field = { label?: string; values?: (number | null)[] }

export async function GET(req: NextRequest) {
  const denied = cronUnauthorized(req)
  if (denied) return denied

  const sp       = req.nextUrl.searchParams
  const symbol   = (sp.get('symbol') ?? 'FFC').toUpperCase()
  const type     = TYPES.find(t => t === sp.get('type')) ?? 'income'
  const interval = INTERVALS.find(i => i === sp.get('interval')) ?? 'annual'
  const raw      = sp.get('raw') === '1'
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) return NextResponse.json({ error: 'Invalid symbol' }, { status: 400 })

  const base = CS_ENDPOINTS.COMPANY_FINANCIALS(symbol, type, interval)
  const results = []
  for (const v of VARIANTS) {
    const url = base + v
    try {
      await trackChartAPICall(`${base} [cs-raw debug]`)
      const res  = await fetch(url, {
        headers: { Authorization: `Bearer ${process.env.CAPITAL_STAKE_BEARER_TOKEN}`, Accept: 'application/json' },
        cache:   'no-store',
      })
      const body = await res.json().catch(() => null) as { data?: { consolidated?: boolean; fields?: Field[]; periods?: unknown[] } } | null
      const d    = body?.data
      const sales = d?.fields?.find(f => /^(net )?(sales|revenue)/i.test(f.label ?? ''))
      results.push({
        variant:      v || '(none)',
        status:       res.status,
        consolidated: d?.consolidated ?? null,
        periods:      Array.isArray(d?.periods) ? d!.periods!.length : null,
        firstSales:   sales?.values?.[0] ?? null,     // compare between variants: different = different statement
        ...(raw ? { body } : {}),
      })
    } catch (err) {
      results.push({ variant: v || '(none)', error: err instanceof Error ? err.message : String(err) })
    }
  }

  return NextResponse.json({ symbol, type, interval, results })
}

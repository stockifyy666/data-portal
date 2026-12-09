// GET /api/stock/{symbol}/vs-index?index=KSE100
// Daily closes for a stock and one benchmark index, for the Overview "vs index" chart.
// Read from Supabase `price_history` (see lib/market/priceHistory.ts): Capital Stake is
// called only the first time a symbol is needed, to store its full history.

import { NextRequest, NextResponse } from 'next/server'
import { getCloses }                 from '@/lib/market/priceHistory'

export const dynamic = 'force-dynamic'

const SYMBOL_RE = /^[A-Z0-9]{2,10}$/
const INDICES = ['KSE100', 'KMI30', 'ALLSHR'] as const

export async function GET(req: NextRequest, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol: raw } = await params
  const symbol = raw.toUpperCase()
  if (!SYMBOL_RE.test(symbol)) return NextResponse.json({ error: 'Invalid symbol' }, { status: 400 })

  const want = (req.nextUrl.searchParams.get('index') ?? 'KSE100').toUpperCase()
  const index = (INDICES as readonly string[]).includes(want) ? want : 'KSE100'

  try {
    // Index first, so the first-ever request doesn't back-fill KSE-100 twice in parallel
    const idx   = await getCloses(index)
    const stock = await getCloses(symbol)
    return NextResponse.json({ symbol, index, stock, indexCloses: idx })
  } catch (err) {
    console.error('[API /stock/vs-index]', err instanceof Error ? err.message : err)
    return NextResponse.json({ symbol, index, stock: [], indexCloses: [] })
  }
}

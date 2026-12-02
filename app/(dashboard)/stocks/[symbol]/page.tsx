// =============================================================================
// FILE: app/(dashboard)/stocks/[symbol]/page.tsx
// PURPOSE: Individual stock detail page (server component). Fetches overview data and
//           renders the StockDetailClient with chart, financials, and news tabs.
// =============================================================================
import { notFound }        from 'next/navigation'
import { Suspense }         from 'react'
import Link                 from 'next/link'
import { ArrowLeft }        from 'lucide-react'
import WatchlistButton   from '@/components/market/WatchlistButton'
import StockDetailClient from '@/components/stock/StockDetailClient'
import { getAllStocks } from '@/lib/news/sectorNews'
import SymbolLogo        from '@/components/ui/SymbolLogo'
import StockStatusChip   from '@/components/ui/StockStatusChip'

type Params = { symbol: string }

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { symbol } = await params
  return { title: `${symbol.toUpperCase()} — Stockifyy` }
}

function isValidSymbol(s: string) { return /^[A-Z0-9]{2,10}$/.test(s) }

export const revalidate = 300

export default async function StockDetailPage({ params }: { params: Promise<Params> }) {
  const { symbol: rawSymbol } = await params
  const symbol = rawSymbol.toUpperCase()

  if (!isValidSymbol(symbol)) notFound()

  let overview: Record<string, unknown> | null = null
  try {
    const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
    const res  = await fetch(`${base}/api/market/${symbol}/overview`, {
      next: { revalidate: 300 },
    })
    if (res.ok) {
      const json = await res.json()
      overview   = json.data ?? null
    }
  } catch { /* renders without overview */ }

  // Company name + index membership from the cached stock list (works without a
  // user session, unlike the self-fetch above, which the auth middleware rejects)
  let companyName = typeof overview?.name === 'string' ? overview.name : ''
  let stockType: number | undefined, stockStatus: number | undefined
  try {
    const listed = (await getAllStocks()).find(s => s.symbol === symbol)
    if (listed?.name && !companyName) companyName = listed.name
    stockType = listed?.type; stockStatus = listed?.status
  } catch { /* name is optional */ }

  return (
    <div className="space-y-5 animate-data">

      {/* Back */}
      <Link href="/stocks"
            className="inline-flex items-center gap-1.5 text-sm transition-colors"
            style={{ color: 'var(--text-secondary)' }}>
        <ArrowLeft size={14} />
        All Stocks
      </Link>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        {/* Logo on the left; symbol, company name and exchange stacked on the right */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="shrink-0">
            <SymbolLogo symbol={symbol} size={72} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-black leading-tight" style={{ color: 'var(--text-primary)' }}>
                {symbol}
              </h1>
              <StockStatusChip type={stockType} status={stockStatus} size="md" />
              {Array.isArray(overview?.indexKeys) && (
                <div className="flex gap-1 flex-wrap">
                  {(overview.indexKeys as string[]).slice(0, 3).map(k => (
                    <span key={k}
                          className="text-[10px] px-1.5 py-0.5 rounded font-semibold tracking-wide"
                          style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                      {k}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {!!companyName && (
              <p className="text-sm font-semibold mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                {companyName}
              </p>
            )}
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Pakistan Stock Exchange
            </p>
          </div>
        </div>
        <WatchlistButton symbol={symbol} currentPrice={typeof overview?.price === 'number' ? overview.price : 0} />
      </div>

      {/* Tabbed detail view */}
      <Suspense>
        <StockDetailClient symbol={symbol} overview={overview as import('@/components/stock/stock-detail-types').Overview | null} />
      </Suspense>
    </div>
  )
}

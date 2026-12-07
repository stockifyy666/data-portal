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
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'
import { serif, FOCUS } from '@/lib/ui/editorial'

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
  let indexKeys: string[] = Array.isArray(overview?.indexKeys) ? overview.indexKeys as string[] : []
  try {
    const listed = (await getAllStocks()).find(s => s.symbol === symbol)
    if (listed?.name && !companyName) companyName = listed.name
    stockType = listed?.type; stockStatus = listed?.status
    if (!indexKeys.length && Array.isArray(listed?.listed_in)) indexKeys = listed.listed_in as string[]
  } catch { /* name is optional */ }

  return (
    <div className="space-y-6 animate-data">

      {/* Back */}
      <Link href="/stocks"
            className={`inline-flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors rounded ${FOCUS}`}>
        <ArrowLeft size={16} strokeWidth={1.5} />
        All stocks
      </Link>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        {/* Logo on the left; symbol, company name and exchange stacked on the right */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="shrink-0">
            <SymbolLogo symbol={symbol} size={64} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.05] tracking-[-0.01em] font-normal`} style={{ color: 'var(--text-primary)' }}>
                {symbol}
              </h1>
              <StockStatusChip type={stockType} status={stockStatus} size="md" />
              {isKMI(indexKeys, symbol) && <KMIBadge size={24} />}
            </div>
            {!!companyName && (
              <p className="text-sm mt-1 truncate" style={{ color: 'var(--text-primary)' }}>
                {companyName}
              </p>
            )}
            <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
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

'use client'

import { useState, useEffect, useMemo } from 'react'
import Link                              from 'next/link'
import IndexPicker                       from '@/components/market/IndexPicker'
import { X, ArrowUpDown } from 'lucide-react'
import { serif, PANEL, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'
import { cachedFetch }                   from '@/lib/utils/clientCache'
import type { StockQuote }               from '@/types/market'

const SECTOR_NAMES: Record<string, string> = {
  '0801': 'Automobiles',          '0802': 'Auto Parts & Accessories',
  '0803': 'Cable & Electrical',   '0804': 'Cement',
  '0805': 'Chemical',             '0806': 'Closed-End Mutual Fund',
  '0807': 'Commercial Banks',     '0808': 'Engineering',
  '0809': 'Fertilizers',          '0810': 'Food & Personal Care',
  '0811': 'Glass & Ceramics',     '0812': 'Insurance',
  '0813': 'Investment Companies', '0814': 'Jute',
  '0815': 'Leasing Companies',    '0816': 'Leather & Tanneries',
  '0818': 'Miscellaneous',        '0819': 'Modarbas',
  '0820': 'Oil & Gas Exploration','0821': 'Oil & Gas Marketing',
  '0822': 'Paper & Board',        '0823': 'Pharmaceuticals',
  '0824': 'Power Generation',     '0825': 'Refinery',
  '0826': 'Sugar & Allied',       '0827': 'Synthetic & Rayon',
  '0828': 'Technology & Comm.',   '0829': 'Textile Composite',
  '0830': 'Textile Spinning',     '0831': 'Textile Weaving',
  '0832': 'Tobacco',              '0833': 'Transport',
  '0834': 'Vanaspati & Allied',   '0835': 'Woolen',
  '0836': 'REIT',                 '0837': 'ETFs',
  '0838': 'Real Estate',          '0839': 'Textile (Other)',
}


function heatColorCls(pct: number): string {
  if (pct >= 5)    return 'bg-green-700'
  if (pct >= 2.5)  return 'bg-green-600'
  if (pct >= 1)    return 'bg-green-500'
  if (pct >= 0)    return 'bg-green-400'
  if (pct >= -1)   return 'bg-red-400'
  if (pct >= -2.5) return 'bg-red-500'
  if (pct >= -5)   return 'bg-red-600'
  return 'bg-red-700'
}

// Filter out rights / preference shares (empty name or contains "(R)")
function isRegularShare(name: string): boolean {
  if (!name || !name.trim()) return false
  if (/\(R\d*\)|\bRight\b/i.test(name)) return false
  return true
}

type StockItem = Pick<StockQuote, 'symbol' | 'name' | 'price' | 'changePct' | 'volume'>
type SectorGroup = { code: string; name: string; stocks: StockItem[]; totalVolume: number; avgChangePct: number }

function StockBox({ stock, compact }: { stock: StockItem; compact?: boolean }) {
  return (
    <Link prefetch={false}
      href={`/stocks/${stock.symbol}`}
      title={`${stock.symbol} — ${stock.name}\nPrice: ${stock.price.toFixed(2)}\nChange: ${stock.changePct >= 0 ? '+' : ''}${stock.changePct.toFixed(2)}%`}
      className={`${heatColorCls(stock.changePct)} text-white rounded flex flex-col items-center justify-center
                  hover:opacity-80 transition-opacity overflow-hidden cursor-pointer
                  ${compact ? 'p-0.5' : 'p-1'}`}
    >
      <span className={`font-semibold leading-none ${compact ? 'text-[9px]' : 'text-xs'}`}>
        {stock.symbol}
      </span>
      {!compact && (
        <span className="text-[10px] font-medium tabular-nums mt-0.5 leading-none opacity-90">
          {stock.changePct >= 0 ? '+' : ''}{stock.changePct.toFixed(2)}%
        </span>
      )}
    </Link>
  )
}

const INDICES = [
  { value: 'KSE100',    label: 'KSE-100'      },
  { value: 'KSE30',     label: 'KSE-30'       },
  { value: 'KMI30',     label: 'KMI-30'       },
  { value: 'KMIALLSHR', label: 'KMI All Share' },
  { value: 'ALLSHR',    label: 'All Share'     },
]

function SectorModal({ sector, onClose }: { sector: SectorGroup; onClose: () => void }) {
  const [sortBy, setSortBy] = useState<'change' | 'volume' | 'price'>('change')
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc')

  const sorted = useMemo(() => {
    return [...sector.stocks].sort((a, b) => {
      const v = sortBy === 'change' ? a.changePct - b.changePct
               : sortBy === 'volume' ? a.volume - b.volume
               : a.price - b.price
      return sortDir === 'desc' ? -v : v
    })
  }, [sector.stocks, sortBy, sortDir])

  function toggleSort(col: typeof sortBy) {
    if (sortBy === col) setSortDir(d => d === 'desc' ? 'asc' : 'desc')
    else { setSortBy(col); setSortDir('desc') }
  }

  const advancers = sector.stocks.filter(s => s.changePct > 0).length
  const decliners = sector.stocks.filter(s => s.changePct < 0).length
  const unchanged = sector.stocks.length - advancers - decliners

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const SORTS: { col: typeof sortBy; label: string }[] = [
    { col: 'price', label: 'Price' }, { col: 'change', label: '% change' }, { col: 'volume', label: 'Volume' },
  ]
  const TH = 'py-2 px-3 text-[12px] font-normal whitespace-nowrap bg-[var(--bg-hover)] first:rounded-l-lg last:rounded-r-lg'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
         style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
         onClick={e => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={sector.name}
           className={`${PANEL} w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden`}>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 shrink-0 border-b border-[var(--bg-border)]">
          <div className="min-w-0">
            <h2 className={`${serif.className} text-[24px] leading-tight font-normal`} style={{ color: 'var(--text-primary)' }}>{sector.name}</h2>
            <p className="text-[13px] mt-1.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              <span style={{ color: sector.avgChangePct >= 0 ? '#16a34a' : '#dc2626' }}>{sector.avgChangePct >= 0 ? '+' : ''}{sector.avgChangePct.toFixed(2)}% average</span>
              {' · '}{sector.stocks.length} stocks · {advancers} up · {decliners} down{unchanged > 0 && ` · ${unchanged} flat`}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close"
                  className={`p-2 rounded-lg border border-[var(--bg-border)] hover:bg-[var(--bg-hover)] transition-colors shrink-0 ${FOCUS}`}>
            <X size={16} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} />
          </button>
        </div>

        {/* Table */}
        <div className="overflow-y-auto flex-1 px-3 sm:px-4 pb-3">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-[13px]">
            <thead className="sticky top-0 bg-[var(--bg-card)]">
              <tr style={{ color: 'var(--text-secondary)' }}>
                <th className={`${TH} text-left`}>Symbol</th>
                <th className={`${TH} text-left `}>Company</th>
                {SORTS.map(({ col, label }) => {
                  const on = sortBy === col
                  return (
                    <th key={col} className={`${TH} text-right`}
                        aria-sort={on ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}>
                      <button type="button" onClick={() => toggleSort(col)}
                        className={`inline-flex items-center justify-end gap-1 transition-colors ${FOCUS} ${on ? 'text-[var(--text-primary)]' : 'hover:text-[var(--text-primary)]'}`}>
                        {label} <ArrowUpDown size={12} strokeWidth={1.5} />
                      </button>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {sorted.map(s => {
                const up = s.changePct >= 0
                return (
                  <tr key={s.symbol} className="group border-b border-[var(--bg-border)] last:border-0 hover:bg-[var(--bg-hover)] transition-colors">
                    <td className="py-2.5 px-3">
                      <Link prefetch={false} href={`/stocks/${s.symbol}`} onClick={onClose}
                        className={`font-medium text-[var(--text-primary)] transition-colors ${ACCENT_HOVER} ${FOCUS}`}>{s.symbol}</Link>
                    </td>
                    <td className="py-2.5 px-3 max-w-[200px] truncate" style={{ color: 'var(--text-secondary)' }}>{s.name}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                      {s.price.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap" style={{ color: up ? '#16a34a' : '#dc2626' }}>
                      {up ? '+' : ''}{s.changePct.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {s.volume >= 1_000_000
                        ? (s.volume / 1_000_000).toFixed(1) + 'M'
                        : s.volume >= 1_000
                          ? (s.volume / 1_000).toFixed(0) + 'K'
                          : s.volume.toLocaleString()}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function SectorHeatmap() {
  const [quotes,         setQuotes]         = useState<StockQuote[]>([])
  const [loading,        setLoading]        = useState(true)
  const [error,          setError]          = useState('')
  const [index,          setIndex]          = useState('KSE100')
  const [activeSector,   setActiveSector]   = useState<SectorGroup | null>(null)

  useEffect(() => {
    cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 5 * 60_000)
      .then(json => { if (json.quotes) setQuotes(json.quotes) })
      .catch(() => setError('Failed to load data'))
      .finally(() => setLoading(false))
  }, [])

  const sectors = useMemo<SectorGroup[]>(() => {
    let list = quotes.filter(q => q.price > 0 && q.volume > 0 && isRegularShare(q.name))
    if (index) list = list.filter(q => q.indexKeys?.includes(index))

    const map: Record<string, { stocks: StockItem[]; totalVolume: number }> = {}
    for (const q of list) {
      const code = q.sector || '0000'
      if (!map[code]) map[code] = { stocks: [], totalVolume: 0 }
      map[code].stocks.push({ symbol: q.symbol, name: q.name, price: q.price, changePct: q.changePct * 100, volume: q.volume })
      map[code].totalVolume += q.volume
    }

    return Object.entries(map)
      .map(([code, data]) => {
        const stocks = data.stocks.sort((a, b) => b.volume - a.volume)
        const avgChangePct = +(stocks.reduce((s, st) => s + st.changePct, 0) / stocks.length).toFixed(2)
        return { code, name: SECTOR_NAMES[code] ?? `Sector ${code}`, stocks, totalVolume: data.totalVolume, avgChangePct }
      })
      .filter(s => s.stocks.length > 0)
      .sort((a, b) => b.totalVolume - a.totalVolume)
  }, [quotes, index])

  const totalVol = sectors.reduce((s, sec) => s + sec.totalVolume, 0) || 1

  if (loading) return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i} className="h-32 rounded-xl" style={{ backgroundColor: 'var(--bg-hover)' }} />
      ))}
    </div>
  )

  if (error) return <p className={`${PANEL} text-sm text-center py-10`} style={{ color: 'var(--text-secondary)' }}>{error}</p>

  return (
    <div className="space-y-4">
      {/* Index selector */}
      <IndexPicker options={INDICES} value={index} onChange={setIndex} />

      {/* Color legend */}
      <div className="flex items-center gap-x-3 gap-y-1.5 text-[12px] tabular-nums flex-wrap" style={{ color: 'var(--text-secondary)' }}>
        <span>Change</span>
        {[
          { label: '≥+5%',  cls: 'bg-green-700' }, { label: '+2.5%', cls: 'bg-green-600' },
          { label: '+1%',   cls: 'bg-green-500' }, { label: '0%',    cls: 'bg-green-400' },
          { label: '-1%',   cls: 'bg-red-400'   }, { label: '-2.5%', cls: 'bg-red-500'   },
          { label: '-5%',   cls: 'bg-red-600'   }, { label: '≤-5%',  cls: 'bg-red-700'   },
        ].map(l => (
          <div key={l.label} className="flex items-center gap-1.5">
            <span className={`w-3 h-3 rounded-sm ${l.cls}`} />
            <span>{l.label}</span>
          </div>
        ))}
      </div>

      {/* Sector cards grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
        {sectors.map(sector => {
          const volPct    = ((sector.totalVolume / totalVol) * 100).toFixed(1)
          const topStocks = sector.stocks.slice(0, 10)
          const big       = topStocks.slice(0, 2)
          const small     = topStocks.slice(2, 8)   // max 6 compact on mobile (2 rows × 3 cols)

          return (
            <div key={sector.code}
                 role="button" tabIndex={0} aria-label={`${sector.name}, open all stocks`}
                 onClick={() => setActiveSector(sector)}
                 onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveSector(sector) } }}
                 className={`rounded-xl border border-[var(--bg-border)] bg-[var(--bg-card)] p-2.5 flex flex-col gap-2 cursor-pointer transition-colors duration-200 hover:bg-[var(--bg-hover)] ${FOCUS}`}
                 style={{ minHeight: 120 }}>
              {/* Sector header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[13px] font-medium leading-tight truncate block"
                        style={{ color: 'var(--text-primary)' }}>
                    {sector.name}
                  </span>
                  <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {volPct}% of volume · {sector.stocks.length} stocks
                  </span>
                </div>
                <span className="text-[13px] font-medium tabular-nums leading-tight shrink-0"
                      style={{ color: sector.avgChangePct >= 0 ? '#16a34a' : '#dc2626' }}>
                  {sector.avgChangePct >= 0 ? '+' : ''}{sector.avgChangePct.toFixed(2)}%
                </span>
              </div>

              <div className="flex-1 flex flex-col gap-1">
                {big.length > 0 && (
                  <div className={`grid gap-1 ${big.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}
                       style={{ minHeight: 44 }}>
                    {big.map(s => <StockBox key={s.symbol} stock={s} />)}
                  </div>
                )}
                {small.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-0.5" style={{ minHeight: 28 }}>
                    {small.map(s => <StockBox key={s.symbol} stock={s} compact />)}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
        Click a sector to see all its stocks · Click a symbol to open it
      </p>

      {activeSector && (
        <SectorModal sector={activeSector} onClose={() => setActiveSector(null)} />
      )}
    </div>
  )
}

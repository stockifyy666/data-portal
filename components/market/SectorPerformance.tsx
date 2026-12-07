'use client'

import { useState, useEffect, useMemo } from 'react'
import Link                              from 'next/link'
import { X, ArrowUpDown }               from 'lucide-react'
import { cachedFetch }                   from '@/lib/utils/clientCache'
import SymbolLogo                        from '@/components/ui/SymbolLogo'
import IndexPicker                       from '@/components/market/IndexPicker'
import { serif, PANEL, EASE, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'
import type { StockQuote }               from '@/types/market'

type SectorStock  = { symbol: string; name: string; price: number; changePct: number; volume: number }
type ActiveSector = { name: string; avg: number; stocks: SectorStock[] }
/* ── helpers ───────────────────────────────────────────────────────── */
const UP = '#16a34a', DOWN = '#dc2626'
function fmt(n: number) { return (n >= 0 ? '+' : '') + n.toFixed(2) + '%' }

/* ── Sector stocks modal ───────────────────────────────────────────── */
function SectorStocksModal({ sector, onClose }: { sector: ActiveSector; onClose: () => void }) {
  const [sortBy,  setSortBy]  = useState<'change'|'volume'|'price'>('change')
  const [sortDir, setSortDir] = useState<'desc'|'asc'>('desc')

  const sorted = useMemo(() => [...sector.stocks].sort((a, b) => {
    const v = sortBy === 'change' ? a.changePct - b.changePct
            : sortBy === 'volume' ? a.volume - b.volume
            : a.price - b.price
    return sortDir === 'desc' ? -v : v
  }), [sector.stocks, sortBy, sortDir])

  const advancers = sector.stocks.filter(s => s.changePct > 0).length
  const decliners = sector.stocks.filter(s => s.changePct < 0).length

  function toggleSort(col: typeof sortBy) {
    if (sortBy === col) setSortDir(d => d === 'desc' ? 'asc' : 'desc')
    else { setSortBy(col); setSortDir('desc') }
  }

  useEffect(() => {
    const fn = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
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
              <span style={{ color: sector.avg >= 0 ? '#16a34a' : '#dc2626' }}>{sector.avg >= 0 ? '+' : ''}{sector.avg.toFixed(2)}% average</span>
              {' · '}{sector.stocks.length} stocks · {advancers} up · {decliners} down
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
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-[var(--bg-card)]">
              <tr style={{ color: 'var(--text-secondary)' }}>
                <th className={`${TH} text-left`}>Symbol</th>
                <th className={`${TH} text-left hidden sm:table-cell `}>Company</th>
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
                      <div className="flex items-center gap-2.5 min-w-0">
                        <SymbolLogo symbol={s.symbol} size={24} />
                        <div className="min-w-0">
                          <Link prefetch={false} href={`/stocks/${s.symbol}`} onClick={onClose}
                            className={`font-medium text-[var(--text-primary)] transition-colors ${ACCENT_HOVER} ${FOCUS}`}>{s.symbol}</Link>
                          <span className="sm:hidden block text-[12px] truncate max-w-[120px]" style={{ color: 'var(--text-secondary)' }}>{s.name}</span>
                        </div>
                      </div>
                    </td>
                    <td className="hidden sm:table-cell py-2.5 px-3 max-w-[200px] truncate" style={{ color: 'var(--text-secondary)' }}>{s.name}</td>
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

/* ── Sector data ───────────────────────────────────────────────────── */
const SECTOR_NAMES: Record<string, string> = {
  '0801':'Automobiles',         '0802':'Auto Parts & Accessories',
  '0803':'Cable & Electrical',  '0804':'Cement',
  '0805':'Chemical',            '0806':'Closed-End Mutual Fund',
  '0807':'Commercial Banks',    '0808':'Engineering',
  '0809':'Fertilizers',         '0810':'Food & Personal Care',
  '0811':'Glass & Ceramics',    '0812':'Insurance',
  '0813':'Investment Companies','0814':'Jute',
  '0815':'Leasing Companies',   '0816':'Leather & Tanneries',
  '0818':'Miscellaneous',       '0819':'Modarbas',
  '0820':'Oil & Gas Exploration','0821':'Oil & Gas Marketing',
  '0822':'Paper & Board',       '0823':'Pharmaceuticals',
  '0824':'Power Generation',    '0825':'Refinery',
  '0826':'Sugar & Allied',      '0827':'Synthetic & Rayon',
  '0828':'Technology & Comm.',  '0829':'Textile Composite',
  '0830':'Textile Spinning',    '0831':'Textile Weaving',
  '0832':'Tobacco',             '0833':'Transport',
  '0834':'Vanaspati & Allied',  '0835':'Woolen',
  '0836':'REIT',                '0837':'ETFs',
  '0838':'Real Estate',         '0839':'Textile (Other)',
}

const INDEX_FILTER = [
  { value: '',          label: 'All Stocks'    },
  { value: 'KSE100',    label: 'KSE-100'       },
  { value: 'KSE30',     label: 'KSE-30'        },
  { value: 'KMI30',     label: 'KMI-30'        },
  { value: 'KMIALLSHR', label: 'KMI All Share' },
  { value: 'ALLSHR',    label: 'All Share'     },
]

/* ── View 1: Horizontal bar chart ──────────────────────────────────── */
function BarView({ sectors, onSelect }: { sectors: SectorRow[]; onSelect: (s: SectorRow) => void }) {
  const maxAbs = Math.max(...sectors.map(s => Math.abs(s.avg)), 0.01)
  const gainers = [...sectors].filter(s => s.avg > 0).sort((a,b) => b.avg - a.avg).slice(0, 8)
  const losers  = [...sectors].filter(s => s.avg < 0).sort((a,b) => a.avg - b.avg).slice(0, 8)

  function BarRow({ s }: { s: SectorRow }) {
    const w = Math.min((Math.abs(s.avg) / maxAbs) * 100, 100)
    const color = s.avg >= 0 ? UP : DOWN
    return (
      <button type="button" onClick={() => onSelect(s)}
        className={`w-full flex items-center gap-3 py-2 px-2 rounded-lg text-left transition-colors duration-150 hover:bg-[var(--bg-hover)] ${FOCUS}`}>
        <span className="w-40 shrink-0 min-w-0">
          <span className="block text-[13px] truncate" style={{ color: 'var(--text-primary)' }}>{s.name}</span>
          <span className="block text-[12px]" style={{ color: 'var(--text-secondary)' }}>{s.stockCount} stocks</span>
        </span>
        <span className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-hover)' }}>
          <span className={`block h-full rounded-full transition-[width] duration-500 ${EASE}`}
            style={{ width: `${w}%`, backgroundColor: color }} />
        </span>
        <span className="w-16 text-right text-[13px] font-medium tabular-nums shrink-0" style={{ color }}>
          {fmt(s.avg)}
        </span>
        <span className="w-16 text-right shrink-0 text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}
          title={`${s.advancers} up, ${s.decliners} down`}>
          <span style={{ color: UP }}>{s.advancers}</span> / <span style={{ color: DOWN }}>{s.decliners}</span>
        </span>
      </button>
    )
  }

  return (
    <div className="overflow-x-auto overscroll-x-contain" style={{ WebkitOverflowScrolling: 'touch' }}>
    {/* Phones: rows keep a readable min width and scroll sideways instead of squeezing the bars */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-1 px-3 sm:px-4 py-4 min-w-[540px] sm:min-w-0">
      <div>
        <div className="flex items-center gap-2 mb-2 px-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: UP }} />
          <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>Leading sectors</span>
        </div>
        {gainers.map(s => <BarRow key={s.code} s={s} />)}
      </div>
      <div className="mt-6 lg:mt-0">
        <div className="flex items-center gap-2 mb-2 px-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: DOWN }} />
          <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>Lagging sectors</span>
        </div>
        {losers.length > 0
          ? losers.map(s => <BarRow key={s.code} s={s} />)
          : <p className="text-[13px] py-4 px-2" style={{ color: 'var(--text-secondary)' }}>No sector is down today</p>}
      </div>
    </div>
    </div>
  )
}

/* ── Main component ────────────────────────────────────────────────── */
type SectorRow = {
  code: string; name: string; avg: number
  stockCount: number; advancers: number; decliners: number
  stocks: SectorStock[]
}

export default function SectorPerformance({ indexFilter }: { indexFilter?: string }) {
  const [quotes,       setQuotes]       = useState<StockQuote[]>([])
  const [loading,      setLoading]      = useState(true)
  const [idxFilt,      setIdxFilt]      = useState(indexFilter ?? 'KSE100')
  const [activeSector, setActiveSector] = useState<ActiveSector | null>(null)

  useEffect(() => {
    cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 5 * 60_000)
      .then(j => { if (j.quotes) setQuotes(j.quotes) })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { if (indexFilter !== undefined) setIdxFilt(indexFilter) }, [indexFilter])

  const sectors = useMemo((): SectorRow[] => {
    let list = quotes.filter(q => q.price > 0 && q.volume > 0)
    if (idxFilt) list = list.filter(q => q.indexKeys?.includes(idxFilt))

    const map: Record<string, { name: string; stocks: SectorStock[] }> = {}
    for (const q of list) {
      const code = (q as any).sector || '0000'
      if (!map[code]) map[code] = { name: SECTOR_NAMES[code] ?? `Sector ${code}`, stocks: [] }
      map[code].stocks.push({ symbol: q.symbol, name: q.name, price: q.price, changePct: q.changePct * 100, volume: q.volume })   // fraction -> %
    }

    return Object.entries(map)
      .map(([code, d]) => {
        const changes  = d.stocks.map(s => s.changePct)
        const avg      = changes.reduce((s, c) => s + c, 0) / changes.length
        const advancers = changes.filter(c => c > 0).length
        const decliners = changes.filter(c => c < 0).length
        return { code, name: d.name, avg: +avg.toFixed(2), stockCount: d.stocks.length, advancers, decliners, stocks: d.stocks }
      })
      .filter(s => s.stockCount >= 2)
      .sort((a, b) => b.avg - a.avg)
  }, [quotes, idxFilt])

  function openSector(s: SectorRow) { setActiveSector({ name: s.name, avg: s.avg, stocks: s.stocks }) }

  if (loading) return (
    <div className={`${PANEL} p-5`}>
      <div className="grid grid-cols-2 gap-3">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-10 rounded-xl" style={{ backgroundColor: 'var(--bg-hover)' }} />
        ))}
      </div>
    </div>
  )

  return (
    <div className={`${PANEL} overflow-hidden`}>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-[var(--bg-border)]">
        <div>
          <h2 className={`${serif.className} text-[22px] leading-tight font-normal`} style={{ color: 'var(--text-primary)' }}>Sector performance</h2>
          <p className="text-[13px] mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {sectors.length} sectors · {quotes.filter(q => q.price > 0).length} stocks · average change today
          </p>
        </div>
        {indexFilter === undefined && (
          <div className="w-full sm:w-auto">
            <IndexPicker options={INDEX_FILTER} value={idxFilt} onChange={setIdxFilt} />
          </div>
        )}
      </div>

      <BarView sectors={sectors} onSelect={openSector} />

      {/* Footer */}
      <div className="px-5 sm:px-6 py-3 flex items-center justify-between gap-3 flex-wrap border-t border-[var(--bg-border)]">
        <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
          Click a sector to see its stocks
        </p>
        <div className="flex items-center gap-3 text-[12px] tabular-nums">
          <span style={{ color: UP }}>{sectors.filter(s => s.avg > 0).length} gaining</span>
          <span style={{ color: DOWN }}>{sectors.filter(s => s.avg < 0).length} losing</span>
        </div>
      </div>

      {activeSector && (
        <SectorStocksModal sector={activeSector} onClose={() => setActiveSector(null)} />
      )}
    </div>
  )
}

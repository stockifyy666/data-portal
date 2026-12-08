'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { Trash2, Loader2, LayoutGrid, List, BookmarkPlus, ArrowRight, Plus, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react'
import { serif, FIG, PANEL, RAISED, EASE, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'
import AddToWatchlistModal from '@/components/market/AddToWatchlistModal'
import toast from 'react-hot-toast'
import { formatPrice, formatChange } from '@/lib/utils/format'
import { cachedFetch } from '@/lib/utils/clientCache'
import type { StockQuote } from '@/types/market'
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'
import SymbolLogo from '@/components/ui/SymbolLogo'

// ─── Types ────────────────────────────────────────────────────────────────────

interface WatchItem {
  id:          string
  symbol:      string
  added_at:    string
  added_price: number
}

interface EnrichedItem extends WatchItem {
  name:       string
  price:      number
  change:     number
  changePct:  number
  volume:     number
  sector:     string
  indexKeys?: string[]
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const SECTOR_NAMES: Record<string, string> = {
  '0801': 'Automobiles',       '0802': 'Auto Parts',
  '0803': 'Cable & Elec.',     '0804': 'Cement',
  '0805': 'Chemical',          '0806': 'Closed-End MF',
  '0807': 'Commercial Banks',  '0808': 'Engineering',
  '0809': 'Fertilizers',       '0810': 'Food & Personal Care',
  '0811': 'Glass & Ceramics',  '0812': 'Insurance',
  '0813': 'Inv. Companies',    '0818': 'Miscellaneous',
  '0819': 'Modarbas',          '0820': 'Oil & Gas Expl.',
  '0821': 'Oil & Gas Mktg.',   '0822': 'Paper & Board',
  '0823': 'Pharmaceuticals',   '0824': 'Power Generation',
  '0825': 'Refinery',          '0826': 'Sugar & Allied',
  '0827': 'Synthetic & Rayon', '0828': 'Technology',
  '0829': 'Textile Composite', '0830': 'Textile Spinning',
  '0831': 'Textile Weaving',   '0832': 'Tobacco',
  '0833': 'Transport',         '0834': 'Vanaspati',
  '0835': 'Woolen',            '0836': 'REIT',
  '0837': 'ETFs',              '0838': 'Real Estate',
}

function sectorLabel(code: string) {
  return SECTOR_NAMES[code] ?? (code ? `Sector ${code}` : 'Other')
}

function fmtVolume(v: number) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000)     return `${(v / 1_000).toFixed(0)}K`
  return String(v)
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type View = 'list' | 'sector'
const VIEW_KEY = 'stockifyy:watchlist-view'

export default function WatchlistPage() {
  const [items,    setItems]    = useState<EnrichedItem[]>([])
  const [loading,  setLoading]  = useState(true)
  const [removing, setRemoving] = useState<string | null>(null)
  const [view,     setViewState] = useState<View>('sector')
  // Remember the chosen view (list / sector) in this browser, across logout and login
  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY)
      if (v === 'list' || v === 'sector') setViewState(v)
    } catch {}
  }, [])
  const setView = (v: View) => {
    setViewState(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch {}
  }
  const [addOpen,  setAddOpen]  = useState(false)
  // Column sort: click a header → ascending, click again → descending, third click → off
  type SortKey = 'symbol' | 'name' | 'added_price' | 'price' | 'change' | 'changePct' | 'volume'
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' } | null>(null)
  const toggleSort = (key: SortKey) => setSort(cur =>
    !cur || cur.key !== key ? { key, dir: 'asc' } : cur.dir === 'asc' ? { key, dir: 'desc' } : null)
  const sortRows = useCallback((list: EnrichedItem[]) => {
    if (!sort) return list
    const m = sort.dir === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      const x = a[sort.key], y = b[sort.key]
      return typeof x === 'string' ? m * x.localeCompare(String(y)) : m * ((Number(x) || 0) - (Number(y) || 0))
    })
  }, [sort])
  const closeAdd = useCallback(() => setAddOpen(false), [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [wlRes, quotesJson] = await Promise.all([
        fetch('/api/watchlist'),
        cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 5 * 60_000),
      ])
      if (!wlRes.ok) return
      const wlJson = await wlRes.json()
      const allQuotes: StockQuote[] = quotesJson.quotes ?? []
      const qMap = Object.fromEntries(allQuotes.map(q => [q.symbol, q]))

      // Flatten all watchlist items across all watchlists
      const rawItems: WatchItem[] = (wlJson.data ?? []).flatMap(
        (wl: any) => (wl.watchlist_items ?? []).map((i: any) => ({
          id:          i.id,
          symbol:      i.symbol,
          added_at:    i.added_at ?? '',
          added_price: i.added_price ?? 0,
        }))
      )

      const enriched: EnrichedItem[] = rawItems.map(item => {
        const q = qMap[item.symbol]
        return {
          ...item,
          name:      q?.name      ?? item.symbol,
          price:     q?.price     ?? 0,
          change:    q?.change    ?? 0,
          changePct: q?.changePct ?? 0,
          volume:    q?.volume    ?? 0,
          sector:    q?.sector    ?? '',
          indexKeys: q?.indexKeys,
        }
      })

      setItems(enriched)
    } catch {}
    finally { setLoading(false) }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  async function remove(id: string, symbol: string) {
    setRemoving(id)
    try {
      const res = await fetch(`/api/watchlist?symbol=${symbol}`, { method: 'DELETE' })
      if (res.ok) {
        setItems(prev => prev.filter(i => i.id !== id))
        toast.success(`${symbol} removed from watchlist`)
      } else {
        toast.error('Failed to remove from watchlist')
      }
    } finally { setRemoving(null) }
  }

  // Group by sector for sector view
  const bySector = useMemo(() => {
    const map: Record<string, EnrichedItem[]> = {}
    for (const item of items) {
      const key = item.sector || '__other'
      if (!map[key]) map[key] = []
      map[key].push(item)
    }
    // Sort sectors by count desc
    return Object.entries(map).sort((a, b) => b[1].length - a[1].length)
  }, [items])

  // Summary stats
  const gainers = items.filter(i => i.changePct > 0).length
  const losers  = items.filter(i => i.changePct < 0).length

  // ── Row component ──────────────────────────────────────────────────────────
  function Row({ item }: { item: EnrichedItem }) {
    const isUp  = item.change >= 0
    const isDel = removing === item.id
    const tone  = item.price > 0 ? (item.change > 0 ? '#16a34a' : item.change < 0 ? '#dc2626' : 'var(--text-secondary)') : 'var(--text-muted)'

    return (
      <tr className={`group border-b border-[var(--bg-border)] last:border-b-0 hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE}`}>
        <td className="whitespace-nowrap py-2.5 px-3">
          <div className="flex items-center gap-3">
            <SymbolLogo symbol={item.symbol} size={28} />
            <div className="flex items-center gap-2">
              <Link prefetch={false} href={`/stocks/${item.symbol}`}
                className={`font-medium text-[var(--text-primary)] ${ACCENT_HOVER} transition-colors duration-150 ${FOCUS} rounded`}>
                {item.symbol}
              </Link>
              {isKMI(item.indexKeys, item.symbol) && <KMIBadge />}
            </div>
          </div>
        </td>
        <td className="whitespace-nowrap py-2.5 px-3 truncate overflow-hidden">
          <Link prefetch={false} href={`/stocks/${item.symbol}`} tabIndex={-1}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150">{item.name}</Link>
        </td>
        <td className="whitespace-nowrap py-2.5 px-3 text-right tabular-nums text-[var(--text-secondary)]">
          {item.added_price > 0 ? formatPrice(item.added_price) : '—'}
        </td>
        <td className="whitespace-nowrap py-2.5 px-3 text-right tabular-nums text-[var(--text-primary)]">
          {item.price > 0 ? formatPrice(item.price) : '—'}
        </td>
        <td className="whitespace-nowrap py-2.5 px-3 text-right tabular-nums" style={{ color: tone }}>
          {item.price > 0 ? formatChange(item.change) : '—'}
        </td>
        <td className="whitespace-nowrap py-2.5 px-3 text-right tabular-nums" style={{ color: tone }}>
          {item.price > 0 ? `${isUp ? '+' : ''}${(item.changePct * 100).toFixed(2)}%` : '—'}
        </td>
        <td className="whitespace-nowrap py-2.5 px-3 text-right tabular-nums text-[var(--text-secondary)]">
          {item.volume > 0 ? fmtVolume(item.volume) : '—'}
        </td>
        <td className="whitespace-nowrap py-2.5 px-3 text-right">
          <button onClick={() => remove(item.id, item.symbol)} disabled={isDel}
            aria-label={`Remove ${item.symbol} from watchlist`} title="Remove"
            className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[#dc2626] hover:bg-[var(--bg-card)] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-40`}>
            {isDel
              ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
              : <Trash2 size={16} strokeWidth={1.5} />}
          </button>
        </td>
      </tr>
    )
  }

  const COL_WIDTHS = ['14%', '25%', '12%', '11%', '10%', '11%', '10%', '7%']
  const COL_LABELS = ['Symbol', 'Company', 'Added at', 'Price', 'Change', '% change', 'Volume', '']
  const COL_KEYS: (SortKey | null)[] = ['symbol', 'name', 'added_price', 'price', 'change', 'changePct', 'volume', null]
  const RIGHT = new Set([2, 3, 4, 5, 6])

  function TableHead({ sortable = false }: { sortable?: boolean }) {
    return (
      <thead>
        <tr className="bg-[var(--bg-hover)]">
          {COL_LABELS.map((col, i) => {
            const k = COL_KEYS[i]
            const on = sortable && k && sort?.key === k
            return (
              <th key={col + i}
                  className={`py-2.5 px-3 text-[12px] font-normal whitespace-nowrap first:rounded-l-lg last:rounded-r-lg ${RIGHT.has(i) ? 'text-right' : 'text-left'} ${on ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}
                  style={{ width: COL_WIDTHS[i] }}
                  aria-sort={on ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                {sortable && k ? (
                  <button type="button" onClick={() => toggleSort(k)}
                    className={`inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors duration-150 ${FOCUS} rounded`}
                    title="Sort">
                    {col}
                    {on
                      ? (sort!.dir === 'asc' ? <ArrowUp size={14} strokeWidth={1.5} /> : <ArrowDown size={14} strokeWidth={1.5} />)
                      : <ArrowUpDown size={14} strokeWidth={1.5} className="opacity-40" />}
                  </button>
                ) : col}
              </th>
            )
          })}
        </tr>
      </thead>
    )
  }

  const VIEWS: { key: View; label: string; Icon: typeof List }[] = [
    { key: 'sector', label: 'By sector', Icon: LayoutGrid },
    { key: 'list',   label: 'List',      Icon: List },
  ]

  return (
    <div className="space-y-6 animate-data">
      <AddToWatchlistModal open={addOpen} onClose={closeAdd}
        existing={items.map(i => i.symbol)} onAdded={loadData} />

      {/* Header */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.01em] font-normal text-[var(--text-primary)]`}>Watchlist</h1>
          <p className="text-sm mt-2 text-[var(--text-secondary)]">The stocks you are following, with today&apos;s prices</p>
        </div>
        <div className="flex items-center gap-3">
          {items.length > 0 && (
            <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-hover)]" role="tablist" aria-label="View">
              {VIEWS.map(({ key, label, Icon }) => {
                const on = view === key
                return (
                  <button key={key} role="tab" aria-selected={on} onClick={() => setView(key)}
                    className={`h-8 px-3 rounded-lg inline-flex items-center gap-2 text-[13px] transition-colors duration-150 ${EASE} ${FOCUS}
                      ${on ? `bg-[var(--bg-card)] text-[var(--text-primary)] ${RAISED}` : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                    <Icon size={16} strokeWidth={1.5} />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                )
              })}
            </div>
          )}
          <button onClick={() => setAddOpen(true)}
            className={`h-10 inline-flex items-center gap-2 px-4 rounded-xl text-sm font-medium bg-[#FEA500] text-[#1f1300] hover:bg-[#f09c00] transition-colors duration-150 ${EASE} ${FOCUS}`}>
            <Plus size={16} strokeWidth={1.5} />
            Add stock
          </button>
        </div>
      </div>

      {/* Summary */}
      {!loading && items.length > 0 && (
        <dl className={`${PANEL} grid grid-cols-2 sm:grid-cols-4 divide-[var(--bg-border)] sm:divide-x`}>
          {[
            { label: 'Symbols', val: items.length,    color: undefined },
            { label: 'Up today', val: gainers,        color: gainers ? '#16a34a' : undefined },
            { label: 'Down today', val: losers,       color: losers ? '#dc2626' : undefined },
            { label: 'Sectors', val: bySector.length, color: undefined },
          ].map(c => (
            <div key={c.label} className="px-5 py-4 sm:px-6">
              <dt className="text-[13px] text-[var(--text-secondary)]">{c.label}</dt>
              <dd className={`${FIG} text-[30px] leading-[1.15] mt-1 ${c.color ? '' : 'text-[var(--text-primary)]'}`} style={c.color ? { color: c.color } : undefined}>{c.val}</dd>
            </div>
          ))}
        </dl>
      )}

      {loading ? (
        <div className={`${PANEL} p-5 space-y-3`}>
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="h-8 rounded-lg bg-[var(--bg-hover)]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className={`${PANEL} text-center px-6 py-16`}>
          <BookmarkPlus size={18} strokeWidth={1.5} className="mx-auto mb-4 text-[var(--text-secondary)]" />
          <p className={`${serif.className} text-[24px] leading-tight text-[var(--text-primary)]`}>Your Watchlist Is Empty</p>
          <p className="text-sm mt-2 mb-6 text-[var(--text-secondary)]">
            Add stocks here, or use the + button on the Stocks page, to follow their prices
          </p>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <button onClick={() => setAddOpen(true)}
              className={`h-10 inline-flex items-center gap-2 px-4 rounded-xl text-sm font-medium bg-[#FEA500] text-[#1f1300] hover:bg-[#f09c00] transition-colors duration-150 ${EASE} ${FOCUS}`}>
              <Plus size={16} strokeWidth={1.5} /> Add stock
            </button>
            <Link href="/stocks"
              className={`h-10 inline-flex items-center gap-2 px-4 rounded-xl text-sm border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
              Browse stocks <ArrowRight size={16} strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      ) : view === 'list' ? (
        /* ── List view ── */
        <div className={`${PANEL} p-4 sm:p-5 overflow-x-auto`}>
          <table className="w-full min-w-[760px] text-[13px] table-fixed">
            <TableHead sortable />
            <tbody>
              {sortRows(items).map(item => <Row key={item.id} item={item} />)}
            </tbody>
          </table>
        </div>
      ) : (
        /* ── Sector view ── */
        <div className="space-y-6">
          {bySector.map(([sectorCode, sectorItems]) => {
            const sUp   = sectorItems.filter(i => i.changePct > 0).length
            const sDown = sectorItems.filter(i => i.changePct < 0).length
            return (
              <section key={sectorCode} className={`${PANEL} p-4 sm:p-5`}>
                <header className="flex items-baseline justify-between gap-3 px-1 mb-4">
                  <h2 className="flex items-baseline gap-3 min-w-0">
                    <span className={`${serif.className} text-[22px] leading-tight text-[var(--text-primary)] truncate`}>
                      {sectorLabel(sectorCode === '__other' ? '' : sectorCode)}
                    </span>
                    <span className="text-[13px] tabular-nums text-[var(--text-secondary)]">
                      {sectorItems.length} {sectorItems.length === 1 ? 'stock' : 'stocks'}
                    </span>
                  </h2>
                  <p className="text-[13px] tabular-nums shrink-0 text-[var(--text-secondary)]">
                    {sUp > 0 && <span style={{ color: '#16a34a' }}>{sUp} up</span>}
                    {sUp > 0 && sDown > 0 && <span> · </span>}
                    {sDown > 0 && <span style={{ color: '#dc2626' }}>{sDown} down</span>}
                  </p>
                </header>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-[13px] table-fixed">
                    <TableHead />
                    <tbody>
                      {sectorItems.map(item => <Row key={item.id} item={item} />)}
                    </tbody>
                  </table>
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

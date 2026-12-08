'use client'

// Step 1 of the popup: search and pick a stock.
// Buy = every stock, Sell = your holdings, Split / Dividend = your holdings first, then every other stock.
import { useMemo, type RefObject } from 'react'
import { Plus, Search, Loader2 } from 'lucide-react'
import SymbolLogo from '@/components/ui/SymbolLogo'
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'
import { formatPrice } from '@/lib/utils/format'
import { EASE, FOCUS } from '@/lib/ui/editorial'
import type { StockQuote } from '@/types/market'
import type { EnrichedHolding, Picked, TxKind } from '../types'
import { PRIMARY } from '../styles'
import { fromQuote, fromHolding } from './picked'

// Step 1 rows
function QuotePick({ x, onPick }: { x: StockQuote; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick}
      className={`group w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
      <SymbolLogo symbol={x.symbol} size={28} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
          {x.symbol}
          {isKMI(x.indexKeys, x.symbol) && <KMIBadge />}
        </p>
        <p className="text-xs font-medium truncate" style={{ color: 'var(--text-secondary)' }}>{x.name}</p>
      </div>
      <span className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>{x.price ? formatPrice(x.price) : ''}</span>
      <span className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] border border-[var(--bg-border)] text-[var(--text-primary)] group-hover:border-[#986300] dark:group-hover:border-[#FEA500] transition-colors duration-150`}>
        <Plus size={16} strokeWidth={1.5} /> Select
      </span>
    </button>
  )
}
function HoldingPick({ h, onPick }: { h: EnrichedHolding; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick}
      className={`group w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
      <SymbolLogo symbol={h.symbol} size={28} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
          {h.symbol}
          {isKMI(h.indexKeys, h.symbol) && <KMIBadge />}
        </p>
        <p className="text-xs font-medium truncate" style={{ color: 'var(--text-secondary)' }}>{h.name}</p>
      </div>
      <span className="text-right shrink-0">
        <span className="block text-xs tabular-nums font-medium" style={{ color: 'var(--text-primary)' }}>{h.quantity.toLocaleString()} sh</span>
        <span className="block text-[10.5px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>Avg Rs {h.average_price.toFixed(2)}</span>
      </span>
      <span className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] border border-[var(--bg-border)] text-[var(--text-primary)] group-hover:border-[#986300] dark:group-hover:border-[#FEA500] transition-colors duration-150`}>
        <Plus size={16} strokeWidth={1.5} /> Select
      </span>
    </button>
  )
}

export default function StockPicker({ kind, quotes, holdings, search, setSearch, inputRef, onPick, onBuyInstead }: {
  kind:     TxKind
  quotes:   StockQuote[]
  holdings: EnrichedHolding[]
  search:   string
  setSearch: (s: string) => void
  inputRef: RefObject<HTMLInputElement>
  onPick:   (p: Picked) => void
  onBuyInstead: () => void
}) {
  const quoteResults = useMemo(() => {
    const s = search.trim().toUpperCase()
    if (!s) return quotes.slice(0, 30)
    const starts = quotes.filter(x => x.symbol.startsWith(s))
    const rest   = quotes.filter(x => !x.symbol.startsWith(s) &&
      (x.symbol.includes(s) || (x.name ?? '').toUpperCase().includes(s)))
    return [...starts, ...rest].slice(0, 50)
  }, [search, quotes])
  const holdingResults = useMemo(() => {
    const s = search.trim().toUpperCase()
    return holdings.filter(h => !s || h.symbol.includes(s) || h.name.toUpperCase().includes(s))
  }, [search, holdings])
  const otherResults = useMemo(() => {
    const heldSet = new Set(holdings.map(h => h.symbol))
    return quoteResults.filter(q => !heldSet.has(q.symbol))
  }, [quoteResults, holdings])
  const anyStock = kind === 'split' || kind === 'dividend'

  const pickQuote   = (x: StockQuote) => onPick(fromQuote(x, holdings))
  const pickHolding = (h: EnrichedHolding) => onPick(fromHolding(h))
  const muted = { color: 'var(--text-secondary)' }

  return (
    <>
      {/* Search, same as Watchlist */}
      <div className="px-5 py-4 shrink-0">
        <div className="flex items-center gap-2 px-3 h-10 rounded-xl border transition-colors duration-150 focus-within:border-[#986300] dark:focus-within:border-[#FEA500]"
          style={{ background: 'var(--bg-hover)', borderColor: 'var(--bg-border)' }}>
          <Search size={16} strokeWidth={1.5} style={muted} />
          <input ref={inputRef} value={search} onChange={e => setSearch(e.target.value)} aria-label="Search stocks"
            placeholder={kind === 'sell' ? 'Search your holdings' : 'Search'}
            className="flex-1 bg-transparent outline-none text-sm"
            style={{ color: 'var(--text-primary)' }} />
        </div>
      </div>

      {/* Results */}
      <div className="overflow-y-auto px-3 pb-3">
        {kind === 'buy' ? (
          quotes.length === 0 ? (
            <div className="py-10 flex justify-center"><Loader2 size={18} strokeWidth={1.5} className="animate-spin" style={muted} /></div>
          ) : quoteResults.length === 0 ? (
            <p className="py-10 text-center text-xs" style={muted}>No stocks match “{search}”</p>
          ) : quoteResults.map(x => <QuotePick key={x.symbol} x={x} onPick={() => pickQuote(x)} />)
        ) : anyStock ? (
          <>
            {holdingResults.length > 0 && (
              <p className="px-2 pt-1 pb-2 text-[13px]" style={muted}>Your holdings</p>
            )}
            {holdingResults.map(h => <HoldingPick key={h.id} h={h} onPick={() => pickHolding(h)} />)}
            {otherResults.length > 0 && (
              <p className="px-2 pt-4 pb-2 text-[13px] flex items-center justify-between gap-2" style={muted}>
                All other stocks <span className="text-[12px]">Recorded only, not added to Buy</span>
              </p>
            )}
            {otherResults.map(x => <QuotePick key={x.symbol} x={x} onPick={() => pickQuote(x)} />)}
            {holdingResults.length === 0 && otherResults.length === 0 && (
              <p className="py-10 text-center text-xs" style={muted}>
                {quotes.length === 0 ? 'Loading stocks…' : <>No stocks match “{search}”</>}
              </p>
            )}
          </>
        ) : holdings.length === 0 ? (
          <div className="py-10 px-6 text-center">
            <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>You don&apos;t hold any stocks yet</p>
            <p className="text-xs mt-1" style={muted}>Buy a stock first, then you can record a sale for it.</p>
            <button type="button" onClick={onBuyInstead}
              className={`mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-medium transition-colors duration-150 ${PRIMARY}`}>
              <Plus size={16} strokeWidth={1.5} /> Buy a stock
            </button>
          </div>
        ) : holdingResults.length === 0 ? (
          <p className="py-10 text-center text-xs" style={muted}>No holdings match “{search}”</p>
        ) : holdingResults.map(h => <HoldingPick key={h.id} h={h} onPick={() => pickHolding(h)} />)}
      </div>
    </>
  )
}

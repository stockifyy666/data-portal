import type { StockQuote } from '@/types/market'
import type { EnrichedHolding, Picked } from '../types'

export const fromQuote = (q: StockQuote, holdings: EnrichedHolding[]): Picked =>
  ({ symbol: q.symbol, name: q.name ?? q.symbol, price: q.price, indexKeys: q.indexKeys, holding: holdings.find(h => h.symbol === q.symbol) })

export const fromHolding = (h: EnrichedHolding): Picked =>
  ({ symbol: h.symbol, name: h.name, price: h.ltp, indexKeys: h.indexKeys, holding: h })

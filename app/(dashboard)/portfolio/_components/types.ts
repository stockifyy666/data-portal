// Shared portfolio types

export interface Holding {
  id: string
  symbol: string
  quantity: number
  avg_buy_price: number
  updated_at: string
  portfolio_id?: string
}

export interface EnrichedHolding extends Holding {
  name: string
  ltp: number
  prevClose: number
  average_price: number
  indexKeys?: string[]
  sector?: string
  /** Shares bought today and their average cost incl. commission: their "Today" P&L counts from that cost, not yesterday's close */
  todayQty?: number
  todayAvg?: number
}

/** A sale (shown on the Sell tab) */
export interface Transaction {
  id: string
  symbol: string
  quantity: number
  buy_price: number
  sell_price: number
  commission: number
  sold_at: string
}

/** Buy / split / dividend records (sales stay in `Transaction`) */
export interface PortfolioEvent {
  id: string; type: 'BUY' | 'SPLIT' | 'DIVIDEND'; symbol: string; date: string
  quantity?: number; price?: number; commission?: number; opening?: boolean        // BUY
  external?: boolean                                                                // split / dividend on a stock not in holdings
  ratioOld?: number; ratioNew?: number                                              // SPLIT
  qtyBefore?: number; qtyAfter?: number; avgBefore?: number; avgAfter?: number
  perShare?: number; shares?: number; taxPct?: number; gross?: number; net?: number // DIVIDEND
}

/** One line of the demo cash account. amount is signed: + money in, - money out */
export interface CashEntry {
  id: string
  type: 'DEPOSIT' | 'WITHDRAW' | 'BUY' | 'SELL' | 'DIVIDEND' | 'EDIT'   // EDIT: cost difference after editing a holding
  amount: number
  date: string
  symbol?: string
  ref?: string        // id of the sale or dividend this cash came from, so deleting it can take the cash back
}

export type CashKind = 'deposit' | 'withdraw'

export type TxKind = 'buy' | 'sell' | 'split' | 'dividend'

/** Page tabs. 'holdings' is labelled Buy, 'history' is labelled Sell */
export type PortfolioTab = 'holdings' | 'history' | 'split' | 'dividend' | 'cash'

/** The stock chosen in step 1 of the transaction popup */
export type Picked = { symbol: string; name: string; price: number; indexKeys?: string[]; holding?: EnrichedHolding }

export type OnBuy      = (symbol: string, qty: number, price: number, commission: number, date: string) => Promise<void>
export type OnSell     = (holdingId: string, qty: number, sellPrice: number, commission: number, date: string) => Promise<void>
// holdingId is null for a stock you don't hold: the record is kept, your holdings are not touched
export type OnSplit    = (symbol: string, holdingId: string | null, oldShares: number, newShares: number, sharesHeld: number | null, date: string) => Promise<void>
export type OnEditHolding = (holdingId: string, qty: number, avgPrice: number, date: string) => Promise<void>
export type OnCash     = (kind: CashKind, amount: number) => Promise<void>
export type OnDividend = (symbol: string, holdingId: string | null, perShare: number, shares: number, taxPct: number, date: string) => Promise<void>

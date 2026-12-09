// Number and date formatting used across the portfolio page

// Short amount: 1.25K · 3.40M · 12.08B · 43.60T (keeps big portfolios readable)
export function compact(n: number, digits = 2) {
  const abs = Math.abs(n)
  const units: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]
  for (const [v, u] of units) if (abs >= v) return `${(n / v).toFixed(digits)}${u}`
  return n.toLocaleString('en-US', { maximumFractionDigits: digits })
}

export function fmtPKR(n: number) {
  return `Rs ${compact(n, 2)}`
}

/** Full amount with paisa, for the cash balance: Rs 1,000,000.00 */
export function fmtCash(n: number) {
  return `Rs ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function fmtDate(iso: string) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** Today as YYYY-MM-DD in local time */
export const todayStr = () => new Date().toLocaleDateString('en-CA')

/** Chosen YYYY-MM-DD as an ISO time (now, when it is today) */
export function dateISO(d: string) {
  return d === todayStr() ? new Date().toISOString() : new Date(`${d}T12:00:00`).toISOString()
}

/** Cost, value and P&L for one holding at the latest price.
 *  Today's P&L: shares held before today move from yesterday's close; shares bought today
 *  move from what you paid for them (you didn't own them at yesterday's close). */
export function holdingMetrics(h: { quantity: number; average_price: number; ltp: number; prevClose: number; todayQty?: number; todayAvg?: number }) {
  const cost     = h.quantity * h.average_price
  const mktVal   = h.quantity * h.ltp
  const pnl      = mktVal - cost
  const pnlPct   = cost > 0 ? (pnl / cost) * 100 : 0
  const newQty   = Math.min(h.todayQty ?? 0, h.quantity)
  // Whole holding bought today: Today = P&L (uses the holding's own average, which also
  // reflects any sells, edits or undone sales made today)
  const todayPnl = newQty >= h.quantity
    ? h.quantity * (h.ltp - h.average_price)
    : (h.quantity - newQty) * (h.ltp - h.prevClose) + (newQty > 0 ? newQty * (h.ltp - (h.todayAvg ?? h.average_price)) : 0)
  return { cost, mktVal, pnl, pnlPct, todayPnl, up: pnl >= 0, todayUp: todayPnl >= 0 }
}

/** Realized P&L and return for one sale */
export function saleMetrics(t: { quantity: number; buy_price: number; sell_price: number; commission: number }) {
  const cost      = t.quantity * t.buy_price
  const realized  = (t.quantity * t.sell_price - t.commission) - cost
  const returnPct = cost > 0 ? (realized / cost) * 100 : 0
  return { realized, returnPct, isProfit: realized >= 0 }
}

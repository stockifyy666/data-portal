// Layout-test mode. While DEMO is true the page never calls /api/portfolio: holdings,
// sales and events are kept in this browser's localStorage only. Set to false once
// the Supabase tables (migration 016) exist.
import type { Holding, Transaction, PortfolioEvent, CashEntry } from './types'

export const DEMO = true
const DEMO_KEY = 'pf-demo-v1'

export type DemoStore = { holdings: Holding[]; transactions: Transaction[]; events?: PortfolioEvent[]; cash?: CashEntry[]; buysSeeded?: boolean }

export function demoRead(): DemoStore {
  try { return JSON.parse(localStorage.getItem(DEMO_KEY) || '') } catch { return { holdings: [], transactions: [], events: [], cash: [] } }
}

export function demoWrite(d: DemoStore) { try { localStorage.setItem(DEMO_KEY, JSON.stringify(d)) } catch {} }

/** Same as demoRead, but the first time it adds an "opening" Buy record for each existing holding */
export function demoReadSeeded(): DemoStore {
  const d = demoRead()
  if (!d.buysSeeded) {
    const opening: PortfolioEvent[] = (d.holdings ?? []).map(h => ({
      id: `demo-open-${h.id}`, type: 'BUY', symbol: h.symbol, date: h.updated_at,
      quantity: h.quantity, price: h.avg_buy_price, commission: 0, opening: true,
    }))
    d.events = [...(d.events ?? []), ...opening]; d.buysSeeded = true
    demoWrite(d)
  }
  return d
}

/** Cash left in the demo account (deposits + sales + dividends - buys - withdrawals) */
export function cashBalance(d: DemoStore) {
  return Math.round((d.cash ?? []).reduce((a, c) => a + c.amount, 0) * 100) / 100
}

/** Add one line to the cash account (newest first) */
export function addCash(d: DemoStore, entry: Omit<CashEntry, 'id'>) {
  d.cash = [{ id: `demo-cash-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...entry }, ...(d.cash ?? [])]
}

// Saved portfolio (Supabase). Each signed-in user only ever sees their own rows (row level
// security), and every change goes through one database function per action, so cash,
// holdings and records always move together. Tables and functions:
// supabase/migrations/017_portfolio_cash_and_events.sql
import { createClient } from '@/lib/supabase/client'
import type { Holding, Transaction, PortfolioEvent, CashEntry } from './types'

// The generated Database types don't include the portfolio tables yet
const db = () => createClient() as any
const n  = (v: unknown) => (v == null ? undefined : Number(v))

/** Holdings, sales, buy / split / dividend records and the cash account for the signed-in user */
export async function loadAll(): Promise<{ holdings: Holding[]; transactions: Transaction[]; events: PortfolioEvent[]; cash: CashEntry[] }> {
  const s = db()
  const [h, t, e, c] = await Promise.all([
    s.from('portfolio_holdings').select('id, portfolio_id, symbol, quantity, avg_buy_price, updated_at').order('updated_at', { ascending: false }),
    s.from('portfolio_transactions').select('id, symbol, quantity, price, buy_price, commission, transaction_date').eq('type', 'SELL').order('transaction_date', { ascending: false }),
    s.from('portfolio_events').select('*').order('event_date', { ascending: false }),
    s.from('portfolio_cash').select('id, type, amount, symbol, ref_id, entry_date').order('created_at', { ascending: false }),
  ])
  const failed = [h, t, e, c].find(r => r.error)
  if (failed) {
    // 42P01 = table missing: the SQL file hasn't been run in Supabase yet
    throw new Error(failed.error.code === '42P01' || /does not exist|schema cache/i.test(failed.error.message)
      ? 'Portfolio storage is not set up yet. Run 017_portfolio_cash_and_events.sql in Supabase.'
      : failed.error.message)
  }

  return {
    holdings: (h.data ?? []).map((r: any): Holding => ({
      id: r.id, portfolio_id: r.portfolio_id, symbol: r.symbol,
      quantity: Number(r.quantity), avg_buy_price: Number(r.avg_buy_price), updated_at: r.updated_at,
    })),
    transactions: (t.data ?? []).map((r: any): Transaction => ({
      id: r.id, symbol: r.symbol, quantity: Number(r.quantity),
      buy_price: Number(r.buy_price ?? r.price), sell_price: Number(r.price),
      commission: Number(r.commission ?? 0), sold_at: r.transaction_date,
    })),
    events: (e.data ?? []).map((r: any): PortfolioEvent => ({
      id: r.id, type: r.type, symbol: r.symbol, date: r.event_date, external: r.external,
      quantity: n(r.quantity), price: n(r.price), commission: n(r.commission), opening: r.opening,
      ratioOld: n(r.ratio_old), ratioNew: n(r.ratio_new),
      qtyBefore: n(r.qty_before), qtyAfter: n(r.qty_after), avgBefore: n(r.avg_before), avgAfter: n(r.avg_after),
      perShare: n(r.per_share), shares: n(r.shares), taxPct: n(r.tax_pct), gross: n(r.gross), net: n(r.net),
    })),
    cash: (c.data ?? []).map((r: any): CashEntry => ({
      id: r.id, type: r.type, amount: Number(r.amount), symbol: r.symbol ?? undefined,
      ref: r.ref_id ?? undefined, date: r.entry_date,
    })),
  }
}

/** Call one of the pf_* database functions; its error message (e.g. "Not enough cash…") is thrown as is */
export async function rpc(fn: string, args: Record<string, unknown> = {}) {
  const { data, error } = await db().rpc(fn, args)
  if (error) throw new Error(error.message)
  return data
}

/** Wipe the signed-in user's whole portfolio. Deleting the portfolio row removes its holdings,
 *  sales, events and cash (on delete cascade); a fresh empty one is made on the next action. */
export async function resetPortfolio() {
  const s = db()
  const { data: { user } } = await s.auth.getUser()
  if (!user) throw new Error('Please sign in again')
  const { error } = await s.from('portfolios').delete().eq('user_id', user.id)
  if (error) throw new Error(error.message)
}

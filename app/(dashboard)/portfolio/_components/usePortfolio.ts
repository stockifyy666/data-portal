'use client'

// All portfolio data and actions: loading, buy, sell, split, dividend, cash, edit, delete.
// Saved per user in Supabase (db.ts). While DEMO is on (demoStore.ts) it is kept in this browser only.
import { useState, useEffect, useCallback, useMemo } from 'react'
import toast from 'react-hot-toast'
import { cachedFetch } from '@/lib/utils/clientCache'
import type { StockQuote } from '@/types/market'
import type { Holding, EnrichedHolding, Transaction, PortfolioEvent, PortfolioTab, CashEntry, CashKind } from './types'
import { fmtPKR, fmtCash, dateISO, todayStr } from './format'
import { DEMO, demoRead, demoReadSeeded, demoWrite, cashBalance, addCash } from './demoStore'
import { loadAll, rpc, resetPortfolio } from './db'

export function usePortfolio(_activeTab?: PortfolioTab) {
  const [holdings,      setHoldings]      = useState<EnrichedHolding[]>([])
  const [transactions,  setTransactions]  = useState<Transaction[]>([])
  const [events,        setEvents]        = useState<PortfolioEvent[]>([])
  const [cashLog,       setCashLog]       = useState<CashEntry[]>([])
  const [quotes,        setQuotes]        = useState<StockQuote[]>([])
  const [kse100Chg,     setKse100Chg]     = useState<number | null>(null)
  const [loading,       setLoading]       = useState(true)
  const [histLoading]                     = useState(false)
  const [error,         setError]         = useState('')
  const [deleting,      setDeleting]      = useState<string | null>(null)

  const enrich = useCallback((raw: Holding[], qs: StockQuote[], evs: PortfolioEvent[] = []): EnrichedHolding[] => {
    const map = Object.fromEntries(qs.map(q => [q.symbol, q]))
    // Today's buys per stock (quantity and cost incl. commission)
    const today = todayStr(), bought = new Map<string, { qty: number; cost: number }>()
    for (const e of evs) {
      if (e.type !== 'BUY' || e.opening || !e.quantity || !e.price) continue
      if (new Date(e.date).toLocaleDateString('en-CA') !== today) continue
      const b = bought.get(e.symbol) ?? { qty: 0, cost: 0 }
      b.qty += e.quantity; b.cost += e.quantity * e.price + (e.commission ?? 0)
      bought.set(e.symbol, b)
    }
    return raw.map(h => {
      const b = bought.get(h.symbol)
      return ({
      ...(b ? { todayQty: Math.min(b.qty, h.quantity), todayAvg: b.cost / b.qty } : {}),
      ...h,
      name:          map[h.symbol]?.name      ?? h.symbol,
      ltp:           map[h.symbol]?.price     ?? 0,
      prevClose:     map[h.symbol]?.lastClose ?? 0,
      average_price: h.avg_buy_price,
      indexKeys:     map[h.symbol]?.indexKeys,
      sector:        map[h.symbol]?.sector,
    })
    })
  }, [])

  // quiet = refresh after an action without showing the loading skeleton again
  async function loadData(quiet = false) {
    if (!quiet) setLoading(true)
    setError('')
    try {
      const [saved, quotesJson, indicesJson] = await Promise.all([
        DEMO ? Promise.resolve(demoReadSeeded()) : loadAll(),
        cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 5 * 60_000),
        cachedFetch<{ indices: { id: string; changePct: number }[] }>('/api/market/indices', 5 * 60_000).catch(() => ({ indices: [] })),
      ])
      const kse100 = indicesJson.indices?.find((i: any) => i.key === 'KSE100')
      if (kse100) setKse100Chg(kse100.changePct)
      const qs: StockQuote[] = quotesJson.quotes ?? []
      setQuotes(qs)
      setHoldings(enrich(saved.holdings, qs, saved.events ?? []))
      setTransactions(saved.transactions ?? [])
      setEvents(saved.events ?? [])
      setCashLog(saved.cash ?? [])
    } catch (e: any) {
      setError(e.message ?? 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }
  const refresh = () => loadData(true)

  useEffect(() => { loadData() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleAdd(symbol: string, qty: number, price: number, commission: number, date: string) {
    if (!DEMO) {
      await rpc('pf_buy', { p_symbol: symbol, p_qty: qty, p_price: price, p_commission: commission, p_date: dateISO(date) })
      toast.success(`${symbol} added to portfolio`); await refresh(); return
    }
    const effectivePrice = commission > 0 ? (qty * price + commission) / qty : price
    {
      const d = demoRead()
      const total = qty * price + commission, have = cashBalance(d)
      if (total > have + 0.005) {
        throw new Error(have <= 0
          ? 'Your cash balance is empty. Deposit demo cash first'
          : `Not enough cash: this costs ${fmtCash(total)} and you have ${fmtCash(have)}`)
      }
      addCash(d, { type: 'BUY', amount: -total, date: dateISO(date), symbol })
      const ex = d.holdings.find(h => h.symbol === symbol)
      if (ex) {
        const q = ex.quantity + qty
        ex.avg_buy_price = (ex.quantity * ex.avg_buy_price + qty * effectivePrice) / q
        ex.quantity = q; ex.updated_at = dateISO(date)
      } else {
        d.holdings.push({ id: `demo-${Date.now()}`, symbol, quantity: qty, avg_buy_price: effectivePrice, updated_at: dateISO(date) })
      }
      d.events = [{ id: `demo-ev-${Date.now()}`, type: 'BUY' as const, symbol, date: dateISO(date), quantity: qty, price, commission }, ...(d.events ?? [])]
      demoWrite(d); toast.success(`${symbol} added to portfolio`); await refresh(); return
    }
  }

  async function handleSell(holdingId: string, qty: number, sellPrice: number, commission: number, date: string) {
    const holding = holdings.find(h => h.id === holdingId)
    if (!holding) throw new Error('Holding not found')
    if (!DEMO) {
      await rpc('pf_sell', { p_holding_id: holdingId, p_qty: qty, p_price: sellPrice, p_commission: commission, p_date: dateISO(date) })
      toast.success(`${holding.symbol} sale recorded`); await refresh(); return
    }
    {
      const d = demoRead()
      const txId = `demo-tx-${Date.now()}`
      d.transactions.unshift({ id: txId, symbol: holding.symbol, quantity: qty, buy_price: holding.average_price, sell_price: sellPrice, commission, sold_at: dateISO(date) })
      addCash(d, { type: 'SELL', amount: qty * sellPrice - commission, date: dateISO(date), symbol: holding.symbol, ref: txId })
      d.holdings = d.holdings.flatMap(h => h.id !== holdingId ? [h] : h.quantity - qty > 0 ? [{ ...h, quantity: h.quantity - qty }] : [])
      demoWrite(d); toast.success(`${holding.symbol} sale recorded`); await refresh(); return
    }
  }

  // Split: more (or fewer) shares at a proportionally lower (or higher) average; total cost unchanged.
  // For a stock you don't hold (holdingId null) only the record is kept.
  async function handleSplit(symbol: string, holdingId: string | null, oldShares: number, newShares: number, sharesHeld: number | null, date: string) {
    if (!DEMO) {
      await rpc('pf_split', { p_symbol: symbol, p_ratio_old: oldShares, p_ratio_new: newShares, p_shares_held: holdingId ? null : sharesHeld, p_date: dateISO(date) })
      toast.success(holdingId ? `${symbol} split ${oldShares}:${newShares} applied` : `${symbol} split ${oldShares}:${newShares} recorded`)
      await refresh(); return
    }
    const holding = holdingId ? holdings.find(h => h.id === holdingId) : undefined
    if (holdingId && !holding) throw new Error('Holding not found')
    const f = newShares / oldShares
    const d = demoRead()
    if (holding) {
      d.holdings = d.holdings.map(h => h.id !== holdingId ? h
        : { ...h, quantity: +(h.quantity * f).toFixed(4), avg_buy_price: h.avg_buy_price / f, updated_at: dateISO(date) })
    }
    const before = holding ? holding.quantity : sharesHeld
    d.events = [{
      id: `demo-ev-${Date.now()}`, type: 'SPLIT' as const, symbol, date: dateISO(date), ratioOld: oldShares, ratioNew: newShares,
      external: !holding,
      qtyBefore: before ?? undefined, qtyAfter: before != null ? +(before * f).toFixed(4) : undefined,
      avgBefore: holding?.average_price, avgAfter: holding ? holding.average_price / f : undefined,
    }, ...(d.events ?? [])]
    demoWrite(d)
    toast.success(holding ? `${symbol} split ${oldShares}:${newShares} applied` : `${symbol} split ${oldShares}:${newShares} recorded`)
    await refresh()
  }

  // Dividend: cash received; holdings are unchanged (works for stocks you don't hold too)
  async function handleDividend(symbol: string, holdingId: string | null, perShare: number, shares: number, taxPct: number, date: string) {
    if (!DEMO) {
      await rpc('pf_dividend', { p_symbol: symbol, p_per_share: perShare, p_shares: shares, p_tax_pct: taxPct, p_date: dateISO(date) })
      toast.success(`${symbol} dividend of ${fmtPKR(perShare * shares * (1 - taxPct / 100))} added`)
      await refresh(); return
    }
    const gross = perShare * shares, net = gross * (1 - taxPct / 100)
    const d = demoRead()
    const evId = `demo-ev-${Date.now()}`
    d.events = [{ id: evId, type: 'DIVIDEND' as const, symbol, date: dateISO(date), perShare, shares, taxPct, gross, net, external: !holdingId }, ...(d.events ?? [])]
    if (holdingId) addCash(d, { type: 'DIVIDEND', amount: net, date: dateISO(date), symbol, ref: evId })   // paid into cash only for stocks you hold
    demoWrite(d); setEvents(d.events); setCashLog(d.cash ?? []); toast.success(`${symbol} dividend of ${fmtPKR(net)} added`)
  }

  // Edit a holding's quantity, average price or date. If it was bought with demo cash,
  // the difference in cost is taken from (or paid back to) the cash balance.
  async function handleEditHolding(holdingId: string, qty: number, avgPrice: number, date: string) {
    if (!DEMO) {
      await rpc('pf_edit_holding', { p_holding_id: holdingId, p_qty: qty, p_avg_price: avgPrice, p_date: dateISO(date) })
      toast.success('Holding updated'); await refresh(); return
    }
    if (!(qty > 0))      throw new Error('Enter a valid quantity')
    if (!(avgPrice > 0)) throw new Error('Enter a valid average price')
    const d = demoRead()
    const h = d.holdings.find(x => x.id === holdingId)
    if (!h) throw new Error('Holding not found')
    const diff = qty * avgPrice - h.quantity * h.avg_buy_price          // + costs more, - costs less
    const paidWithCash = (d.cash ?? []).some(c => c.type === 'BUY' && c.symbol === h.symbol)
    if (paidWithCash && Math.abs(diff) >= 0.01) {
      const have = cashBalance(d)
      if (diff > have + 0.005) throw new Error(`This edit costs ${fmtCash(diff)} more and you have ${fmtCash(have)} in cash`)
      addCash(d, { type: 'EDIT', amount: -diff, date: new Date().toISOString(), symbol: h.symbol })
    }
    h.quantity = qty; h.avg_buy_price = avgPrice; h.updated_at = dateISO(date)
    demoWrite(d)
    toast.success(`${h.symbol} updated`)
    await refresh()
  }

  // Delete a sale = undo it: the shares go back into your holdings and the sale's cash is taken back
  async function handleDeleteSale(txId: string) {
    if (!DEMO) {
      await rpc('pf_delete_sale', { p_tx_id: txId })
      toast.success('Sale deleted, shares back in holdings'); await refresh(); return
    }
    const d = demoRead()
    const t = d.transactions.find(x => x.id === txId)
    if (!t) throw new Error('Sale not found')
    const proceeds = t.quantity * t.sell_price - t.commission
    const cashEntry = (d.cash ?? []).find(c => c.ref === txId)
      ?? (d.cash ?? []).find(c => c.type === 'SELL' && !c.ref && c.symbol === t.symbol && Math.abs(c.amount - proceeds) < 0.01)
    if (cashEntry) {
      const have = cashBalance(d)
      if (cashEntry.amount > have + 0.005) {
        throw new Error(`This sale paid ${fmtCash(cashEntry.amount)} into cash but you have ${fmtCash(have)} left. Deposit more to undo it`)
      }
      d.cash = (d.cash ?? []).filter(c => c.id !== cashEntry.id)
    }
    const ex = d.holdings.find(h => h.symbol === t.symbol)
    if (ex) {
      const q = ex.quantity + t.quantity
      ex.avg_buy_price = (ex.quantity * ex.avg_buy_price + t.quantity * t.buy_price) / q
      ex.quantity = q
    } else {
      d.holdings.push({ id: `demo-${Date.now()}`, symbol: t.symbol, quantity: t.quantity, avg_buy_price: t.buy_price, updated_at: t.sold_at })
    }
    d.transactions = d.transactions.filter(x => x.id !== txId)
    demoWrite(d)
    toast.success(`${t.symbol} sale deleted, ${t.quantity.toLocaleString()} shares back in holdings`)
    await refresh()
  }

  // Delete a split = undo it on your holding (if you still hold the stock), then drop the record
  async function handleDeleteSplit(eventId: string) {
    if (!DEMO) {
      await rpc('pf_delete_split', { p_event_id: eventId })
      toast.success('Split deleted'); await refresh(); return
    }
    const d = demoRead()
    const e = (d.events ?? []).find(x => x.id === eventId)
    if (!e) throw new Error('Split not found')
    const f = (e.ratioNew ?? 1) / (e.ratioOld ?? 1)
    const held = !e.external && d.holdings.some(h => h.symbol === e.symbol)
    if (held && f > 0) {
      d.holdings = d.holdings.map(h => h.symbol !== e.symbol ? h
        : { ...h, quantity: +(h.quantity / f).toFixed(4), avg_buy_price: h.avg_buy_price * f })
    }
    d.events = (d.events ?? []).filter(x => x.id !== eventId)
    demoWrite(d)
    toast.success(held ? `${e.symbol} split undone, holding restored` : `${e.symbol} split deleted`)
    await refresh()
  }

  // Delete a dividend: drop the record and take its cash back out of the balance
  async function handleDeleteDividend(eventId: string) {
    if (!DEMO) {
      await rpc('pf_delete_dividend', { p_event_id: eventId })
      toast.success('Dividend deleted'); await refresh(); return
    }
    const d = demoRead()
    const e = (d.events ?? []).find(x => x.id === eventId)
    if (!e) throw new Error('Dividend not found')
    const cashEntry = (d.cash ?? []).find(c => c.ref === eventId)
      ?? (e.external ? undefined : (d.cash ?? []).find(c => c.type === 'DIVIDEND' && !c.ref && c.symbol === e.symbol && Math.abs(c.amount - (e.net ?? 0)) < 0.01))
    if (cashEntry) {
      const have = cashBalance(d)
      if (cashEntry.amount > have + 0.005) {
        throw new Error(`This dividend paid ${fmtCash(cashEntry.amount)} into cash but you have ${fmtCash(have)} left. Deposit more to delete it`)
      }
      d.cash = (d.cash ?? []).filter(c => c.id !== cashEntry.id)
    }
    d.events = (d.events ?? []).filter(x => x.id !== eventId)
    demoWrite(d); setEvents(d.events); setCashLog(d.cash ?? [])
    toast.success(`${e.symbol} dividend deleted`)
  }

  // Deposit or withdraw demo cash
  async function handleCash(kind: CashKind, amount: number) {
    if (!(amount > 0)) throw new Error('Enter an amount above zero')
    if (!DEMO) {
      await rpc(kind === 'deposit' ? 'pf_deposit' : 'pf_withdraw', { p_amount: amount })
      toast.success(kind === 'deposit' ? `${fmtCash(amount)} deposited` : `${fmtCash(amount)} withdrawn`)
      await refresh(); return
    }
    const d = demoRead(), have = cashBalance(d)
    if (kind === 'withdraw' && amount > have + 0.005) throw new Error(`You can withdraw up to ${fmtCash(have)}`)
    addCash(d, { type: kind === 'deposit' ? 'DEPOSIT' : 'WITHDRAW', amount: kind === 'deposit' ? amount : -amount, date: new Date().toISOString() })
    demoWrite(d); setCashLog(d.cash ?? [])
    toast.success(kind === 'deposit' ? `${fmtCash(amount)} deposited` : `${fmtCash(amount)} withdrawn`)
  }

  async function handleDelete(holdingId: string) {
    if (DEMO) {
      const d = demoRead(); d.holdings = d.holdings.filter(h => h.id !== holdingId); demoWrite(d)
      setHoldings(prev => prev.filter(h => h.id !== holdingId)); toast.success('Holding removed'); return
    }
    setDeleting(holdingId)
    try {
      await rpc('pf_delete_holding', { p_holding_id: holdingId })
      setHoldings(prev => prev.filter(h => h.id !== holdingId))
      toast.success('Holding removed')
    } catch (e: any) { toast.error(e.message ?? 'Failed to remove holding') }
    finally { setDeleting(null) }
  }

  const byDate = (a: PortfolioEvent, b: PortfolioEvent) => b.date.localeCompare(a.date)
  const splitEvents = useMemo(() => events.filter(e => e.type === 'SPLIT').sort(byDate), [events])
  const divEvents   = useMemo(() => events.filter(e => e.type === 'DIVIDEND').sort(byDate), [events])
  const cash        = useMemo(() => Math.round(cashLog.reduce((a, c) => a + c.amount, 0) * 100) / 100, [cashLog])

  // Reset = start over: everything (holdings, records, cash) is deleted
  async function handleResetPortfolio() {
    if (DEMO) demoWrite({ holdings: [], transactions: [], events: [], cash: [] } as any)
    else await resetPortfolio()
    toast.success('Portfolio reset')
    await refresh()
  }

  return {
    holdings, transactions, splitEvents, divEvents, quotes, kse100Chg, cash, cashLog,
    loading, histLoading, error, deleting,
    handleAdd, handleSell, handleSplit, handleDividend, handleDelete, handleCash, handleEditHolding, handleDeleteSale, handleDeleteSplit, handleDeleteDividend, handleResetPortfolio,
  }
}

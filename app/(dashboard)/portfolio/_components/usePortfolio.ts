'use client'

// All portfolio data and actions: loading, buy, sell, split, dividend, remove.
// While DEMO is on (see demoStore.ts) everything is kept in this browser only.
import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import toast from 'react-hot-toast'
import { cachedFetch } from '@/lib/utils/clientCache'
import type { StockQuote } from '@/types/market'
import type { Holding, EnrichedHolding, Transaction, PortfolioEvent, PortfolioTab, CashEntry, CashKind } from './types'
import { fmtPKR, fmtCash, dateISO } from './format'
import { DEMO, demoRead, demoReadSeeded, demoWrite, cashBalance, addCash } from './demoStore'

export function usePortfolio(activeTab: PortfolioTab) {
  const [holdings,      setHoldings]      = useState<EnrichedHolding[]>([])
  const [transactions,  setTransactions]  = useState<Transaction[]>([])
  const [events,        setEvents]        = useState<PortfolioEvent[]>([])
  const [cashLog,       setCashLog]       = useState<CashEntry[]>([])
  const [quotes,        setQuotes]        = useState<StockQuote[]>([])
  const [kse100Chg,     setKse100Chg]     = useState<number | null>(null)
  const [loading,       setLoading]       = useState(true)
  const [histLoading,   setHistLoading]   = useState(false)
  const [error,         setError]         = useState('')
  const [deleting,      setDeleting]      = useState<string | null>(null)
  const portfolioIdRef = useRef<string | null>(null)

  const enrich = useCallback((raw: Holding[], qs: StockQuote[]): EnrichedHolding[] => {
    const map = Object.fromEntries(qs.map(q => [q.symbol, q]))
    return raw.map(h => ({
      ...h,
      name:          map[h.symbol]?.name      ?? h.symbol,
      ltp:           map[h.symbol]?.price     ?? 0,
      prevClose:     map[h.symbol]?.lastClose ?? 0,
      average_price: h.avg_buy_price,
      indexKeys:     map[h.symbol]?.indexKeys,
      sector:        map[h.symbol]?.sector,
    }))
  }, [])

  async function loadData() {
    setLoading(true); setError('')
    try {
      const [portRes, quotesJson, indicesJson] = await Promise.all([
        DEMO ? Promise.resolve(null as unknown as Response) : fetch('/api/portfolio'),
        cachedFetch<{ quotes: StockQuote[] }>('/api/market/quotes', 5 * 60_000),
        cachedFetch<{ indices: { id: string; changePct: number }[] }>('/api/market/indices', 5 * 60_000).catch(() => ({ indices: [] })),
      ])
      const kse100 = indicesJson.indices?.find((i: any) => i.key === 'KSE100')
      if (kse100) setKse100Chg(kse100.changePct)
      if (DEMO) {
        const qs: StockQuote[] = quotesJson.quotes ?? []
        const d = demoReadSeeded()
        setQuotes(qs)
        setHoldings(enrich(d.holdings, qs))
        setTransactions(d.transactions ?? [])
        setEvents(d.events ?? [])
        setCashLog(d.cash ?? [])
        return
      }
      if (!portRes.ok) throw new Error('Failed to load portfolio')
      const portJson = await portRes.json()
      const rawHoldings: Holding[]  = portJson.data?.holdings ?? []
      const allQuotes: StockQuote[] = quotesJson.quotes ?? []

      // Stash portfolio_id for sell flow
      if (portJson.data?.portfolios?.[0]?.id) {
        portfolioIdRef.current = portJson.data.portfolios[0].id
      }

      // Also attach portfolio_id to each holding
      const enrichedRaw = rawHoldings.map(h => ({
        ...h,
        portfolio_id: portJson.data?.portfolios?.find(
          (p: any) => p.portfolio_holdings?.some((ph: any) => ph.id === h.id)
        )?.id ?? portfolioIdRef.current ?? '',
      }))

      setQuotes(allQuotes)
      setHoldings(enrich(enrichedRaw, allQuotes))
    } catch (e: any) {
      setError(e.message ?? 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  async function loadHistory() {
    if (DEMO) { setTransactions(demoRead().transactions); return }
    setHistLoading(true)
    try {
      const res = await fetch('/api/portfolio/history')
      if (!res.ok) return
      const json = await res.json()
      setTransactions(json.transactions ?? [])
    } finally {
      setHistLoading(false)
    }
  }

  useEffect(() => { loadData() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (activeTab === 'history' && transactions.length === 0) loadHistory()
  }, [activeTab]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleAdd(symbol: string, qty: number, price: number, commission: number, date: string) {
    const effectivePrice = commission > 0 ? (qty * price + commission) / qty : price
    if (DEMO) {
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
      demoWrite(d); toast.success(`${symbol} added to portfolio`); await loadData(); return
    }
    const res = await fetch('/api/portfolio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol, quantity: qty, averagePrice: effectivePrice }),
    })
    if (!res.ok) {
      const j = await res.json()
      toast.error(j.error ?? 'Failed to add holding')
      throw new Error(j.error ?? 'Failed to add holding')
    }
    toast.success(`${symbol} added to portfolio`)
    await loadData()
  }

  async function handleSell(holdingId: string, qty: number, sellPrice: number, commission: number, date: string) {
    const holding = holdings.find(h => h.id === holdingId)
    if (!holding) throw new Error('Holding not found')
    const portfolioId = holding.portfolio_id || portfolioIdRef.current || ''
    if (DEMO) {
      const d = demoRead()
      const txId = `demo-tx-${Date.now()}`
      d.transactions.unshift({ id: txId, symbol: holding.symbol, quantity: qty, buy_price: holding.average_price, sell_price: sellPrice, commission, sold_at: dateISO(date) })
      addCash(d, { type: 'SELL', amount: qty * sellPrice - commission, date: dateISO(date), symbol: holding.symbol, ref: txId })
      d.holdings = d.holdings.flatMap(h => h.id !== holdingId ? [h] : h.quantity - qty > 0 ? [{ ...h, quantity: h.quantity - qty }] : [])
      demoWrite(d); toast.success(`${holding.symbol} sale recorded`); await loadData(); return
    }
    const res = await fetch('/api/portfolio/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        holdingId,
        symbol:      holding.symbol,
        quantity:    qty,
        buyPrice:    holding.average_price,
        sellPrice,
        commission,
        portfolioId,
      }),
    })
    if (!res.ok) {
      const j = await res.json()
      toast.error(j.error ?? 'Failed to record sale')
      throw new Error(j.error ?? 'Failed to record sale')
    }
    toast.success(`${holding.symbol} sale recorded`)
    await loadData()
    setTransactions([])
  }

  // Split: more (or fewer) shares at a proportionally lower (or higher) average; total cost unchanged.
  // For a stock you don't hold (holdingId null) only the record is kept.
  async function handleSplit(symbol: string, holdingId: string | null, oldShares: number, newShares: number, sharesHeld: number | null, date: string) {
    if (!DEMO) throw new Error('Splits will be saved once the portfolio database is switched on')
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
    await loadData()
  }

  // Dividend: cash received; holdings are unchanged (works for stocks you don't hold too)
  async function handleDividend(symbol: string, holdingId: string | null, perShare: number, shares: number, taxPct: number, date: string) {
    if (!DEMO) throw new Error('Dividends will be saved once the portfolio database is switched on')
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
    if (!DEMO) throw new Error('Holdings can be edited once the portfolio database is switched on')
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
    await loadData()
  }

  // Delete a sale = undo it: the shares go back into your holdings and the sale's cash is taken back
  async function handleDeleteSale(txId: string) {
    if (!DEMO) throw new Error('Sales can be deleted once the portfolio database is switched on')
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
    await loadData()
  }

  // Delete a split = undo it on your holding (if you still hold the stock), then drop the record
  async function handleDeleteSplit(eventId: string) {
    if (!DEMO) throw new Error('Splits can be deleted once the portfolio database is switched on')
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
    await loadData()
  }

  // Delete a dividend: drop the record and take its cash back out of the balance
  async function handleDeleteDividend(eventId: string) {
    if (!DEMO) throw new Error('Dividends can be deleted once the portfolio database is switched on')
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
    if (!DEMO) throw new Error('Cash will be saved once the portfolio database is switched on')
    if (!(amount > 0)) throw new Error('Enter an amount above zero')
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
      const res = await fetch('/api/portfolio', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ holdingId }),
      })
      if (!res.ok) { toast.error('Failed to remove holding'); return }
      setHoldings(prev => prev.filter(h => h.id !== holdingId))
      toast.success('Holding removed')
    } finally { setDeleting(null) }
  }

  const byDate = (a: PortfolioEvent, b: PortfolioEvent) => b.date.localeCompare(a.date)
  const splitEvents = useMemo(() => events.filter(e => e.type === 'SPLIT').sort(byDate), [events])
  const divEvents   = useMemo(() => events.filter(e => e.type === 'DIVIDEND').sort(byDate), [events])
  const cash        = useMemo(() => Math.round(cashLog.reduce((a, c) => a + c.amount, 0) * 100) / 100, [cashLog])

  return {
    holdings, transactions, splitEvents, divEvents, quotes, kse100Chg, cash, cashLog,
    loading, histLoading, error, deleting,
    handleAdd, handleSell, handleSplit, handleDividend, handleDelete, handleCash, handleEditHolding, handleDeleteSale, handleDeleteSplit, handleDeleteDividend,
  }
}

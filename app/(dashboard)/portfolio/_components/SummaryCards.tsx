'use client'

// The four figures above the tabs; they change with the selected tab
import { FIG, PANEL } from '@/lib/ui/editorial'
import type { EnrichedHolding, Transaction, PortfolioEvent, PortfolioTab, CashEntry } from './types'
import { fmtPKR, fmtDate, holdingMetrics } from './format'
import { UP, DOWN } from './styles'

type Card = { label: string; value: string; color: string; sub: string }
const PLAIN = 'var(--text-primary)'
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const signed = (n: number) => (n >= 0 ? '+' : '') + fmtPKR(n)

function buyCards(holdings: EnrichedHolding[]): Card[] {
  const t = holdings.reduce((acc, h) => {
    const m = holdingMetrics(h)
    return { cost: acc.cost + m.cost, value: acc.value + m.mktVal, today: acc.today + m.todayPnl }
  }, { cost: 0, value: 0, today: 0 })
  const pnl = t.value - t.cost, up = pnl >= 0, todayUp = t.today >= 0
  return [
    { label: 'Market value', value: fmtPKR(t.value), color: PLAIN, sub: plural(holdings.length, 'holding') },
    { label: 'Cost basis',   value: fmtPKR(t.cost),  color: PLAIN, sub: 'Total amount invested' },
    { label: 'Total P&L',    value: signed(pnl), color: up ? UP : DOWN, sub: `${up ? '+' : ''}${(t.cost > 0 ? (pnl / t.cost) * 100 : 0).toFixed(2)}% on cost` },
    { label: "Today's P&L",  value: signed(t.today), color: todayUp ? UP : DOWN, sub: 'Change since last close' },
  ]
}

function sellCards(tx: Transaction[]): Card[] {
  const cost     = tx.reduce((a, t) => a + t.quantity * t.buy_price, 0)
  const proceeds = tx.reduce((a, t) => a + t.quantity * t.sell_price - t.commission, 0)
  const comm     = tx.reduce((a, t) => a + t.commission, 0)
  const realized = proceeds - cost
  const wins     = tx.filter(t => t.quantity * t.sell_price - t.commission > t.quantity * t.buy_price).length
  const up = realized >= 0, n = tx.length
  return [
    { label: 'Total proceeds',      value: fmtPKR(proceeds), color: PLAIN, sub: `${plural(n, 'sale')}${comm > 0 ? ` · after ${fmtPKR(comm)} commission` : ''}` },
    { label: 'Cost of shares sold', value: fmtPKR(cost), color: PLAIN, sub: 'What you paid for them' },
    { label: 'Realized P&L',        value: signed(realized), color: up ? UP : DOWN, sub: `${up ? '+' : ''}${(cost > 0 ? (realized / cost) * 100 : 0).toFixed(2)}% on cost` },
    { label: 'Win rate',            value: n ? `${Math.round((wins / n) * 100)}%` : '—', color: PLAIN, sub: `${wins} of ${plural(n, 'sale')} in profit` },
  ]
}

function splitCards(splits: PortfolioEvent[]): Card[] {
  const reverse = splits.filter(e => (e.ratioNew ?? 0) < (e.ratioOld ?? 0))
  const syms    = Array.from(new Set(splits.map(e => e.symbol)))
  const last    = splits[0]
  return [
    { label: 'Splits',          value: String(splits.length - reverse.length), color: PLAIN, sub: 'Shares multiplied' },
    { label: 'Reverse splits',  value: String(reverse.length), color: PLAIN, sub: 'Shares merged' },
    { label: 'Stocks affected', value: String(syms.length), color: PLAIN, sub: syms.length ? syms.slice(0, 4).join(', ') + (syms.length > 4 ? '…' : '') : 'None yet' },
    { label: 'Latest split',    value: last ? `${last.symbol} ${last.ratioOld}:${last.ratioNew}` : '—', color: PLAIN, sub: last ? fmtDate(last.date) : 'No splits recorded' },
  ]
}

function dividendCards(divs: PortfolioEvent[]): Card[] {
  const gross = divs.reduce((a, e) => a + (e.gross ?? 0), 0)
  const net   = divs.reduce((a, e) => a + (e.net ?? 0), 0)
  const tax   = gross - net
  const bySym = new Map<string, number>()
  for (const e of divs) bySym.set(e.symbol, (bySym.get(e.symbol) ?? 0) + (e.net ?? 0))
  const top = Array.from(bySym.entries()).sort((x, y) => y[1] - x[1])[0]
  return [
    { label: 'Gross dividends', value: fmtPKR(gross), color: PLAIN, sub: plural(divs.length, 'payout') },
    { label: 'Tax withheld',    value: fmtPKR(tax), color: tax > 0 ? DOWN : PLAIN, sub: gross > 0 ? `${((tax / gross) * 100).toFixed(1)}% of gross` : 'No tax yet' },
    { label: 'Net received',    value: (net > 0 ? '+' : '') + fmtPKR(net), color: UP, sub: 'Cash after tax' },
    { label: 'Top payer',       value: top ? top[0] : '—', color: PLAIN, sub: top ? `${fmtPKR(top[1])} net` : 'No dividends yet' },
  ]
}

function cashCards(log: CashEntry[]): Card[] {
  const sum = (...types: CashEntry['type'][]) => Math.abs(log.filter(c => types.includes(c.type)).reduce((a, c) => a + c.amount, 0))
  const count = (t: CashEntry['type']) => log.filter(c => c.type === t).length
  const deposited = sum('DEPOSIT'), withdrawn = sum('WITHDRAW'), spent = sum('BUY', 'EDIT'), received = sum('SELL', 'DIVIDEND')
  return [
    { label: 'Deposited',          value: fmtPKR(deposited), color: PLAIN, sub: plural(count('DEPOSIT'), 'deposit') },
    { label: 'Withdrawn',          value: fmtPKR(withdrawn), color: PLAIN, sub: plural(count('WITHDRAW'), 'withdrawal') },
    { label: 'Spent on buys',      value: fmtPKR(spent),     color: PLAIN, sub: `${plural(count('BUY'), 'buy')} · incl. commission` },
    { label: 'Sales and dividends', value: fmtPKR(received), color: received > 0 ? UP : PLAIN, sub: `${plural(count('SELL'), 'sale')} · ${plural(count('DIVIDEND'), 'dividend')}` },
  ]
}

export default function SummaryCards({ tab, loading, holdings, transactions, splitEvents, divEvents, cashLog }: {
  tab: PortfolioTab; loading: boolean
  holdings: EnrichedHolding[]; transactions: Transaction[]; splitEvents: PortfolioEvent[]; divEvents: PortfolioEvent[]; cashLog: CashEntry[]
}) {
  const cards = tab === 'history' ? sellCards(transactions)
    : tab === 'split'    ? splitCards(splitEvents)
    : tab === 'dividend' ? dividendCards(divEvents)
    : tab === 'cash'     ? cashCards(cashLog)
    : buyCards(holdings)

  return (
    <dl className={`${PANEL} grid grid-cols-1 min-[400px]:grid-cols-2 lg:grid-cols-4 divide-y min-[400px]:divide-y-0 lg:divide-x divide-[var(--bg-border)]`}>
      {cards.map(c => (
        <div key={c.label} className="px-5 py-4 sm:px-6 sm:py-5 min-w-0">
          <dt className="text-[13px] truncate text-[var(--text-secondary)]">{c.label}</dt>
          {loading
            ? <dd className="h-7 w-28 mt-2 rounded bg-[var(--bg-hover)]" />
            : <dd>
                <p className={`${FIG} mt-1 text-[28px] xl:text-[30px] leading-[1.15] truncate`} style={{ color: c.color }}>{c.value}</p>
                <p className="text-[12px] tabular-nums mt-1 truncate" style={{ color: c.color === PLAIN ? 'var(--text-secondary)' : c.color }}>{c.sub}</p>
              </dd>}
        </div>
      ))}
    </dl>
  )
}

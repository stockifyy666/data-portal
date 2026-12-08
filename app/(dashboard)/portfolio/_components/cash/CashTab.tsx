'use client'

// Cash tab: every movement in the demo cash account, newest first, with the balance after each
import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import Link from 'next/link'
import { Wallet, Download, Loader2, Pencil, ArrowDownToLine, ArrowUpFromLine, Plus, ArrowDownRight, Coins, type LucideIcon } from 'lucide-react'
import { serif, PANEL, EASE, FOCUS } from '@/lib/ui/editorial'
import type { CashEntry, CashKind } from '../types'
import { fmtCash, fmtDate } from '../format'
import { PRIMARY, QUIET_BTN, UP, DOWN } from '../styles'
import { exportCashPdf } from '@/lib/portfolio/exportPdf'

const TYPE: Record<CashEntry['type'], { label: string; Icon: LucideIcon }> = {
  DEPOSIT:  { label: 'Deposit',    Icon: ArrowDownToLine },
  WITHDRAW: { label: 'Withdrawal', Icon: ArrowUpFromLine },
  BUY:      { label: 'Buy',        Icon: Plus },
  SELL:     { label: 'Sale',       Icon: ArrowDownRight },
  DIVIDEND: { label: 'Dividend',   Icon: Coins },
  EDIT:     { label: 'Holding edit', Icon: Pencil },
}

export default function CashTab({ cashLog, onOpen }: { cashLog: CashEntry[]; onOpen: (k: CashKind) => void }) {
  // The log is stored newest first; walk it oldest → newest to get the running balance
  const rows = useMemo(() => {
    let bal = 0
    const after = new Map<string, number>()
    for (const c of [...cashLog].reverse()) { bal += c.amount; after.set(c.id, Math.round(bal * 100) / 100) }
    return cashLog.map(c => ({ ...c, balance: after.get(c.id) ?? 0 }))
  }, [cashLog])

  const [pdfBusy, setPdfBusy] = useState(false)
  async function exportPdf() {
    setPdfBusy(true)
    try { await exportCashPdf(rows.map(r => ({ date: r.date, type: TYPE[r.type].label, symbol: r.symbol, amount: r.amount, balance: r.balance }))) }
    catch { toast.error('Could not create the PDF') }
    finally { setPdfBusy(false) }
  }

  const head = (
    <div>
      <h3 className={`${serif.className} text-[22px] leading-tight font-normal text-[var(--text-primary)]`}>Cash Activity</h3>
      <p className="text-[13px] mt-1 tabular-nums text-[var(--text-secondary)]">
        {rows.length} record{rows.length !== 1 ? 's' : ''} · newest first
      </p>
    </div>
  )

  if (rows.length === 0) return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      {head}
      <div className="flex flex-col items-center justify-center py-14 gap-2 mt-5 rounded-xl text-center px-6 bg-[var(--bg-hover)]">
        <Wallet size={18} strokeWidth={1.5} className="mb-2 text-[var(--text-secondary)]" />
        <p className={`${serif.className} text-[20px] leading-tight text-[var(--text-primary)]`}>No Cash Activity Yet</p>
        <p className="text-[13px] mb-4 text-[var(--text-secondary)]">Deposits, withdrawals, buys, sales and dividends will show here</p>
        <button type="button" onClick={() => onOpen('deposit')}
          className={`h-10 inline-flex items-center gap-2 px-4 rounded-xl text-sm font-medium transition-colors duration-150 ${PRIMARY}`}>
          <ArrowDownToLine size={16} strokeWidth={1.5} /> Deposit cash
        </button>
      </div>
    </div>
  )

  const typeCell = (c: CashEntry) => {
    const t = TYPE[c.type]
    return (
      <span className="inline-flex items-center gap-2 text-[var(--text-primary)]">
        <t.Icon size={16} strokeWidth={1.5} className="text-[var(--text-secondary)] shrink-0" /> {t.label}
      </span>
    )
  }
  const stockCell = (c: CashEntry) => c.symbol
    ? <Link href={`/stocks/${c.symbol}`} className={`font-medium text-[var(--text-primary)] hover:text-[#986300] dark:hover:text-[#FEA500] transition-colors duration-150 rounded ${FOCUS}`}>{c.symbol}</Link>
    : <span className="text-[var(--text-secondary)]">—</span>
  const amountCell = (c: CashEntry) => (
    <span style={{ color: c.amount >= 0 ? UP : DOWN }}>{c.amount >= 0 ? '+' : '−'} {fmtCash(Math.abs(c.amount))}</span>
  )

  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        {head}
        <button type="button" onClick={exportPdf} disabled={pdfBusy}
          className={`w-full min-[420px]:w-auto h-8 inline-flex items-center justify-center gap-2 px-3 rounded-lg text-[13px] transition-colors duration-150 disabled:opacity-60 ${QUIET_BTN}`}>
          {pdfBusy ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> : <Download size={16} strokeWidth={1.5} />} Export PDF
        </button>
      </div>

      {/* Phones and tablets */}
      <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-2">
        {rows.map(c => (
          <div key={c.id} className="rounded-xl p-4 border border-[var(--bg-border)]">
            <div className="flex items-center justify-between gap-3 text-[13px]">
              {typeCell(c)}
              <span className="tabular-nums font-medium">{amountCell(c)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 mt-2 text-[12px] text-[var(--text-secondary)]">
              <span className="flex items-center gap-2">{stockCell(c)} <span className="tabular-nums">{fmtDate(c.date)}</span></span>
              <span className="tabular-nums">Balance {fmtCash(c.balance)}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="bg-[var(--bg-hover)]">
              {['Date', 'Type', 'Stock', 'Amount', 'Balance after'].map((h, i) => (
                <th key={h} className={`py-2.5 px-3 text-[12px] font-normal whitespace-nowrap text-[var(--text-secondary)] first:rounded-l-lg last:rounded-r-lg ${i >= 3 ? 'text-right' : 'text-left'}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c, ri) => (
              <tr key={c.id} className={`transition-colors duration-150 ${EASE} hover:bg-[var(--bg-hover)] ${ri ? 'border-t border-[var(--bg-border)]' : ''}`}>
                <td className="py-3 px-3 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">{fmtDate(c.date)}</td>
                <td className="py-3 px-3 whitespace-nowrap">{typeCell(c)}</td>
                <td className="py-3 px-3 whitespace-nowrap">{stockCell(c)}</td>
                <td className="py-3 px-3 whitespace-nowrap tabular-nums text-right font-medium">{amountCell(c)}</td>
                <td className="py-3 px-3 whitespace-nowrap tabular-nums text-right text-[var(--text-primary)]">{fmtCash(c.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

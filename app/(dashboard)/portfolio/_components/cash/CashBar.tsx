'use client'

// Demo cash account: balance, account value and the Deposit / Withdraw buttons.
// Buying takes from this balance; sales and dividends pay into it.
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
import { FIG, PANEL } from '@/lib/ui/editorial'
import type { CashKind } from '../types'
import { fmtCash, fmtPKR } from '../format'
import { PRIMARY, QUIET_BTN } from '../styles'
import { FullAmount } from '../ui'

export default function CashBar({ cash, holdingsValue, loading, onOpen }: {
  cash: number; holdingsValue: number; loading: boolean; onOpen: (k: CashKind) => void
}) {
  const empty = !loading && cash <= 0
  return (
    <section className={`${PANEL} px-5 py-4 sm:px-6 flex flex-col md:flex-row md:items-center gap-4`}>
      <div className="flex flex-wrap gap-x-10 gap-y-3 flex-1 min-w-0">
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--text-secondary)]">Cash balance</p>
          {loading
            ? <div className="h-7 w-36 mt-1.5 rounded bg-[var(--bg-hover)]" />
            : <p className={`${FIG} mt-0.5 text-[26px] leading-[1.15] text-[var(--text-primary)]`}><FullAmount label="Cash balance" full={fmtCash(cash)}>{fmtPKR(cash)}</FullAmount></p>}
        </div>
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--text-secondary)]">Account value</p>
          {loading
            ? <div className="h-7 w-36 mt-1.5 rounded bg-[var(--bg-hover)]" />
            : <p className={`${FIG} mt-0.5 text-[26px] leading-[1.15] text-[var(--text-primary)]`}><FullAmount label="Account value" full={fmtCash(cash + holdingsValue)}>{fmtPKR(cash + holdingsValue)}</FullAmount></p>}
        </div>
        {empty && (
          <p className="self-center text-[13px] text-[var(--text-secondary)] max-w-xs">
            Deposit demo cash to start buying shares. It&apos;s practice money only, nothing is charged.
          </p>
        )}
      </div>
      <div className="flex gap-2 shrink-0">
        <button type="button" onClick={() => onOpen('withdraw')} disabled={loading || cash <= 0}
          className={`flex-1 md:flex-none h-10 inline-flex items-center justify-center gap-2 px-4 rounded-xl text-sm transition-colors duration-150 disabled:opacity-50 disabled:pointer-events-none ${QUIET_BTN}`}>
          <ArrowUpFromLine size={16} strokeWidth={1.5} /> Withdraw
        </button>
        <button type="button" onClick={() => onOpen('deposit')} disabled={loading}
          className={`flex-1 md:flex-none h-10 inline-flex items-center justify-center gap-2 px-4 rounded-xl text-sm font-medium transition-colors duration-150 ${PRIMARY}`}>
          <ArrowDownToLine size={16} strokeWidth={1.5} /> Deposit
        </button>
      </div>
    </section>
  )
}

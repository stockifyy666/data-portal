'use client'

// Portfolio page. The pieces live in ./_components:
//   usePortfolio.ts        data loading + buy / sell / split / dividend / remove
//   cash/                  demo cash balance + Deposit / Withdraw popup
//   SummaryCards.tsx       four figures above the tabs
//   PortfolioTabs.tsx      Buy · Sell · Split · Dividend switch
//   buy/  sell/  split/  dividend/   one folder per tab
//   transaction/           "Add transaction" popup, one form per kind
//   charts/                P&L bars, sector wheel, record table
import { useState, useMemo } from 'react'
import { Plus, RotateCcw } from 'lucide-react'
import toast from 'react-hot-toast'
import { serif } from '@/lib/ui/editorial'
import type { EnrichedHolding, PortfolioTab, TxKind, CashKind } from './_components/types'
import { usePortfolio } from './_components/usePortfolio'
import { PRIMARY, QUIET_BTN } from './_components/styles'
import ResetPortfolioDialog from '@/components/portfolio/ResetPortfolioDialog'
import SummaryCards from './_components/SummaryCards'
import PortfolioTabs from './_components/PortfolioTabs'
import BuyTab from './_components/buy/BuyTab'
import SellTab from './_components/sell/SellTab'
import SplitTab from './_components/split/SplitTab'
import DividendTab from './_components/dividend/DividendTab'
import TxModal from './_components/transaction/TxModal'
import CashBar from './_components/cash/CashBar'
import CashModal from './_components/cash/CashModal'
import CashTab from './_components/cash/CashTab'
import EditHoldingModal from './_components/buy/EditHoldingModal'
import { holdingMetrics } from './_components/format'

export default function PortfolioPage() {
  const [activeTab, setActiveTab] = useState<PortfolioTab>('holdings')
  // Buy / Sell / Split / Dividend popup (null = closed)
  const [txModal, setTxModal] = useState<{ kind: TxKind; holding?: EnrichedHolding } | null>(null)
  const [editing,   setEditing]   = useState<EnrichedHolding | null>(null)
  const [cashModal, setCashModal] = useState<CashKind | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const pf = usePortfolio(activeTab)
  const holdingsValue = useMemo(() => pf.holdings.reduce((a, h) => a + holdingMetrics(h).mktVal, 0), [pf.holdings])
  // Delete a sale; errors (e.g. not enough cash to take back) show as a toast
  const deleteSale = async (id: string) => {
    try { await pf.handleDeleteSale(id) } catch (e: any) { toast.error(e.message ?? 'Could not delete the sale') }
  }
  const deleteSplit = async (e: { id: string }) => {
    try { await pf.handleDeleteSplit(e.id) } catch (err: any) { toast.error(err.message ?? 'Could not delete the split') }
  }
  const deleteDividend = async (e: { id: string }) => {
    try { await pf.handleDeleteDividend(e.id) } catch (err: any) { toast.error(err.message ?? 'Could not delete the dividend') }
  }
  // With no cash and nothing held, "buy" starts with a deposit
  const startBuy = () => (pf.cash <= 0 && pf.holdings.length === 0 ? setCashModal('deposit') : setTxModal({ kind: 'buy' }))

  // Company names for the Split and Dividend records
  const nameOf = useMemo(() => {
    const names = new Map<string, string>([
      ...pf.quotes.map(q => [q.symbol, q.name ?? q.symbol] as [string, string]),
      ...pf.holdings.map(h => [h.symbol, h.name] as [string, string]),
    ])
    return (s: string) => names.get(s) ?? s
  }, [pf.quotes, pf.holdings])

  return (
    <div className="space-y-5 animate-data">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.01em] font-normal text-[var(--text-primary)]`}>
            Portfolio
          </h1>
          <p className="text-sm mt-2 text-[var(--text-secondary)]">Your PSX holdings, cost and profit &amp; loss at live prices</p>
        </div>
        <div className="flex w-full min-[480px]:w-auto gap-2">
          {/* Only when there is something to wipe */}
          {(pf.holdings.length > 0 || pf.transactions.length > 0 || pf.cashLog.length > 0 || pf.splitEvents.length > 0 || pf.divEvents.length > 0) && (
            <button onClick={() => setResetOpen(true)}
              className={`h-10 inline-flex items-center justify-center gap-2 px-4 rounded-xl text-sm ${QUIET_BTN}`}>
              <RotateCcw size={16} strokeWidth={1.5} /> Reset
            </button>
          )}
          <button onClick={startBuy}
            className={`flex-1 min-[480px]:flex-none h-10 inline-flex items-center justify-center gap-2 px-4 rounded-xl text-sm font-medium transition-colors duration-150 ${PRIMARY}`}>
            <Plus size={16} strokeWidth={1.5} /> Add transaction
          </button>
        </div>
      </div>

      <ResetPortfolioDialog open={resetOpen} onClose={() => setResetOpen(false)}
        onConfirm={async () => { await pf.handleResetPortfolio(); setResetOpen(false) }} />

      {pf.error && (
        <div className="rounded-xl px-4 py-3 text-sm text-[#dc2626]" role="alert"
          style={{ border: '1px solid color-mix(in srgb, #dc2626 35%, transparent)' }}>
          {pf.error}
        </div>
      )}

      <CashBar cash={pf.cash} holdingsValue={holdingsValue} loading={pf.loading} onOpen={setCashModal} />

      <SummaryCards tab={activeTab} loading={pf.loading} holdings={pf.holdings} transactions={pf.transactions}
        splitEvents={pf.splitEvents} divEvents={pf.divEvents} cashLog={pf.cashLog} />

      <PortfolioTabs active={activeTab} onChange={setActiveTab}
        counts={{ holdings: pf.holdings.length, history: pf.transactions.length, split: pf.splitEvents.length, dividend: pf.divEvents.length, cash: pf.cashLog.length }} />

      {activeTab === 'holdings' && (
        <BuyTab holdings={pf.holdings} loading={pf.loading} deleting={pf.deleting} kse100Chg={pf.kse100Chg}
          cash={pf.cash} onAdd={startBuy}
          onSell={h => setTxModal({ kind: 'sell', holding: h })}
          onEdit={setEditing}
          onDelete={pf.handleDelete} />
      )}
      {activeTab === 'history'  && <SellTab transactions={pf.transactions} quotes={pf.quotes} loading={pf.histLoading} onDelete={deleteSale} />}
      {activeTab === 'split'    && <SplitTab splits={pf.splitEvents} nameOf={nameOf} onDelete={deleteSplit} />}
      {activeTab === 'dividend' && <DividendTab dividends={pf.divEvents} nameOf={nameOf} onDelete={deleteDividend} />}
      {activeTab === 'cash'     && <CashTab cashLog={pf.cashLog} onOpen={setCashModal} />}

      {txModal && (
        <TxModal quotes={pf.quotes} holdings={pf.holdings} cash={pf.cash} initialKind={txModal.kind} initialHolding={txModal.holding}
          onClose={() => setTxModal(null)}
          onBuy={pf.handleAdd} onSell={pf.handleSell} onSplit={pf.handleSplit} onDividend={pf.handleDividend} />
      )}

      {editing && (
        <EditHoldingModal h={editing} cash={pf.cash} onClose={() => setEditing(null)} onSave={pf.handleEditHolding} />
      )}

      {cashModal && (
        <CashModal initialKind={cashModal} cash={pf.cash} onClose={() => setCashModal(null)} onCash={pf.handleCash} />
      )}
    </div>
  )
}

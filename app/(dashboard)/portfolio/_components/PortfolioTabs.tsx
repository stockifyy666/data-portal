'use client'

// Buy / Sell / Split / Dividend / Cash: dropdown on phones, segmented bar from sm up
import { Plus, ArrowDownRight, Split, Coins, Wallet, type LucideIcon } from 'lucide-react'
import SelectDropdown from '@/components/ui/SelectDropdown'
import { RAISED, EASE, FOCUS, ACCENT } from '@/lib/ui/editorial'
import type { PortfolioTab } from './types'

export default function PortfolioTabs({ active, onChange, counts }: {
  active: PortfolioTab; onChange: (t: PortfolioTab) => void
  counts: Record<PortfolioTab, number>
}) {
  const TABS: { id: PortfolioTab; label: string; Icon: LucideIcon }[] = [
    { id: 'holdings', label: 'Buy',      Icon: Plus },
    { id: 'history',  label: 'Sell',     Icon: ArrowDownRight },
    { id: 'split',    label: 'Split',    Icon: Split },
    { id: 'dividend', label: 'Dividend', Icon: Coins },
    { id: 'cash',     label: 'Cash',     Icon: Wallet },
  ]
  const cur = TABS.find(t => t.id === active) ?? TABS[0]
  return (
    <>
      <SelectDropdown className="sm:hidden" ariaLabel="Portfolio section" icon={cur.Icon}
        value={active} onChange={v => onChange(v as PortfolioTab)}
        options={TABS.map(t => ({ value: t.id, label: `${t.label} · ${counts[t.id]}` }))} />
      <div className="hidden sm:flex gap-1 p-1 rounded-xl w-fit bg-[var(--bg-hover)]" role="tablist" aria-label="Portfolio section">
        {TABS.map(t => {
          const on = active === t.id
          return (
            <button key={t.id} role="tab" aria-selected={on} onClick={() => onChange(t.id)}
              className={`h-8 inline-flex items-center gap-2 px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors duration-150 ${EASE} ${FOCUS}
                ${on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}` : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
              <t.Icon size={16} strokeWidth={1.5} className={on ? ACCENT : ''} />
              {t.label}
              <span className="tabular-nums text-[12px] text-[var(--text-secondary)] font-normal">{counts[t.id]}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

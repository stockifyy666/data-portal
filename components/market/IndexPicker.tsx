'use client'

import { FilterSelect } from '@/components/market/StockBrowser'
import { RAISED, EASE, FOCUS } from '@/lib/ui/editorial'

type Opt = { value: string; label: string }

// Index selector: on phones the same dropdown as the Stocks page; a segmented control from sm (640px) up
export default function IndexPicker({ options, value, onChange }: {
  options: Opt[]; value: string; onChange: (v: string) => void
}) {
  return (
    <>
      {/* Mobile: Stocks-page style dropdown */}
      <div className="sm:hidden flex flex-col gap-1.5">
        <label className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
          Index
        </label>
        <FilterSelect value={value} onChange={onChange} options={options} solid />
      </div>

      {/* Tablet and up: segmented control */}
      <div role="tablist" aria-label="Index" className="hidden sm:inline-flex gap-1 p-1 rounded-xl flex-wrap bg-[var(--bg-hover)]">
        {options.map(idx => {
          const on = value === idx.value
          return (
            <button key={idx.value} role="tab" aria-selected={on} onClick={() => onChange(idx.value)}
              className={`px-3 py-1.5 rounded-lg text-[13px] transition-colors duration-200 ${EASE} ${FOCUS} ${
                on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}`
                   : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
              {idx.label}
            </button>
          )
        })}
      </div>
    </>
  )
}

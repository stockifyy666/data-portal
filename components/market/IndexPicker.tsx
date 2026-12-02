'use client'

import { FilterSelect } from '@/components/market/StockBrowser'

type Opt = { value: string; label: string }
const GRAD = 'linear-gradient(135deg,#FEA500,#986300)'

// Index selector: on phones the same dropdown as the Stocks page; pills from sm (640px) up
export default function IndexPicker({ options, value, onChange }: {
  options: Opt[]; value: string; onChange: (v: string) => void
}) {
  return (
    <>
      {/* Mobile: Stocks-page style dropdown */}
      <div className="sm:hidden flex flex-col gap-1">
        <label className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
          Index
        </label>
        <FilterSelect value={value} onChange={onChange} options={options} solid />
      </div>

      {/* Tablet and up: pills */}
      <div className="hidden sm:flex gap-1 flex-wrap">
        {options.map(idx => (
          <button key={idx.value} onClick={() => onChange(idx.value)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
            style={value === idx.value
              ? { background: GRAD, color: 'white' }
              : { backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
            {idx.label}
          </button>
        ))}
      </div>
    </>
  )
}

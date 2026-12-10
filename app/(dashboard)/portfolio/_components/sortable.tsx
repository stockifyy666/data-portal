'use client'

// Click-to-sort for the Portfolio tables (holdings, sales).
// First click: text columns A to Z, number and date columns high to low; click again to flip.
// Missing values (no live price yet) always go last. Until a header is clicked, the original order stays.
import { useMemo, useState } from 'react'
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'
import { FOCUS } from '@/lib/ui/editorial'

export type SortValue = string | number | null | undefined
export type SortGetters<T> = Record<string, (row: T) => SortValue>

export function useSortedRows<T>(rows: T[], getters: SortGetters<T>, textCols: string[] = []) {
  const [col, setCol] = useState<string | null>(null)
  const [dir, setDir] = useState<'asc' | 'desc'>('desc')

  const sorted = useMemo(() => {
    const get = col ? getters[col] : undefined
    if (!get) return rows
    const sign = dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const av = get(a), bv = get(b)
      const am = av == null || (typeof av === 'number' && !Number.isFinite(av))
      const bm = bv == null || (typeof bv === 'number' && !Number.isFinite(bv))
      if (am || bm) return am === bm ? 0 : am ? 1 : -1
      const c = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv) : (av as number) - (bv as number)
      return c * sign
    })
  }, [rows, getters, col, dir])

  function toggle(c: string) {
    if (!getters[c]) return
    if (c === col) setDir(d => (d === 'asc' ? 'desc' : 'asc'))
    else { setCol(c); setDir(textCols.includes(c) ? 'asc' : 'desc') }
  }

  return { sorted, col, dir, toggle, sortable: (c: string) => Boolean(getters[c]) }
}

/** Header cell label: a button with an arrow when the column can be sorted */
export function SortLabel({ label, active, dir, right, onClick }: {
  label: string; active: boolean; dir: 'asc' | 'desc'; right?: boolean; onClick: () => void
}) {
  const Icon = active ? (dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown
  return (
    <button type="button" onClick={onClick} title={`Sort by ${label.toLowerCase()}`}
      className={`inline-flex items-center gap-1 rounded hover:text-[var(--text-primary)] transition-colors duration-150 ${FOCUS} ${active ? 'text-[var(--text-primary)]' : ''} ${right ? 'flex-row-reverse' : ''}`}>
      {label}
      <Icon size={12} strokeWidth={1.5} className={active ? '' : 'opacity-50'} />
    </button>
  )
}

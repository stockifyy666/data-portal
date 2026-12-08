import { Plus, ArrowDownRight, Split, Coins, type LucideIcon } from 'lucide-react'
import type { TxKind } from '../types'

export const TX_FORM_ID = 'pf-tx-form'   // the footer's submit button points at the open form

export const TX_TABS: { kind: TxKind; label: string; icon: LucideIcon; title: string; step2: string; submit: string }[] = [
  { kind: 'buy',      label: 'Buy',      icon: Plus,           title: 'Buy Stock',    step2: 'Purchase details', submit: 'Add to portfolio' },
  { kind: 'sell',     label: 'Sell',     icon: ArrowDownRight, title: 'Sell Stock',   step2: 'Sale details',     submit: 'Confirm sale' },
  { kind: 'split',    label: 'Split',    icon: Split,          title: 'Stock Split',  step2: 'Split ratio',      submit: 'Apply split' },
  { kind: 'dividend', label: 'Dividend', icon: Coins,          title: 'Add Dividend', step2: 'Dividend details', submit: 'Add dividend' },
]

export const SPLIT_PRESETS: [number, number][] = [[1, 2], [1, 3], [1, 5], [1, 10], [2, 1]]

/** Parse a form value; empty or invalid gives NaN */
export const num = (v: string) => parseFloat(v)

/**
 * What every form hands to the popup on submit: either an error message,
 * or a function that saves the record.
 */
export type SubmitResult = string | (() => Promise<void>)
export type SubmitFn = (build: () => SubmitResult) => void

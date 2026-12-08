import { EASE, FOCUS } from '@/lib/ui/editorial'

export const MODAL_ANIM = 220   // ms, same open/close feel as the Watchlist "Add stocks" popup
// One solid accent for primary actions (dark text keeps contrast on gold)
export const PRIMARY   = `bg-[#FEA500] text-[#1f1300] hover:bg-[#f09c00] ${EASE} ${FOCUS}`
export const QUIET_BTN = `border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] ${EASE} ${FOCUS}`
export const UP = '#16a34a', DOWN = '#dc2626'

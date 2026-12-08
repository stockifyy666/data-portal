'use client'

import SymbolLogo from '@/components/ui/SymbolLogo'
import KMIBadge, { isKMI } from '@/components/ui/KMIBadge'
import { formatPrice } from '@/lib/utils/format'
import { FIG } from '@/lib/ui/editorial'
import type { Picked } from '../types'
import { QUIET_BTN } from '../styles'

/** Step 2 header: the stock you picked, with a Change button back to step 1 */
export default function ChosenStock({ pick, onChange }: { pick: Picked; onChange: () => void }) {
  const held = pick.holding
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl"
      style={{ background: 'var(--bg-hover)', border: '1px solid var(--bg-border)' }}>
      <SymbolLogo symbol={pick.symbol} size={36} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
          {pick.symbol}
          {isKMI(pick.indexKeys, pick.symbol) && <KMIBadge />}
        </p>
        <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>{pick.name}</p>
        {held && (
          <p className="text-[11px] tabular-nums mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Held {held.quantity.toLocaleString()} · Avg Rs {held.average_price.toFixed(2)}
          </p>
        )}
      </div>
      <div className="text-right shrink-0">
        <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>Current price</p>
        <p className={`${FIG} text-[18px] leading-tight`} style={{ color: 'var(--text-primary)' }}>{pick.price > 0 ? formatPrice(pick.price) : '—'}</p>
      </div>
      <button type="button" onClick={onChange}
        className={`shrink-0 h-8 px-3 rounded-lg text-[13px] bg-[var(--bg-card)] transition-colors duration-150 ${QUIET_BTN}`}>
        Change
      </button>
    </div>
  )
}

'use client'

import { Loader2 } from 'lucide-react'
import { FOCUS } from '@/lib/ui/editorial'
import type { TxKind } from '../types'
import { PRIMARY, QUIET_BTN } from '../styles'
import { TX_TABS, TX_FORM_ID } from './config'

/** Cancel + submit. Submit belongs to whichever form is open (via the form id). */
export default function TxFooter({ kind, saving, onCancel }: { kind: TxKind; saving: boolean; onCancel: () => void }) {
  const tab  = TX_TABS.find(t => t.kind === kind)!
  const Icon = tab.icon
  return (
    <div className="flex gap-3 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4 shrink-0 border-t" style={{ borderColor: 'var(--bg-border)' }}>
      <button type="button" onClick={onCancel}
        className={`flex-1 h-10 text-sm rounded-xl transition-colors duration-150 ${QUIET_BTN}`}>
        Cancel
      </button>
      <button type="submit" form={TX_FORM_ID} disabled={saving}
        className={`flex-1 h-10 text-sm rounded-xl font-medium flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-70 ${kind === 'sell' ? `bg-[#dc2626] text-white hover:bg-[#c42020] ${FOCUS}` : PRIMARY}`}>
        {saving
          ? <><Loader2 size={16} strokeWidth={1.5} className="animate-spin shrink-0" /> Saving…</>
          : <><Icon size={16} strokeWidth={1.5} className="shrink-0" /> {tab.submit}</>}
      </button>
    </div>
  )
}

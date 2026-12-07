'use client'

import { ShareholdersView } from '../StockShareholdersView'
import { LoadingRows, SectionHeading } from '../stock-detail-helpers'
import { PANEL } from '@/lib/ui/editorial'
import type { StatementData } from '../stock-detail-types'

interface Props {
  shData: StatementData | null
  shLoad: boolean
}

export function StockShareholdersTab({ shData, shLoad }: Props) {
  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      <SectionHeading>Shareholding pattern</SectionHeading>
      {shLoad
        ? <LoadingRows />
        : shData
          ? <ShareholdersView data={shData} />
          : <p className="py-12 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>No shareholding reported yet</p>
      }
    </div>
  )
}

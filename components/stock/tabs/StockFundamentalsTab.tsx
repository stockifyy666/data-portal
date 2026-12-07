'use client'

import { FundamentalsView } from '../StockFundamentalsView'
import { LoadingRows, SectionHeading } from '../stock-detail-helpers'
import { PANEL } from '@/lib/ui/editorial'
import type { Overview, StatementData } from '../stock-detail-types'

interface Props {
  symbol:   string
  fundData: StatementData | null
  fundLoad: boolean
  overview: Overview | null
}

export function StockFundamentalsTab({ symbol, fundData, fundLoad, overview }: Props) {
  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      <SectionHeading>Ratios and metrics</SectionHeading>
      <p className="text-[13px] -mt-2 mb-6" style={{ color: 'var(--text-secondary)' }}>
        Latest twelve months against the last full year. Select a metric to see its history
      </p>
      {fundLoad
        ? <LoadingRows />
        : fundData
          ? <FundamentalsView data={fundData} overview={overview} symbol={symbol} />
          : <p className="py-12 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>No ratios reported for this company yet</p>
      }
    </div>
  )
}

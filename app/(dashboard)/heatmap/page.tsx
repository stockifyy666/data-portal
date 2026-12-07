'use client'

import { useState }                     from 'react'
import SectorHeatmap                    from '@/components/market/SectorHeatmap'
import CombinedHeatmap                  from '@/components/market/CombinedHeatmap'
import SectorPerformance                from '@/components/market/SectorPerformance'
import { MarketClockPill }              from '@/components/market/MarketStatusBanner'
import { serif, RAISED, EASE, FOCUS }   from '@/lib/ui/editorial'

type HeatView = 'sector' | 'combined'
const VIEWS: { id: HeatView; label: string }[] = [
  { id: 'combined', label: 'Combined' },
  { id: 'sector',   label: 'By sector' },
]

export default function HeatmapPage() {
  const [view, setView] = useState<HeatView>('combined')

  return (
    <div className="space-y-6 animate-data">
      {/* Header */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.01em] font-normal`}
              style={{ color: 'var(--text-primary)' }}>
            Heatmap
          </h1>
          <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
            PSX stocks coloured by today&apos;s change
          </p>
        </div>
        <MarketClockPill variant="editorial" />
      </div>

      {/* View toggle */}
      <div role="tablist" className="flex gap-1 p-1 rounded-xl w-full sm:w-fit bg-[var(--bg-hover)]">
        {VIEWS.map(t => {
          const on = view === t.id
          return (
            <button key={t.id} role="tab" aria-selected={on} onClick={() => setView(t.id)}
              className={`flex-1 sm:flex-none px-4 py-2 sm:py-1.5 rounded-lg text-sm transition-colors duration-200 ${EASE} ${FOCUS} ${
                on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}`
                   : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
              {t.label}
            </button>
          )
        })}
      </div>

      {view === 'sector'   && <SectorHeatmap />}
      {view === 'combined' && <CombinedHeatmap />}

      {/* Sector performance, combined view only */}
      {view === 'combined' && <SectorPerformance />}
    </div>
  )
}

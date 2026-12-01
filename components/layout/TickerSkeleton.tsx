// Placeholder shown while a ticker's first data loads — same height, badge and
// borders as the real bar so the header doesn't look empty or jump.
import type { ReactNode } from 'react'

export default function TickerSkeleton({ badge }: { badge: ReactNode }) {
  return (
    <div className="w-full h-full overflow-hidden flex items-center" style={{ backgroundColor: 'var(--bg-card)' }} aria-busy="true">
      <div className="flex items-center justify-center gap-1.5 w-[84px] shrink-0 h-full opacity-70"
        style={{ borderRight: '1px solid var(--bg-border)', backgroundColor: 'var(--bg-sidebar)' }}>
        {badge}
      </div>
      <div className="flex-1 h-full flex items-center gap-6 px-4 overflow-hidden">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0 animate-pulse">
            <span className="h-2.5 w-12 rounded" style={{ background: 'var(--bg-hover)' }} />
            <span className="h-2.5 w-14 rounded" style={{ background: 'var(--bg-hover)' }} />
            <span className="h-2.5 w-10 rounded" style={{ background: 'var(--bg-hover)' }} />
          </div>
        ))}
      </div>
    </div>
  )
}

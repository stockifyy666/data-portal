'use client'

import { serif } from '@/lib/ui/editorial'

export function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className={`${serif.className} text-[22px] leading-tight font-normal mb-4`}
        style={{ color: 'var(--text-primary)' }}>
      {children}
    </h3>
  )
}

export function LoadingRows({ n = 6 }: { n?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="flex gap-4">
          <div className="h-3 w-40 rounded" style={{ backgroundColor: 'var(--bg-hover)' }} />
          <div className="h-3 flex-1 rounded" style={{ backgroundColor: 'var(--bg-hover)' }} />
        </div>
      ))}
    </div>
  )
}

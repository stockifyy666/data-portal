'use client'

// Second scrolling ticker under the PSX ticker: gold, silver, crypto, oil and FX.
// Data: /api/market/global (Yahoo Finance, cached 60 s in Redis). Refreshes every minute.

import { useEffect, useState } from 'react'
import TickerSkeleton from './TickerSkeleton'
import { TrendingUp, TrendingDown, Globe } from 'lucide-react'

type Item = { key: string; label: string; price: number; change: number; changePct: number; prefix: string; dp: number }

const fmt = (n: number, dp: number) => n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })

function Cell({ it }: { it: Item }) {
  const up = it.change >= 0
  const cdp = it.dp === 0 ? 0 : it.dp
  return (
    <span className="inline-flex items-center gap-2.5 px-5 shrink-0 select-none" style={{ borderRight: '1px solid var(--bg-border)' }}>
      <span className="text-[11px] tracking-wide" style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-ticker), var(--font-inter), sans-serif', fontWeight: 800 }}>
        {it.label}
      </span>
      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>{it.prefix}{fmt(it.price, it.dp)}</span>
      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold" style={{ color: up ? '#16a34a' : '#dc2626' }}>
        {up ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
        {up ? '+' : ''}{fmt(it.change, cdp)} ({up ? '+' : ''}{fmt(it.changePct * 100, 2)}%)
      </span>
    </span>
  )
}

export default function GlobalTicker() {
  const [items,  setItems]  = useState<Item[]>([])
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    let alive = true
    const load = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const j = await fetch('/api/market/global', { cache: 'no-store' }).then(r => r.json())
        if (alive && j?.items?.length) setItems(j.items)
      } catch { /* keep last prices */ }
    }
    load()
    const id = setInterval(load, 60_000)
    return () => { alive = false; clearInterval(id) }
  }, [])

  if (!items.length) return (
    <TickerSkeleton badge={<>
      <Globe size={11} style={{ color: '#3b82f6' }} />
      <span className="text-[9px] font-black tracking-widest uppercase" style={{ color: '#3b82f6' }}>Global</span>
    </>} />
  )
  // repeat enough times to fill wide screens, then double for a seamless loop
  const base    = items.length < 12 ? [...items, ...items] : items
  const doubled = [...base, ...base]

  return (
    <div className="w-full h-full overflow-hidden flex items-center" style={{ backgroundColor: 'var(--bg-card)' }}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="flex items-center justify-center gap-1.5 w-[84px] shrink-0 h-full"
        style={{ borderRight: '1px solid var(--bg-border)', backgroundColor: 'var(--bg-sidebar)' }}>
        <Globe size={11} style={{ color: '#3b82f6' }} />
        <span className="text-[9px] font-black tracking-widest uppercase" style={{ color: '#3b82f6' }}>Global</span>
      </div>
      <div className="flex-1 overflow-hidden h-full flex items-center">
        <div style={{
          display: 'flex', width: 'max-content',
          animationName: 'ticker-scroll', animationDuration: `${Math.max(base.length * 3.2, 40)}s`,
          animationTimingFunction: 'linear', animationIterationCount: 'infinite',
          animationPlayState: paused ? 'paused' : 'running',
        }}>
          {doubled.map((it, i) => <Cell key={`${it.key}-${i}`} it={it} />)}
        </div>
      </div>
    </div>
  )
}

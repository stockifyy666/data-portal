'use client'

import React from 'react'
import SymbolLogo from '@/components/ui/SymbolLogo'
import { Scale, HandCoins, TrendingUp, TrendingDown, Coins } from 'lucide-react'
import { roeFromStatements, liveDividendYield, aggregateRoe, headlineDps } from '@/lib/fundamentals/derived'
import type { Overview, StatementData } from '../stock-detail-types'

type PeerData = {
  symbol: string; name: string; sector: string
  price: number; change: number; changePct: number; volume: number
  high52: number; low52: number; marketCap: number
  eps: number | null; divYield: number | null
  roe: number | null; de: number | null; pb: number | null
  pat?: number | null; equity?: number | null   // for aggregate sector ROE
  epsPrev?: number | null                        // latest full-year EPS, for EPS growth
}

interface Props {
  symbol:    string
  overview:  Overview | null
  snapFunds: StatementData | null
  peers:     PeerData[]
  peersLoad: boolean
  peerView:  'ranked'
}

const MEDALS = ['🥇', '🥈', '🥉']

function symColor(s: string) {
  const h = s.split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  const hues = [210, 160, 280, 30, 320, 180, 60, 240]
  return `hsl(${hues[h % hues.length]},55%,52%)`
}

type PeerEntry = {
  symbol: string; name: string; isSelf: boolean
  price: number; changePct: number; eps: number | null
  pe: number | null; divY: number | null; roe: number | null
  de: number | null; pb: number | null; mc: number | null
  pos52w: number | null
}

function PremiumCard({ label, entries, getValue, fmt, lowerBetter = false }: {
  label: string; entries: PeerEntry[]
  getValue: (e: PeerEntry) => number | null
  fmt: (v: number) => string; lowerBetter?: boolean
}) {
  const vals = entries.map(e => ({ ...e, v: getValue(e) })).filter(e => e.v != null) as (PeerEntry & { v: number })[]
  if (!vals.length) return null
  const selfEntry = vals.find(e => e.isSelf)
  const selfVal = selfEntry?.v ?? null
  const sorted = [...vals].sort((a, b) => lowerBetter ? a.v - b.v : b.v - a.v)
  const rank = selfVal != null ? sorted.findIndex(e => e.isSelf) + 1 : null
  const maxAbs = Math.max(...vals.map(e => Math.abs(e.v)), 1)
  const fillPct = (e: { v: number }) => maxAbs > 0 ? Math.abs(e.v) / maxAbs * 100 : 0
  const rankBarW = rank != null ? ((vals.length - rank + 1) / vals.length) * 100 : 0

  return (
    <div style={{ border: '1px solid var(--bg-border)', borderRadius: 12, overflow: 'hidden' }}>
      <div className="flex items-center justify-between px-4 py-2.5"
        style={{ background: 'var(--bg-hover)', borderBottom: '1px solid var(--bg-border)' }}>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>{label}</span>
          {selfVal != null && (
            <span className="text-xs font-medium" style={{ color: '#FEA500' }}>{fmt(selfVal)}</span>
          )}
        </div>
        {rank != null && (
          <span className="text-[10px] font-medium px-2.5 py-0.5 rounded-full"
            style={{ background: 'var(--bg-hover)', color: 'var(--text-primary)', border: '1px solid var(--bg-border)' }}>
            #{rank} / {vals.length}
          </span>
        )}
      </div>
      {rank != null && (
        <div style={{ height: 3, background: 'var(--bg-border)' }}>
          <div style={{ height: '100%', width: `${rankBarW}%`, background: '#FEA500', transition: 'width 0.4s ease' }} />
        </div>
      )}
      <div style={{ background: 'var(--bg-card)' }}>
        {sorted.map((e, i) => {
          const pct = fillPct(e)
          const isNeg = e.v < 0
          const rowBg = e.isSelf ? 'rgba(254,165,0,0.12)' : 'transparent'
          const fillColor = e.isSelf ? 'rgba(254,165,0,0.38)' : isNeg ? 'rgba(220,38,38,0.1)' : 'rgba(100,160,100,0.18)'
          const textColor = e.isSelf ? 'color-mix(in srgb, var(--text-primary) 82%, transparent)' : isNeg ? 'var(--color-down)' : 'var(--text-secondary)'
          return (
            <div key={e.symbol} className="relative flex items-center gap-2 px-3"
              style={{
                height: e.isSelf ? 42 : 34,
                borderBottom: i < sorted.length - 1 ? '1px solid var(--bg-border)' : 'none',
                background: rowBg,
                boxShadow: e.isSelf ? 'inset 0 0 0 1px rgba(254,165,0,0.7)' : 'none',
                borderLeft: e.isSelf ? '4px solid #FEA500' : '3px solid transparent',
              }}>
              <div style={{ position: 'absolute', inset: 0, width: `${pct}%`, background: fillColor, pointerEvents: 'none' }} />
              <div style={{ width: 20, flexShrink: 0, textAlign: 'center', position: 'relative', zIndex: 1 }}>
                {i < 3
                  ? <span style={{ fontSize: 12 }}>{MEDALS[i]}</span>
                  : <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>{i + 1}</span>
                }
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: 104, flexShrink: 0, position: 'relative', zIndex: 1 }}>
                <SymbolLogo symbol={e.symbol} size={e.isSelf ? 26 : 22} isSelf={e.isSelf} />
                <span style={{ fontSize: e.isSelf ? 15 : 12, fontWeight: e.isSelf ? 700 : 500, color: e.isSelf ? 'color-mix(in srgb, var(--text-primary) 82%, transparent)' : 'var(--text-secondary)' }}>{e.symbol}</span>
              </div>
              <div style={{ flex: 1 }} />
              <span style={{ fontSize: e.isSelf ? 16 : 13, fontWeight: e.isSelf ? 700 : 400, fontVariantNumeric: 'tabular-nums', color: textColor, position: 'relative', zIndex: 1 }}>{fmt(e.v)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function SectionGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2 px-1">
        <span className="text-[11px] font-medium" style={{ color: 'var(--text-primary)' }}>{title}</span>
        <div className="flex-1 h-px" style={{ background: 'var(--bg-border)' }} />
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

export function StockPeersTab({ symbol, overview, snapFunds, peers, peersLoad }: Props) {
  // ROE for this stock: not in Capital Stake's fundamentals, so calculate from the stored
  // annual income statement + balance sheet (same formula as the Fundamentals tab).
  const [ownRoe, setOwnRoe] = React.useState<number | null>(null)
  React.useEffect(() => {
    let alive = true
    const get = (type: 'income' | 'balance') =>
      fetch(`/api/stock/${symbol}/statement?type=${type}&interval=annual`)
        .then(r => r.json()).then(j => j?.data ?? null).catch(() => null)
    Promise.all([get('income'), get('balance')])
      .then(([inc, bal]) => { if (alive) setOwnRoe(roeFromStatements(inc, bal)) })
    return () => { alive = false }
  }, [symbol])

  if (peersLoad) {
    return (
      <div className="rounded-2xl border border-[var(--bg-border)] bg-[var(--bg-card)] p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-10 rounded" style={{ backgroundColor: 'var(--bg-hover)' }} />
        ))}
      </div>
    )
  }

  if (peers.length === 0) {
    return <div className="rounded-2xl border border-[var(--bg-border)] bg-[var(--bg-card)] p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] text-sm py-8 text-center" style={{ color: 'var(--text-secondary)' }}>No peer data available.</div>
  }

  const selfPrice = overview?.price ?? 0

  function pickSelf(pattern: RegExp): number | null {
    return snapFunds?.fields.find(f => !f.is_heading && pattern.test(f.label))?.values[0] ?? null
  }

  const selfEps  = pickSelf(/\beps\b|earnings per share/i)
  // Dividend yield at today's price; DPS = larger of TTM and the latest full year (Capital Stake's figure used an older price)
  const selfDivY = liveDividendYield(headlineDps(snapFunds?.fields.find(f => !f.is_heading && /dividend per share/i.test(f.label))?.values), selfPrice) ?? pickSelf(/dividend yield/i)
  const selfPe   = selfEps != null && selfEps > 0 ? selfPrice / selfEps : null
  const selfRoe  = pickSelf(/return on equity|roe\b/i) ?? ownRoe
  // Capital Stake reports long-term D/E as a percentage (91.55 = 0.92x); show times
  const selfDeRaw = pickSelf(/debt.?to.?equity|debt.?equity|de ratio/i)
  const selfDe   = selfDeRaw != null ? selfDeRaw / 100 : null
  const selfPb   = pickSelf(/price.?book|p\/b\b/i)
  const selfMc   = overview?.marketCap ?? 0
  const selfChgPct = overview?.changePct ?? 0
  const self52W = overview && overview.high52 > 0 && overview.low52 > 0 && selfPrice > 0 && overview.high52 > overview.low52
    ? ((selfPrice - overview.low52) / (overview.high52 - overview.low52)) * 100 : null

  const allEntries: PeerEntry[] = [
    {
      symbol, name: overview?.name ?? symbol, isSelf: true,
      price: selfPrice, changePct: selfChgPct, eps: selfEps,
      pe: selfPe, divY: selfDivY, roe: selfRoe,
      de: selfDe, pb: selfPb, mc: selfMc || null, pos52w: self52W,
    },
    ...peers.map(p => {
      const pe = p.eps != null && p.eps > 0 ? p.price / p.eps : null
      const pos52w = p.high52 > 0 && p.low52 > 0 && p.price > 0 && p.high52 > p.low52
        ? ((p.price - p.low52) / (p.high52 - p.low52)) * 100 : null
      return {
        symbol: p.symbol, name: p.name, isSelf: false,
        price: p.price, changePct: p.changePct, eps: p.eps,
        pe, divY: p.divYield, roe: p.roe, de: p.de, pb: p.pb,
        mc: p.marketCap || null, pos52w,
      }
    }),
  ]


  const validEps  = allEntries.map(e => e.eps).filter((v): v is number => v != null)
  const avg = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null
  // Aggregate sector P/E = total market cap ÷ total net profit of the OTHER
  // companies (this stock excluded). Loss-makers are included — they reduce
  // total profit — and no single outlier P/E can skew the result.
  // Net profit per company = market cap × EPS ÷ price (i.e. shares × EPS).
  const peAgg = allEntries.reduce((acc, e) => {
    if (e.isSelf || e.eps == null || !e.mc || !(e.price > 0)) return acc
    acc.mc += e.mc
    acc.profit += (e.mc * e.eps) / e.price
    acc.n += 1
    return acc
  }, { mc: 0, profit: 0, n: 0 })
  const sectorPe   = peAgg.n && peAgg.profit > 0 ? peAgg.mc / peAgg.profit : null
  // Aggregate sector dividend yield = total dividends ÷ total market cap of the OTHER companies
  // (dividends = yield × market cap), i.e. a market-cap-weighted yield; this stock excluded.
  const dyAgg = allEntries.reduce((acc, e) => {
    if (e.isSelf || e.divY == null || !(e.divY >= 0) || !e.mc || !(e.mc > 0)) return acc
    acc.div += (e.divY / 100) * e.mc; acc.mc += e.mc; acc.n += 1
    return acc
  }, { div: 0, mc: 0, n: 0 })
  const sectorDivY = dyAgg.mc > 0 ? (dyAgg.div / dyAgg.mc) * 100 : null
  // Aggregate sector ROE = Σ profit ÷ Σ equity of the OTHER companies (this stock excluded),
  // same idea as sector P/E: bigger companies weigh more, one loss-maker can't swing it.
  const roeAgg     = aggregateRoe(peers)
  const sectorRoe  = roeAgg.roe
  void validEps
  // EPS growth: TTM EPS vs the latest full year (same as the Fundamentals tab's "Change").
  // EPS itself isn't comparable across companies (different share counts), growth % is.
  const growth = (now: number | null, prev: number | null) =>
    now == null || prev == null || prev === 0 ? null : ((now - prev) / Math.abs(prev)) * 100
  const selfEpsPrev = snapFunds?.fields.find(f => !f.is_heading && /\beps\b|earnings per share/i.test(f.label))?.values[1] ?? null
  const selfEpsGrowth = growth(selfEps, selfEpsPrev)
  // Aggregate sector EPS growth = growth of the peers' combined profit (EPS × shares,
  // shares = market cap ÷ price), this stock excluded — big companies weigh more.
  const epsAgg = peers.reduce((acc, p) => {
    if (p.eps == null || p.epsPrev == null || !(p.price > 0) || !(p.marketCap > 0)) return acc
    const shares = p.marketCap / p.price
    acc.now += p.eps * shares; acc.prev += p.epsPrev * shares; acc.n += 1
    return acc
  }, { now: 0, prev: 0, n: 0 })
  const sectorEpsGrowth = epsAgg.n ? growth(epsAgg.now, epsAgg.prev) : null
  const fmtPct = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`

  return (
    <div className="space-y-4">
      {/* KPI Summary Cards — styled like the Shareholders summary cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: 'P / E',          icon: Scale,      accent: '#3b82f6', self: selfPe,   sector: sectorPe,   lowerIsBetter: true,
            val: selfPe   != null ? selfPe.toFixed(1)          : '—', sub: sectorPe   ? `Sector ${sectorPe.toFixed(1)} · aggregate of ${peAgg.n} peers`  : peAgg.n ? 'Sector P/E n/a · net loss overall' : 'Sector P/E n/a' },
          { label: 'Dividend Yield', icon: HandCoins,  accent: '#8b5cf6', self: selfDivY, sector: sectorDivY, lowerIsBetter: false,
            val: selfDivY != null ? `${selfDivY.toFixed(2)}%`  : '—', sub: sectorDivY != null ? `Sector ${sectorDivY.toFixed(2)}% · aggregate of ${dyAgg.n} peers` : 'Sector yield n/a' },
          { label: 'ROE',            icon: TrendingUp, accent: '#10b981', self: selfRoe,  sector: sectorRoe,  lowerIsBetter: false,
            val: selfRoe  != null ? `${selfRoe.toFixed(2)}%`   : '—', sub: sectorRoe != null ? `Sector ${sectorRoe.toFixed(2)}% · aggregate of ${roeAgg.n} peers` : 'Sector ROE n/a' },
          { label: 'EPS Growth',     icon: Coins,      accent: '#FEA500', self: selfEpsGrowth, sector: sectorEpsGrowth, lowerIsBetter: false, points: true,
            val: selfEpsGrowth != null ? fmtPct(selfEpsGrowth) : '—',
            sub: `${selfEps != null ? `EPS Rs ${selfEps.toFixed(2)} TTM` : 'EPS n/a'} · ${sectorEpsGrowth != null ? `Sector ${fmtPct(sectorEpsGrowth)} (${epsAgg.n} peers)` : 'Sector n/a'}` },
        ].map(c => {
          // Growth rates compare in percentage POINTS (e.g. +7.9% vs +3.0% = +4.9 pts)
          const pts   = 'points' in c && c.points
          const has   = c.self != null && c.sector != null && (pts || c.sector !== 0)
          const diff  = has ? (pts ? c.self! - c.sector! : ((c.self! - c.sector!) / Math.abs(c.sector!)) * 100) : null
          // Within ±10% of the sector counts as in line (neutral colour)
          const same  = diff != null && Math.abs(diff) < (pts ? 2 : 10)   // ±2 pts for growth, ±10% otherwise
          const good  = diff != null && (c.lowerIsBetter ? diff < 0 : diff > 0)
          const negVal = c.self != null && c.self < 0
          return (
            <div key={c.label} className="rounded-xl p-3 sm:p-4 relative overflow-hidden min-w-0"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }}>
              <div className="absolute -top-5 -right-5 w-16 h-16 rounded-full" style={{ background: `${c.accent}22` }} />
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 relative">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${c.accent}2e`, color: c.accent }}>
                    <c.icon size={14} strokeWidth={2.4} />
                  </span>
                  <span className="text-[11px] font-medium leading-tight" style={{ color: 'var(--text-primary)' }}>{c.label}</span>
                </span>
                {diff != null && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap"
                    style={same
                      ? { background: 'var(--bg-hover)', color: 'var(--text-secondary)' }
                      : good
                        ? { background: 'rgba(22,163,74,0.14)', color: '#16a34a' }
                        : { background: 'rgba(220,38,38,0.14)', color: '#dc2626' }}>
                    {!same && (diff > 0
                      ? <TrendingUp size={12} strokeWidth={2.6} />
                      : <TrendingDown size={12} strokeWidth={2.6} />)}
                    {same ? 'In line with sector'
                      : pts ? `${Math.abs(diff).toFixed(1)} pts vs sector`
                      : `${Math.abs(diff) >= 999 ? '999+' : Math.abs(diff).toFixed(0)}% vs sector`}
                  </span>
                )}
              </div>
              <p className="text-xl sm:text-2xl font-medium tabular-nums mt-2.5 sm:mt-3 relative truncate"
                style={{ color: negVal ? '#dc2626' : 'var(--text-primary)' }}>{c.val}</p>
              <p className="text-[11px] font-medium leading-snug relative mt-0.5" style={{ color: 'var(--text-secondary)' }}>{c.sub}</p>
            </div>
          )
        })}
      </div>

      {/* Comparison card */}
      <div className="rounded-2xl border border-[var(--bg-border)] bg-[var(--bg-card)] p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]" style={{ padding: '1rem' }}>
        <div className="flex items-center justify-between mb-4 px-1">
          <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>Sector Comparison</span>
        </div>
        <div className="space-y-5">
          <SectionGroup title="Price & Market">
            <PremiumCard label="Price"       entries={allEntries} getValue={e => e.price}    fmt={v => `Rs ${v.toFixed(0)}`} />
            {/* changePct is a fraction from Capital Stake (0.0123 = 1.23%) */}
            <PremiumCard label="Chg %"       entries={allEntries} getValue={e => e.changePct} fmt={v => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)}%`} />
            <PremiumCard label="Mkt Cap"     entries={allEntries} getValue={e => e.mc}        fmt={v => v >= 1e9 ? `${(v / 1e9).toFixed(1)}B` : `${(v / 1e6).toFixed(0)}M`} />
            <PremiumCard label="52W Position" entries={allEntries} getValue={e => e.pos52w}  fmt={v => `${v.toFixed(0)}%`} />
          </SectionGroup>
          <SectionGroup title="Valuation">
            <PremiumCard label="P / E"    entries={allEntries} getValue={e => e.pe != null && e.pe > 0 && e.pe < 500 ? e.pe : null} fmt={v => v.toFixed(1)} lowerBetter />
            <PremiumCard label="P / B"    entries={allEntries} getValue={e => e.pb}   fmt={v => `${v.toFixed(2)}x`} lowerBetter />
            <PremiumCard label="Div Yield" entries={allEntries} getValue={e => e.divY} fmt={v => `${v.toFixed(2)}%`} />
          </SectionGroup>
          <SectionGroup title="Profitability">
            <PremiumCard label="EPS" entries={allEntries} getValue={e => e.eps} fmt={v => `Rs ${v.toFixed(2)}`} />
            <PremiumCard label="ROE" entries={allEntries} getValue={e => e.roe} fmt={v => `${v.toFixed(2)}%`} />
          </SectionGroup>
          <SectionGroup title="Leverage">
            <PremiumCard label="D / E" entries={allEntries} getValue={e => e.de} fmt={v => `${v.toFixed(2)}x`} lowerBetter />
          </SectionGroup>
        </div>
      </div>
    </div>
  )
}

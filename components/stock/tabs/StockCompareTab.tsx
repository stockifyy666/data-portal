'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Overview, StatementData } from '../stock-detail-types'
import type { StockQuote } from '@/types/market'
import { SectionHeading } from '../stock-detail-helpers'
import SymbolLogo from '@/components/ui/SymbolLogo'
import { headlineDps } from '@/lib/fundamentals/derived'

type PeerData = {
  symbol: string; name: string; price: number; volume: number
  marketCap: number; eps: number | null; divYield: number | null
  roe: number | null; pb: number | null; de: number | null
}

type Props = {
  symbol:    string
  overview:  Overview | null
  snapFunds: StatementData | null
  peers:     PeerData[]
  peersLoad: boolean
  allQuotes: StockQuote[]
}

type Live = { eps: number | null; pe: number | null; pb: number | null; divY: number | null; dps: number | null; roe: number | null; de: number | null }

/**
 * Same maths as the Fundamentals tab:
 *   P/E = price ÷ EPS · P/B = price ÷ BVPS · Div yield = DPS ÷ price   (current price)
 *   ROE = profit after tax ÷ total equity × 100 (TTM profit, latest balance sheet) when not reported
 *   D/E = interest-bearing debt ÷ total equity when not reported
 */
async function fetchLive(sym: string, price: number): Promise<Live> {
  const get = (type: string) =>
    fetch(`/api/stock/${sym}/statement?type=${type}&interval=annual`)
      .then(r => r.ok ? r.json() : null).then(j => (j?.data ?? null) as StatementData | null).catch(() => null)
  const [fund, inc, bal] = await Promise.all([get('fundamentals'), get('income'), get('balance')])

  // Column to read: TTM/MRQ if present, else the latest period
  const col = (st: StatementData | null) => {
    if (!st?.periods?.length) return -1
    const t = st.periods.findIndex(p => ['TTM', 'MRQ'].includes(String(p.year).toUpperCase()))
    if (t >= 0) return t
    let best = 0
    st.periods.forEach((p, i) => { if (String(p.period_end) > String(st.periods[best].period_end)) best = i })
    return best
  }
  const pick = (st: StatementData | null, pats: RegExp[]) => {
    const i = col(st); if (!st || i < 0) return null
    for (const re of pats) {
      const f = st.fields.find(x => !x.is_heading && re.test(x.label.trim()))
      const v = f?.values[i]
      if (v != null && Number.isFinite(Number(v))) return Number(v)
    }
    return null
  }

  const eps  = pick(fund, [/^earnings per share|^eps\b/i])
  const bvps = pick(fund, [/book value per share/i])
  // Larger of TTM and the latest full year (TTM misses an interim paid just over a year ago)
  const dpsCol = col(fund)
  const dps  = dpsCol >= 0 ? headlineDps(fund?.fields.find(x => !x.is_heading && /dividend per share/i.test(x.label.trim()))?.values.slice(dpsCol)) : null
  const pat  = pick(inc,  [/^profit.*after tax/i, /^net profit/i])
  const eq   = pick(bal,  [/^total equity$/i, /^total shareholders'? equity/i])

  let roe = pick(fund, [/return on equity|\broe\b/i])
  if (roe == null && pat != null && eq) roe = (pat / Math.abs(eq)) * 100

  let de = pick(fund, [/total debt.?to.?equity/i, /^debt.?to.?equity/i])
  if (de == null && eq && eq > 0) {
    const parts = [
      [/^long[\s-]+term (loan|financing|borrowings?)\s*$/i, /^(sukuk|term finance certificates)/i],
      [/^short[\s-]+term (borrowings?|financing|running finance)\s*$/i, /^running finance/i],
      [/^current portion of long[\s-]+term (loans?|financing|borrowings?)\s*$/i],
      [/^lease liabilit(y|ies)\s*$/i, /liability against assets subject to finance lease/i],
      [/^current portion of lease liabilit/i],
    ].map(ps => pick(bal, ps)).filter((v): v is number => v != null)
    if (parts.length) de = parts.reduce((a, b) => a + Math.abs(b), 0) / eq
  }

  const ok = price > 0
  return {
    eps,
    pe:   ok && eps != null && eps > 0 ? price / eps : null,
    pb:   ok && bvps != null && bvps > 0 ? price / bvps : null,
    divY: ok && dps != null ? (dps / price) * 100 : pick(fund, [/dividend yield/i]),
    dps,
    roe,
    de,
  }
}

export function StockCompareTab({ symbol, overview, snapFunds, peers, peersLoad }: Props) {
  const [cmpSearch,         setCmpSearch]         = useState('')
  const [cmpDropOpen,       setCmpDropOpen]        = useState(false)
  const [cmpSelected,       setCmpSelected]        = useState<string[]>([])
  const [cmpResults,        setCmpResults]         = useState<string[] | null>(null)
  const [cmpMetricSelected, setCmpMetricSelected]  = useState<string[]>([])
  const [cmpMetricDropOpen, setCmpMetricDropOpen]  = useState(false)
  const [cmpMetricCustom,   setCmpMetricCustom]    = useState('')
  const [cmpMetricLoading,  setCmpMetricLoading]   = useState(false)
  const [cmpMetricData,     setCmpMetricData]      = useState<Record<string,Record<string,{year:string;value:number}[]>>>({})
  const [cmpMetricSearch,   setCmpMetricSearch]    = useState('')
  // Real line items from this stock's own statements (Capital Stake data)
  const [stmtGroups,        setStmtGroups]         = useState<{ label: string; items: string[]; bold: string[] }[] | null>(null)
  // Ratios recalculated at the current price for every compared company
  const [live,              setLive]               = useState<Record<string, Live>>({})
  // Race board: logos start at 0 and slide to their values after each Compare
  const [raceGo,            setRaceGo]             = useState(false)
  // Phones: race rows stack (label above a full-width track) with smaller logos
  const [isMobile,          setIsMobile]           = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const on = () => setIsMobile(mq.matches)
    on(); mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  useEffect(() => {
    setRaceGo(false)
    // Wait for custom-metric data too, so its bars and lines mount at 0 before animating
    if (!cmpResults || cmpMetricLoading) return
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setRaceGo(true)) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [cmpResults, cmpMetricLoading])

  useEffect(() => {
    let alive = true
    const SRC = [
      { label: 'Income Statement', type: 'income'       },
      { label: 'Balance Sheet',    type: 'balance'      },
      { label: 'Cash Flow',        type: 'cashflow'     },
      { label: 'Key Ratios',       type: 'fundamentals' },
    ]
    Promise.all(SRC.map(src =>
      fetch(`/api/stock/${symbol}/statement?type=${src.type}&interval=annual`)
        .then(r => r.json())
        .then(j => {
          const fields = ((j?.data?.fields ?? []) as StatementData['fields'])
            .filter(f => !f.is_heading && f.label?.trim() && f.values.some(v => v != null && v !== 0))
          const items: string[] = []
          const bold: string[] = []
          for (const f of fields) {
            const l = f.label.trim()
            if (items.some(x => x.toLowerCase() === l.toLowerCase())) continue
            items.push(l)
            if (/^(total|net|profit|gross|operating)\b/i.test(l)) bold.push(l)
          }
          return { label: src.label, items, bold }
        })
        .catch(() => ({ label: src.label, items: [] as string[], bold: [] as string[] }))
    )).then(groups => {
      if (!alive) return
      const real = groups.filter(g => g.items.length)
      setStmtGroups(real.length ? real : null)
    })
    return () => { alive = false }
  }, [symbol])

  useEffect(() => {
    if (!cmpResults) return
    let alive = true
    const syms = [symbol, ...cmpResults].filter(s => !live[s])
    Promise.all(syms.map(async s => {
      const price = s === symbol ? (overview?.price ?? 0) : (peers.find(p => p.symbol === s)?.price ?? 0)
      return [s, await fetchLive(s, price)] as const
    })).then(rows => { if (alive && rows.length) setLive(prev => ({ ...prev, ...Object.fromEntries(rows) })) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmpResults, symbol])

  function cmpToggle(sym: string) {
    setCmpSelected(prev =>
      prev.includes(sym) ? prev.filter(s => s !== sym) : prev.length < 3 ? [...prev, sym] : prev
    )
  }

  // Pick a value from self's snapFunds by regex
  function pickSelf(pattern: RegExp): number | null {
    return snapFunds?.fields.find(f => !f.is_heading && pattern.test(f.label.trim()))?.values[0] ?? null
  }

  // Pool: self + all peers (from UAT stocks + quote + fundamentals)
  const peerMap = new Map(peers.map(p => [p.symbol, p]))
  const allPool = [
    { symbol, name: String(overview?.name ?? symbol) },
    ...peers.map(p => ({ symbol: p.symbol, name: p.name })),
  ]

  const searchLow = cmpSearch.trim().toLowerCase()
  const dropItems = allPool.filter(p =>
    p.symbol !== symbol &&
    (searchLow === '' || p.symbol.toLowerCase().includes(searchLow) || p.name.toLowerCase().includes(searchLow))
  )

  type CmpStock = {
    symbol: string; name: string; color: string
    price: number; volume: number; eps: number; pe: number
    dps: number; divY: number; mc: number; roe: number; pb: number; de: number
  }
  const COLORS = ['#FEA500','#3b82f6','#16a34a','#a855f7']

  function buildStock(sym: string, color: string): CmpStock {
    const peer  = peerMap.get(sym)
    const isSelf = sym === symbol

    // For self: use overview (UAT market data) + snapFunds (UAT fundamentals)
    // For peers: use peerData (which comes from UAT quote + fundamentals APIs)
    const price   = isSelf ? (overview?.price ?? 0)     : (peer?.price     ?? 0)
    const volume  = isSelf ? (overview?.volume ?? 0)    : (peer?.volume    ?? 0)
    const mc      = isSelf ? (overview?.marketCap ?? 0) : (peer?.marketCap ?? 0)
    const eps     = isSelf ? (pickSelf(/\beps\b|earnings per share/i) ?? 0)     : (peer?.eps     ?? 0)
    const divY    = isSelf ? (pickSelf(/dividend yield/i)              ?? 0)     : (peer?.divYield ?? 0)
    const roe     = isSelf ? (pickSelf(/return on equity|roe\b/i)      ?? 0)     : (peer?.roe     ?? 0)
    const pb      = isSelf ? (pickSelf(/price.?book|p\/b\b/i)          ?? 0)     : (peer?.pb      ?? 0)
    const de      = isSelf ? (pickSelf(/debt.?to.?equity|de ratio/i)   ?? 0)     : (peer?.de      ?? 0)
    const L = live[sym]
    const epsN = L?.eps ?? eps
    const pe   = L?.pe ?? (epsN > 0 && price > 0 ? price / epsN : 0)

    return {
      symbol: sym,
      name:   allPool.find(p => p.symbol === sym)?.name ?? sym,
      color,
      price, volume,
      eps:  epsN,
      pe,
      dps:  L?.dps ?? 0,
      divY: L?.divY ?? divY,
      mc,
      roe:  L?.roe ?? roe,
      pb:   L?.pb ?? pb,
      de:   L?.de ?? de,
    }
  }

  const compareStocks: CmpStock[] = cmpResults
    ? [buildStock(symbol, COLORS[0]), ...cmpResults.map((s, i) => buildStock(s, COLORS[i+1]))]
    : []

  const customTrimmed = cmpMetricCustom.trim()
  const effectiveMetrics: string[] = [
    ...cmpMetricSelected,
    ...(customTrimmed && !cmpMetricSelected.includes(customTrimmed) ? [customTrimmed] : []),
  ]
  const hasCustomMetric = effectiveMetrics.length > 0

  function fmtMC(mc: number) {
    if (!mc) return '-'
    if (mc>=1e12) return `${(mc/1e12).toFixed(2)}T`
    if (mc>=1e9)  return `${(mc/1e9).toFixed(2)}B`
    if (mc>=1e6)  return `${(mc/1e6).toFixed(1)}M`
    return mc.toFixed(0)
  }

  const FALLBACK_GROUPS = [
    { label: 'Income Statement', items: ['Revenue','Net Revenue','Gross Profit','Operating Profit','EBITDA','Net Profit','Finance Cost','Tax Expense','Other Income','Depreciation'] },
    { label: 'Balance Sheet',    items: ['Total Assets','Total Equity','Total Debt','Cash & Equivalents','Inventory','Retained Earnings','Capital Expenditure','Total Liabilities'] },
    { label: 'Cash Flow',        items: ['Operating Cash Flow','Investing Cash Flow','Financing Cash Flow','Free Cash Flow','Net Cash Flow'] },
    { label: 'Key Ratios',       items: ['EPS','Book Value Per Share','Dividend Per Share','Dividend Yield','P/E Ratio','Price Book Ratio','Return on Equity','Return on Assets','Net Profit Margin','Debt to Equity'] },
    { label: 'Banking',          items: ['Advances','Deposits','Net Interest Income','Investments','Markup Income','NPL','Net Interest Margin'] },
  ].map(g => ({ ...g, bold: [] as string[] }))
  const q = cmpMetricSearch.trim().toLowerCase()
  const METRIC_GROUPS = (stmtGroups ?? FALLBACK_GROUPS)
    .map(g => ({ ...g, items: q ? g.items.filter(m => m.toLowerCase().includes(q)) : g.items }))
    .filter(g => g.items.length)

  function toggleMetric(m: string) {
    setCmpMetricSelected(prev =>
      prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m]
    )
    setCmpMetricData({})
    setCmpResults(null)
  }
  function addCustom() {
    const t = cmpMetricCustom.trim()
    if (t && !cmpMetricSelected.includes(t)) {
      setCmpMetricSelected(prev => [...prev, t])
      setCmpMetricCustom('')
      setCmpMetricData({})
      setCmpResults(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Selection card */}
      <div className="card !p-0 overflow-visible">
        <div className="px-5 pt-4 pb-3" style={{ borderBottom: '1px solid var(--bg-border)' }}>
          <SectionHeading>Compare Sector</SectionHeading>
          <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Put {symbol} side by side with up to 3 companies from its sector
          </p>
        </div>

        <div className="grid lg:grid-cols-2">
        {/* Left: companies */}
        <div className="p-5 space-y-3 min-w-0 lg:border-r" style={{ borderColor: 'var(--bg-border)' }}>
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-bold" style={{ color:'var(--text-primary)' }}>Companies</p>
          <span className="text-[11px] font-semibold tabular-nums" style={{ color:'var(--text-secondary)' }}>{cmpSelected.length + 1} / 4</span>
        </div>

        {/* Four slots: this stock + 3 peers */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="relative rounded-xl p-2.5 flex flex-col items-center text-center gap-1"
            style={{ background:'rgba(254,165,0,0.08)', border:'1px solid rgba(254,165,0,0.45)' }}>
            <span className="absolute top-1.5 right-1.5 text-[8.5px] font-bold px-1 rounded" style={{ background:'#FEA500', color:'#fff' }}>You</span>
            <SymbolLogo symbol={symbol} size={30} />
            <p className="text-[12px] font-bold leading-tight" style={{ color:'var(--text-primary)' }}>{symbol}</p>
          </div>
          {[0, 1, 2].map(idx => {
            const sym = cmpSelected[idx]
            const col = COLORS[idx + 1]
            return sym ? (
              <div key={sym} className="relative rounded-xl p-2.5 flex flex-col items-center text-center gap-1"
                style={{ background:`${col}12`, border:`1px solid ${col}55` }}>
                <button onClick={() => setCmpSelected(p => p.filter(s => s !== sym))} aria-label={`Remove ${sym}`}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full flex items-center justify-center text-[10px] hover:bg-[var(--bg-hover)]"
                  style={{ color:'var(--text-secondary)' }}>{'✕'}</button>
                <SymbolLogo symbol={sym} size={30} />
                <p className="text-[12px] font-bold leading-tight" style={{ color: col }}>{sym}</p>
              </div>
            ) : (
              <button key={`empty-${idx}`} type="button"
                onClick={() => { setCmpDropOpen(true); (document.getElementById('cmp-search') as HTMLInputElement | null)?.focus() }}
                className="rounded-xl p-2.5 flex flex-col items-center justify-center gap-1 min-h-[76px] transition-colors hover:border-[#FEA500]"
                style={{ border:'1.5px dashed var(--bg-border)', color:'var(--text-secondary)' }}>
                <span className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[16px] leading-none" style={{ background:'var(--bg-hover)' }}>+</span>
                <span className="text-[11px] font-semibold">Add peer</span>
              </button>
            )
          })}
        </div>

        {/* Search dropdown */}
        <div className="relative">
          {peersLoad ? (
            <div className="h-9 rounded-lg animate-pulse" style={{ backgroundColor:'var(--bg-hover)' }} />
          ) : (
            <>
              <div className="relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" width="13" height="13" viewBox="0 0 13 13" fill="none">
                  <circle cx="5.5" cy="5.5" r="4" stroke="var(--text-muted)" strokeWidth="1.5"/>
                  <path d="M9 9L11.5 11.5" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                <input
                  id="cmp-search"
                  type="text"
                  value={cmpSearch}
                  onChange={e => { setCmpSearch(e.target.value); setCmpDropOpen(true) }}
                  onFocus={() => setCmpDropOpen(true)}
                  placeholder={cmpSelected.length >= 3 ? 'All 3 slots filled. Remove one to swap' : 'Search companies in this sector…'}
                  className="w-full pl-9 pr-8 py-2.5 rounded-lg border text-[13px] focus:outline-none transition-all focus:border-[#FEA500] focus:shadow-[0_0_0_3px_#FEA50022]"
                  style={{ backgroundColor:'var(--bg-hover)', borderColor:'var(--bg-border)', color:'var(--text-primary)' }}
                />
                {cmpSearch && (
                  <button onClick={() => { setCmpSearch(''); setCmpDropOpen(false) }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs opacity-50 hover:opacity-100"
                    style={{ color: 'var(--text-secondary)' }}>{'✕'}</button>
                )}
              </div>

              {cmpDropOpen && (
                <>
                  <div className="fixed inset-0 z-10" onMouseDown={() => setCmpDropOpen(false)} />
                  <div className="absolute z-20 top-full mt-1 w-full rounded-xl overflow-hidden shadow-xl max-h-56 overflow-y-auto"
                    style={{ backgroundColor:'var(--bg-card)', border:'1px solid var(--bg-border)' }}>
                    {dropItems.length === 0 ? (
                      <p className="px-4 py-3 text-xs" style={{ color: 'var(--text-secondary)' }}>No matches</p>
                    ) : dropItems.map(item => {
                      const isSel = cmpSelected.includes(item.symbol)
                      const isFull = !isSel && cmpSelected.length >= 3
                      const selIdx = cmpSelected.indexOf(item.symbol)
                      return (
                        <button key={item.symbol}
                          disabled={isFull}
                          onMouseDown={e => e.preventDefault()}
                          onClick={() => { cmpToggle(item.symbol); setCmpSearch(''); setCmpDropOpen(false) }}
                          className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                          style={{
                            backgroundColor: isSel ? 'rgba(254,165,0,0.06)' : 'transparent',
                            opacity: isFull ? 0.4 : 1,
                            cursor: isFull ? 'not-allowed' : 'pointer',
                          }}
                          onMouseEnter={e => !isFull && ((e.currentTarget as HTMLElement).style.backgroundColor = 'var(--bg-hover)')}
                          onMouseLeave={e => (e.currentTarget as HTMLElement).style.backgroundColor = isSel ? 'rgba(254,165,0,0.06)' : 'transparent'}
                        >
                          <div className="w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors"
                            style={{
                              borderColor: isSel ? COLORS[selIdx+1] : 'var(--bg-border)',
                              backgroundColor: isSel ? COLORS[selIdx+1] : 'transparent',
                            }}>
                            {isSel && <svg width="8" height="8" viewBox="0 0 8 8" fill="none"><path d="M1.5 4L3 5.5L6.5 2" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                          </div>
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <SymbolLogo symbol={item.symbol} size={26} />
                            <div className="min-w-0">
                              <p className="text-xs font-bold" style={{ color:'var(--text-primary)' }}>{item.symbol}</p>
                              <p className="text-[10px] truncate" style={{ color: 'var(--text-secondary)' }}>{item.name}</p>
                            </div>
                          </div>
                          {peerMap.get(item.symbol)?.price != null && (
                            <span className="text-[10px] font-semibold tabular-nums shrink-0" style={{ color:'var(--text-secondary)' }}>
                              Rs {peerMap.get(item.symbol)!.price.toFixed(2)}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>

        </div>

        {/* Right: metrics */}
        <div className="p-5 space-y-3 min-w-0 border-t lg:border-t-0" style={{ borderColor: 'var(--bg-border)' }}>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-bold" style={{ color:'var(--text-primary)' }}>
              Metrics <span className="font-medium text-[12px]" style={{ color: 'var(--text-secondary)' }}>· optional</span>
            </p>
            {cmpMetricSelected.length > 0 && (
              <button onMouseDown={e => e.preventDefault()}
                onClick={() => { setCmpMetricSelected([]); setCmpMetricCustom(''); setCmpMetricData({}); setCmpResults(null) }}
                className="text-[11px] font-semibold px-2 py-0.5 rounded-md transition-colors hover:bg-[rgba(254,165,0,0.12)]" style={{ color: 'var(--brand)' }}>
                Clear all
              </button>
            )}
          </div>

          {/* Dropdown trigger */}
          <div className="relative">
            <button
              onClick={() => setCmpMetricDropOpen(p => !p)}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg border text-[13px] font-medium transition-colors hover:border-[#FEA500]"
              style={{
                backgroundColor: 'var(--bg-hover)',
                borderColor: cmpMetricSelected.length > 0 ? '#FEA500' : 'var(--bg-border)',
                color: 'var(--text-primary)',
              }}>
              <span style={{ color: cmpMetricSelected.length === 0 ? 'var(--text-muted)' : 'var(--text-primary)' }}>
                {cmpMetricSelected.length === 0
                  ? 'Select metrics to compare...'
                  : `${cmpMetricSelected.length} metric${cmpMetricSelected.length > 1 ? 's' : ''} selected`}
              </span>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none"
                style={{ transform: cmpMetricDropOpen ? 'rotate(180deg)' : 'none', transition:'transform 0.15s', flexShrink:0 }}>
                <path d="M2 4L6 8L10 4" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>

            {cmpMetricDropOpen && (
              <>
                <div className="fixed inset-0 z-10" onMouseDown={() => setCmpMetricDropOpen(false)} />
                <div className="absolute z-20 top-full mt-1 w-full rounded-xl shadow-xl overflow-hidden"
                  style={{ backgroundColor:'var(--bg-card)', border:'1px solid var(--bg-border)', maxHeight:380, overflowY:'auto' }}>
                  <div className="sticky top-0 z-10 p-2" style={{ backgroundColor:'var(--bg-card)', borderBottom:'1px solid var(--bg-border)' }}>
                    <input
                      autoFocus
                      type="text"
                      value={cmpMetricSearch}
                      onChange={e => setCmpMetricSearch(e.target.value)}
                      placeholder="Search line items..."
                      className="w-full px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none"
                      style={{ backgroundColor:'var(--bg-hover)', borderColor:'var(--bg-border)', color:'var(--text-primary)' }}
                    />
                  </div>
                  {METRIC_GROUPS.length === 0 && (
                    <p className="px-3 py-4 text-xs" style={{ color:'var(--text-secondary)' }}>No matching line items</p>
                  )}

                  {METRIC_GROUPS.map(g => (
                    <div key={g.label}>
                      <div className="px-3 pt-3 pb-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>{g.label}</p>
                      </div>
                      {g.items.map(m => {
                        const sel = cmpMetricSelected.includes(m)
                        return (
                          <button key={m}
                            onMouseDown={e => e.preventDefault()}
                            onClick={() => toggleMetric(m)}
                            className="w-full flex items-center gap-3 px-3 py-2 text-left text-xs transition-colors"
                            style={{ color:'var(--text-primary)' }}
                            onMouseEnter={e => (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--bg-hover)'}
                            onMouseLeave={e => (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'}>
                            <div className="w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors"
                              style={{
                                borderColor: sel ? '#FEA500' : 'var(--bg-border)',
                                backgroundColor: sel ? '#FEA500' : 'transparent',
                              }}>
                              {sel && (
                                <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                                  <path d="M1.5 4L3 5.5L6.5 2" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                              )}
                            </div>
                            <span className={g.bold.includes(m) ? 'font-bold' : 'font-medium'} style={{ color: sel ? '#FEA500' : 'var(--text-primary)' }}>{m}</span>
                          </button>
                        )
                      })}
                    </div>
                  ))}

                  {/* Custom field */}
                  <div className="px-3 pt-3 pb-3 border-t mt-1" style={{ borderColor:'var(--bg-border)' }}>
                    <p className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-primary)' }}>Custom Field</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={cmpMetricCustom}
                        onChange={e => setCmpMetricCustom(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') addCustom() }}
                        placeholder="Type field name..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none"
                        style={{ backgroundColor:'var(--bg-hover)', borderColor:'var(--bg-border)', color:'var(--text-primary)' }}
                      />
                      <button
                        onMouseDown={e => e.preventDefault()}
                        onClick={addCustom}
                        className="px-3 py-1.5 rounded-lg text-[10px] font-bold"
                        style={{ background:'linear-gradient(135deg,#FEA500,#986300)', color:'white' }}>
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Selected chips, or what happens without any */}
          {cmpMetricSelected.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {cmpMetricSelected.map(m => (
                <span key={m} className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full text-[11px] font-semibold bg-white text-gray-800 shadow-sm dark:bg-transparent dark:text-white dark:shadow-none"
                  style={{ border:'1px solid rgba(254,165,0,0.45)' }}>
                  {m}
                  <button onMouseDown={e => e.preventDefault()} onClick={() => toggleMetric(m)} aria-label={`Remove ${m}`}
                    className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] hover:bg-[rgba(254,165,0,0.2)]" style={{ color:'#D98E00' }}>{'✕'}</button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[12px] leading-relaxed rounded-lg px-3 py-2.5" style={{ background:'var(--bg-hover)', color:'var(--text-secondary)' }}>
              Leave empty for the standard comparison: price, EPS, P/E, ROE, P/B, dividend yield and market cap.
              Pick line items like <span style={{ color:'var(--text-primary)', fontWeight: 600 }}>Gross Profit</span> to compare them year by year.
            </p>
          )}
        </div>

        </div>

        {/* Footer: summary + compare */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5" style={{ borderTop: '1px solid var(--bg-border)', background: 'color-mix(in srgb, var(--bg-hover) 45%, transparent)' }}>
        <p className="text-[12px]" style={{ color:'var(--text-secondary)' }}>
          {cmpSelected.length === 0
            ? 'Add at least one peer to compare'
            : <><span className="font-bold" style={{ color:'var(--text-primary)' }}>{cmpSelected.length + 1} companies</span>
               {' · '}{effectiveMetrics.length > 0 ? `${effectiveMetrics.length} metric${effectiveMetrics.length > 1 ? 's' : ''}` : 'standard metrics'}</>}
        </p>
        <button
          disabled={cmpSelected.length === 0}
          onClick={async () => {
            const selected = [...cmpSelected]
            setCmpResults(selected)
            if (effectiveMetrics.length === 0) return
            setCmpMetricLoading(true)
            setCmpMetricData({})
            const allSyms = [symbol, ...selected]

            type SD = import('../stock-detail-types').StatementData

            // Fetch all statement types (income, balance, cashflow annual + quarterly, fundamentals)
            // per company in parallel, then merge all fields into one lookup
            const STMT_TYPES = [
              { type: 'income',       interval: 'annual'    },
              { type: 'balance',      interval: 'annual'    },
              { type: 'cashflow',     interval: 'annual'    },
              { type: 'income',       interval: 'quarterly' },
              { type: 'balance',      interval: 'quarterly' },
              { type: 'cashflow',     interval: 'quarterly' },
              { type: 'fundamentals', interval: 'annual'    },
            ] as const

            async function fetchMergedFields(sym: string): Promise<{
              sym: string
              annual: SD | null
              quarterly: SD | null
              fundamentals: SD | null
            }> {
              const results = await Promise.all(
                STMT_TYPES.map(({ type, interval }) =>
                  fetch(`/api/stock/${sym}/statement?type=${type}&interval=${interval}`)
                    .then(r => r.json())
                    .then(j => ({ type, interval, data: (j?.data ?? null) as SD | null }))
                    .catch(() => ({ type, interval, data: null as SD | null }))
                )
              )

              // Merge annual statement fields (income + balance + cashflow) into one StatementData
              const annualStatements = results.filter(r => r.interval === 'annual' && r.type !== 'fundamentals')
              let annualMerged: SD | null = null
              for (const r of annualStatements) {
                if (!r.data) continue
                if (!annualMerged) {
                  annualMerged = { periods: r.data.periods, fields: [...r.data.fields] }
                } else {
                  // Extend periods to longest
                  if (r.data.periods.length > annualMerged.periods.length) {
                    annualMerged = { periods: r.data.periods, fields: annualMerged.fields }
                  }
                  for (const f of r.data.fields) {
                    if (!annualMerged.fields.some(e => e.label.toLowerCase() === f.label.toLowerCase())) {
                      annualMerged.fields.push(f)
                    }
                  }
                }
              }

              // Merge quarterly statement fields
              const quarterlyStatements = results.filter(r => r.interval === 'quarterly')
              let quarterlyMerged: SD | null = null
              for (const r of quarterlyStatements) {
                if (!r.data) continue
                if (!quarterlyMerged) {
                  quarterlyMerged = { periods: r.data.periods, fields: [...r.data.fields] }
                } else {
                  if (r.data.periods.length > quarterlyMerged.periods.length) {
                    quarterlyMerged = { periods: r.data.periods, fields: quarterlyMerged.fields }
                  }
                  for (const f of r.data.fields) {
                    if (!quarterlyMerged.fields.some(e => e.label.toLowerCase() === f.label.toLowerCase())) {
                      quarterlyMerged.fields.push(f)
                    }
                  }
                }
              }

              const fundsResult = results.find(r => r.type === 'fundamentals')
              return { sym, annual: annualMerged, quarterly: quarterlyMerged, fundamentals: fundsResult?.data ?? null }
            }

            const perSym = await Promise.all(allSyms.map(fetchMergedFields))

            const nested: Record<string,Record<string,{year:string;value:number}[]>> = {}
            for (const metric of effectiveMetrics) {
              nested[metric] = {}
              for (const { sym, annual, quarterly, fundamentals } of perSym) {
                // Search annual first, then fundamentals, then quarterly
                const sources = [annual, fundamentals, quarterly].filter(Boolean) as SD[]
                for (const data of sources) {
                  const mk = metric.trim().toLowerCase()
                  const field =
                    data.fields.find(f => !f.is_heading && f.label.trim().toLowerCase() === mk) ??
                    data.fields.find(f => !f.is_heading && f.label.toLowerCase().includes(mk))
                  if (field) {
                    nested[metric][sym] = data.periods
                      .map((p, i) => ({ year: String(p.year), value: (field.values[i] ?? 0) as number }))
                      .filter(r => r.value != null && r.value !== 0)
                      .slice(0, 8)
                    break
                  }
                }
              }
            }
            setCmpMetricData(nested)
            setCmpMetricLoading(false)
          }}
          className="w-full sm:w-auto px-6 py-2.5 rounded-lg text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110"
          style={{ background:'linear-gradient(135deg,#FEA500,#986300)', color:'white' }}>
          Compare
        </button>
        </div>
      </div>

      {/* Results */}
      {cmpResults && cmpResults.length > 0 && (() => {
        if (hasCustomMetric) {
          if (cmpMetricLoading) return (
            <div className="card space-y-3">
              <div className="h-4 w-40 rounded animate-pulse" style={{ backgroundColor:'var(--bg-hover)' }} />
              {[...Array(3)].map((_,i) => (
                <div key={i} className="h-20 rounded-lg animate-pulse" style={{ backgroundColor:'var(--bg-hover)' }} />
              ))}
            </div>
          )

          function detectUnit(vals: number[]): { divisor: number; label: string } {
            // Statement values from Capital Stake are in thousands (Rs '000).
            // Small values (EPS, ratios, %) are shown as-is.
            const max = Math.max(...vals.map(Math.abs).filter(Boolean), 0)
            if (max >= 1e9) return { divisor: 1e9, label: 'Rs Tn' }
            if (max >= 1e6) return { divisor: 1e6, label: 'Rs Bn' }
            if (max >= 1e4) return { divisor: 1e3, label: 'Rs Mn' }
            return             { divisor: 1,   label: ''      }
          }
          function fmtMetricVal(v: number, divisor: number) {
            if (v == null || v === 0) return '-'
            const scaled = v / divisor
            const a = Math.abs(scaled)
            return scaled.toLocaleString('en-US', { maximumFractionDigits: a >= 100 ? 1 : 2, minimumFractionDigits: a >= 100 ? 0 : 2 })
          }

          return (
            <div className="space-y-4">
              {/* Legend */}
              <div className="card flex flex-wrap gap-2 items-center py-3">
                <span className="text-[11px] font-bold mr-1" style={{ color:'var(--text-secondary)' }}>Comparing</span>
                {compareStocks.map(s => (
                  <span key={s.symbol} className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full"
                    style={{ background:`${s.color}14`, border:`1px solid ${s.color}40` }}>
                    <SymbolLogo symbol={s.symbol} size={20} />
                    <span className="text-[11px] font-bold" style={{ color:'var(--text-primary)' }}>{s.symbol}</span>
                    {s.symbol === symbol && <span className="text-[8px] font-bold px-1 py-0.5 rounded" style={{ background:'linear-gradient(135deg,#FEA500,#986300)',color:'white' }}>You</span>}
                  </span>
                ))}
              </div>

              {/* One card per metric — two per row on large screens */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {effectiveMetrics.map(metric => {
                const mData = cmpMetricData[metric] ?? {}
                const allYears = [...new Set(
                  Object.values(mData).flatMap(rows => rows.map(r => r.year))
                )].sort((a,b) => Number(b) - Number(a))

                const latestVals = compareStocks.map(s => ({
                  ...s, val: mData[s.symbol]?.[0]?.value ?? 0,
                }))
                const maxVal = Math.max(...latestVals.map(s => Math.abs(s.val)), 0.0001)
                const noData = Object.keys(mData).length === 0
                const leader = latestVals.reduce<typeof latestVals[number] | null>((b, s) => s.val && (!b || Math.abs(s.val) > Math.abs(b.val)) ? s : b, null)

                const allVals = Object.values(mData).flatMap(rows => rows.map(r => r.value))
                const unit = detectUnit(allVals)

                return (
                  <div key={metric} className="card space-y-4 min-w-0">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <SectionHeading>{metric}</SectionHeading>
                      {!noData && unit.label && (
                        <span className="text-[10px] font-semibold px-2 py-1 rounded-lg tabular-nums"
                          style={{ backgroundColor:'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                          Figures in {unit.label}
                        </span>
                      )}
                    </div>

                    {noData ? (
                      <div className="rounded-xl px-4 py-4 text-center text-xs" style={{ backgroundColor:'var(--bg-hover)', color: 'var(--text-secondary)' }}>
                        No data found for &ldquo;{metric}&rdquo; in any company&apos;s statements.
                      </div>
                    ) : (
                      <>
                        {/* Latest year: ranked by size */}
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-primary)' }}>
                            Latest · {allYears[0] ?? ''}
                          </p>
                          <Reveal active={raceGo} className="space-y-3">{go => [...latestVals].sort((a, b) => Math.abs(b.val) - Math.abs(a.val)).map((s, bi) => (
                            <div key={s.symbol} className="flex items-center gap-3">
                              <SymbolLogo symbol={s.symbol} size={24} />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-baseline justify-between mb-1.5 gap-2">
                                  <span className="text-[12px] font-semibold flex items-center gap-1.5" style={{ color:'var(--text-primary)' }}>
                                    {s.symbol}
                                    {leader?.symbol === s.symbol && latestVals.filter(x => x.val).length > 1 && (
                                      <span className="text-[9px] font-semibold px-1.5 py-px rounded" style={{ background:'var(--bg-hover)', color:'var(--text-secondary)' }}>Largest</span>
                                    )}
                                  </span>
                                  <span className="text-[12px] font-bold tabular-nums" style={{ color: s.val ? (s.val < 0 ? '#ef4444' : 'var(--text-primary)') : 'var(--text-muted)' }}>
                                    {s.val ? fmtMetricVal(s.val, unit.divisor) : 'No data'}
                                  </span>
                                </div>
                                <div className="h-[3px] rounded-full overflow-hidden" style={{ backgroundColor:'var(--bg-hover)' }}>
                                  <div className="h-full rounded-full"
                                    style={{ width: go && s.val ? `${Math.max((Math.abs(s.val)/maxVal)*100, 2)}%` : '0%', background: s.color,
                                      transition: go ? `width 2.6s cubic-bezier(.25,.75,.25,1) ${bi * 160}ms` : 'none' }} />
                                </div>
                              </div>
                            </div>
                          ))}
                          </Reveal>
                        </div>

                        {/* Trend across years */}
                        {allYears.length > 1 && (
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider mb-3 pt-1" style={{ color: 'var(--text-primary)' }}>
                              Trend · {allYears[allYears.length - 1]}–{allYears[0]}
                            </p>
                            <Reveal active={raceGo}>{go => (
                              <TrendLines
                                years={[...allYears].reverse()}
                                series={compareStocks.map(s => ({ symbol: s.symbol, color: s.color, rows: mData[s.symbol] ?? [] }))}
                                format={v => fmtMetricVal(v, unit.divisor)}
                                go={go} />
                            )}</Reveal>
                          </div>
                        )}

                        {/* Exact figures, on demand */}
                        {allYears.length > 0 && (
                          <details className="group">
                            <summary className="cursor-pointer select-none text-[11px] font-bold list-none inline-flex items-center gap-1" style={{ color:'#FEA500' }}>
                              <span className="transition-transform group-open:rotate-90">›</span> Year-by-year figures
                            </summary>
                            <div className="overflow-x-auto mt-2">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr style={{ borderBottom:'1px solid var(--bg-border)' }}>
                                    <th className="py-2 px-3 text-left font-semibold" style={{ color: 'var(--text-secondary)' }}>Year</th>
                                    {compareStocks.map(s => (
                                      <th key={s.symbol} className="py-2 px-3 text-right font-bold" style={{ color: s.color }}>{s.symbol}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {allYears.map((yr, ri) => (
                                    <tr key={yr} style={{ borderBottom: ri < allYears.length-1 ? '1px solid var(--bg-border)' : 'none' }}>
                                      <td className="py-2 px-3 font-semibold" style={{ color:'var(--text-secondary)' }}>{yr}</td>
                                      {compareStocks.map(s => {
                                        const row = mData[s.symbol]?.find(r => r.year === yr)
                                        return (
                                          <td key={s.symbol} className="py-2 px-3 text-right font-bold tabular-nums"
                                            style={{ color: row ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                                            {row ? fmtMetricVal(row.value, unit.divisor) : '-'}
                                          </td>
                                        )
                                      })}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </details>
                        )}
                      </>
                    )}
                  </div>
                )
              })}
              </div>
            </div>
          )
        }

        // DEFAULT MODE: the metric race board
        // Metric board: which way is "better" decides the Best tag
        const BOARD: { label: string; get: (s: CmpStock) => number; fmt: (v: number) => string; better: 'high' | 'low' | null; hint?: string }[] = [
          { label: 'Market cap', get: s => s.mc,     fmt: v => fmtMC(v),                    better: 'high' },
          { label: 'EPS',        get: s => s.eps,    fmt: v => `Rs ${v.toFixed(2)}`,        better: 'high' },
          { label: 'P/E',        get: s => s.pe,     fmt: v => `${v.toFixed(1)}x`,          better: 'low',  hint: 'lower = cheaper' },
          { label: 'ROE',        get: s => s.roe,    fmt: v => `${v.toFixed(2)}%`,          better: 'high' },
          { label: 'P/B',        get: s => s.pb,     fmt: v => `${v.toFixed(2)}x`,          better: 'low',  hint: 'lower = cheaper' },
          { label: 'Div yield',  get: s => s.divY,   fmt: v => `${v.toFixed(2)}%`,          better: 'high' },
          { label: 'D/E',        get: s => s.de,     fmt: v => `${v.toFixed(2)}x`,          better: 'low',  hint: 'lower = less debt' },
          { label: 'Volume',     get: s => s.volume, fmt: v => v.toLocaleString(),          better: null },
        ]
        const RACE_GROUPS = [
          { title: 'Size',          labels: ['Market cap', 'Volume'] },
          { title: 'Valuation',     labels: ['P/E', 'P/B', 'Div yield'] },
          { title: 'Profitability', labels: ['EPS', 'ROE'] },
          { title: 'Balance sheet', labels: ['D/E'] },
        ]

        return (
          <div className="space-y-4">
            {/* Legend */}
            <div className="card flex items-center justify-between flex-wrap gap-3 py-3">
              <SectionHeading>Comparison Results</SectionHeading>
              <div className="flex flex-wrap gap-2">
                {compareStocks.map(s => (
                  <span key={s.symbol} className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full"
                    style={{ background:`${s.color}14`, border:`1px solid ${s.color}40` }}>
                    <SymbolLogo symbol={s.symbol} size={20} />
                    <span className="text-[11px] font-bold" style={{ color:'var(--text-primary)' }}>{s.symbol}</span>
                    {s.symbol === symbol && <span className="text-[8px] font-bold px-1 py-0.5 rounded" style={{ background:'linear-gradient(135deg,#FEA500,#986300)',color:'white' }}>You</span>}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {/* Peer standing: each metric scored 0-100 inside the group (100 = group leader) on a scaled track */}
              <div className="card min-w-0">
                <h3 className="text-[15px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>Peer standing</h3>
                <p className="text-[11px] mt-0.5" style={{ color:'var(--text-secondary)' }}>
                  Every metric scored 0 to 100 within the group: 100 is the group leader, 0 trails the group.
                </p>

                {/* Score scale (phone) */}
                <div className="sm:hidden flex items-center justify-between gap-2 mt-4 text-[10px] font-bold uppercase tracking-wider">
                  <span style={{ color:'var(--text-primary)', opacity: 0.85 }}>0 · Trails</span>
                  <span className="flex-1 h-px" style={{ background:'linear-gradient(90deg, var(--bg-border), #FEA500)' }} />
                  <span style={{ color:'#FEA500' }}>Leads · 100</span>
                </div>

                {/* Score scale (desktop) */}
                <div className="hidden sm:flex items-end mt-5">
                  <div className="w-[132px] shrink-0" />
                  <div className="relative flex-1 h-9 mx-6">
                    <span className="absolute top-0 left-0 text-[10px] font-bold uppercase tracking-wider" style={{ color:'var(--text-primary)', opacity: 0.85 }}>Trails the group</span>
                    <span className="absolute top-0 right-0 text-[10px] font-bold uppercase tracking-wider" style={{ color:'#FEA500' }}>Leads the group</span>
                    {[0, 25, 50, 75, 100].map(t => (
                      <span key={t} className="absolute bottom-0 -translate-x-1/2 text-[10.5px] font-semibold tabular-nums" style={{ left:`${t}%`, color:'var(--text-secondary)' }}>{t}</span>
                    ))}
                  </div>
                  <div className="w-[76px] shrink-0" />
                </div>

                {RACE_GROUPS.map(g => (
                  <div key={g.title} className="mt-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="flex items-center justify-center w-5 h-5 rounded-md shrink-0" style={{ background:'rgba(254,165,0,0.12)', color:'#FEA500' }}>
                        <GroupIcon name={g.title} />
                      </span>
                      <p className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color:'var(--text-primary)' }}>{g.title}</p>
                      <span className="flex-1 h-px" style={{ background:'var(--bg-border)' }} />
                    </div>

                    {g.labels.map(label => {
                      const m = BOARD.find(b => b.label === label)!
                      const dir = m.better ?? 'high'
                      const ok = (v: number) => Number.isFinite(v) && (dir === 'low' ? v > 0 : v !== 0)
                      const pts = compareStocks.map(s => ({ s, v: m.get(s) })).filter(p => ok(p.v))
                      const vs = pts.map(p => p.v)
                      const lo = Math.min(...vs), hi = Math.max(...vs)
                      // 0-100 score inside the group's range; flipped when lower is better
                      const score = (v: number) => {
                        if (pts.length < 2 || hi === lo) return 50
                        const t = (v - lo) / (hi - lo)
                        return (dir === 'low' ? 1 - t : t) * 100
                      }
                      const avgVal = vs.length > 1 ? vs.reduce((a, b) => a + b, 0) / vs.length : null
                      const avg = avgVal != null ? score(avgVal) : null
                      const ranked = [...pts].sort((a, b) => dir === 'low' ? a.v - b.v : b.v - a.v)
                      const myRank = ranked.findIndex(p => p.s.symbol === symbol) + 1
                      const me = pts.find(p => p.s.symbol === symbol)
                      const myScore = me ? score(me.v) : 0

                      // Lanes: if two logos sit too close, drop the later one below
                      const placed: { s: CmpStock; v: number; x: number; lane: number; rank: number }[] = []
                      const order = [...pts].sort((a, b) => (a.s.symbol === symbol ? -1 : b.s.symbol === symbol ? 1 : score(a.v) - score(b.v)))
                      for (const p of order) {
                        const x = score(p.v)
                        let lane = 0
                        while (placed.some(q => q.lane === lane && Math.abs(q.x - x) < (isMobile ? 12 : 7))) lane++
                        placed.push({ ...p, x, lane, rank: ranked.findIndex(r => r.s.symbol === p.s.symbol) + 1 })
                      }
                      const lanes = Math.max(0, ...placed.map(p => p.lane))
                      const TOP  = isMobile ? 34 : 30       // track line inside the row (room for the leader's crown)
                      const LANE = isMobile ? 30 : 36

                      const n = pts.length
                      const chip = myRank === 1 && n > 1 ? { bg: 'rgba(34,197,94,0.14)', fg: '#4ade80' }
                        : myRank === n && n > 1 ? { bg: 'rgba(239,68,68,0.14)', fg: '#f87171' }
                        : { bg: 'rgba(254,165,0,0.14)', fg: '#FEA500' }
                      const rankChip = myRank > 0 ? (
                        <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums whitespace-nowrap" style={{ background: chip.bg, color: chip.fg }}>
                          #{myRank}<span className="font-semibold ml-1">of {n}</span>
                        </span>
                      ) : <span className="text-[11px]" style={{ color:'var(--text-muted)' }}>-</span>

                      return (
                        <Reveal key={label} active={raceGo} className="py-2 sm:flex sm:items-start">{go => (<>
                          {/* Phone: name, value and rank above the track */}
                          <div className="flex items-center justify-between gap-2 sm:hidden mb-1">
                            <p className="text-[12.5px] font-semibold" style={{ color:'var(--text-primary)' }}>
                              {label}
                              <span className="ml-2 text-[11.5px] tabular-nums" style={{ color: me ? '#FEA500' : 'var(--text-muted)' }}>{me ? m.fmt(me.v) : 'No data'}</span>
                            </p>
                            {rankChip}
                          </div>

                          {/* Desktop: metric pill */}
                          <div className="hidden sm:block w-[132px] shrink-0" style={{ paddingTop: TOP - 20 }}>
                            <div className="rounded-lg px-2.5 py-1.5" style={{ background:'color-mix(in srgb, var(--bg-hover) 70%, transparent)', border:'1px solid var(--bg-border)' }}>
                              <p className="text-[11.5px] font-semibold leading-tight" style={{ color:'var(--text-primary)' }}>{label}</p>
                              <p className="text-[11.5px] font-bold tabular-nums leading-tight mt-0.5" style={{ color: me ? '#FEA500' : 'var(--text-muted)' }}>
                                {me ? m.fmt(me.v) : 'No data'}
                                {m.better === 'low' && <span className="ml-1 text-[9px] font-medium" style={{ color:'var(--text-secondary)' }}>low = better</span>}
                              </p>
                            </div>
                          </div>

                          {/* Track */}
                          <div className="relative flex-1 min-w-0 mx-5 sm:mx-6" style={{ height: TOP + 26 + lanes * LANE }}>
                            {/* Gentle wave track; your score fills it in gold */}
                            <div className="absolute left-0 right-0" style={{ top: TOP - 6, height: 12, background:'color-mix(in srgb, var(--text-primary) 18%, transparent)', ...WAVE_MASK }} />
                            {/* Gold copy of the wave, clipped to end exactly at your logo */}
                            {me && (
                              <div className="absolute left-0 right-0" style={{ top: TOP - 6, height: 12, ...WAVE_MASK,
                                background:'linear-gradient(90deg, rgba(255,194,77,0.55), #FEA500)',
                                clipPath: `inset(0 ${100 - (go ? myScore : 0)}% 0 0)`,
                                transition: go ? 'clip-path 2.6s cubic-bezier(.25,.75,.25,1)' : 'none' }} />
                            )}

                            {/* Group average: a diamond on the track */}
                            {avg != null && avgVal != null && (
                              <div className="absolute group/avg cursor-default flex items-center justify-center"
                                style={{ left:`${avg}%`, top: TOP, width: 18, height: 18, transform:'translate(-50%, -50%)', zIndex: 1,
                                  opacity: go ? 1 : 0, transition: go ? 'opacity .6s ease 1.8s' : 'none' }}>
                                <span className="block w-[9px] h-[9px] rotate-45" style={{ background:'var(--bg-card)', border:'1.5px solid var(--text-secondary)' }} />
                                <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-1 text-[10.5px] shadow-lg opacity-0 group-hover/avg:opacity-100 transition-opacity"
                                  style={{ bottom:'calc(100% + 6px)', background:'var(--bg-card)', border:'1px solid var(--bg-border)', color:'var(--text-secondary)' }}>
                                  Group average · <span className="font-bold tabular-nums" style={{ color:'var(--text-primary)' }}>{m.fmt(avgVal)}</span>
                                </span>
                              </div>
                            )}

                            {placed.map(p => {
                              const mine = p.s.symbol === symbol
                              const lead = n > 1 && p.rank === 1
                              const size = isMobile ? (lead ? (mine ? 36 : 32) : mine ? 30 : 26) : (lead ? (mine ? 46 : 42) : mine ? 38 : 32)
                              const ring = mine ? '#FEA500' : p.s.color
                              return (
                                <div key={p.s.symbol} className="absolute group [z-index:var(--z)] hover:[z-index:60]"
                                  style={{ left: go ? `${p.x}%` : '0%', top: TOP + p.lane * LANE, transform:'translate(-50%, -50%)', ['--z' as string]: lead ? 4 : mine ? 3 : 2,
                                    opacity: go ? 1 : 0,
                                    transition: go ? 'left 2.6s cubic-bezier(.25,.75,.25,1), opacity .5s ease' : 'none' }}>
                                  {lead && (
                                    <span className="absolute left-1/2 -translate-x-1/2" style={{ bottom: size / 2 + 1,
                                      opacity: go ? 1 : 0, transition: go ? 'opacity .5s ease 2.4s' : 'none' }}>
                                      <Crown w={isMobile ? 16 : 20} />
                                    </span>
                                  )}
                                  <span className="relative flex items-center justify-center rounded-full"
                                    style={{ width: size, height: size, background:'#fff',
                                      boxShadow: mine ? '0 0 0 2.5px #FEA500, 0 4px 12px rgba(0,0,0,0.35)' : `0 0 0 1.5px ${ring}, 0 3px 8px rgba(0,0,0,0.3)` }}>
                                    <span className="flex items-center justify-center rounded-full overflow-hidden" style={{ width: size, height: size }}>
                                      <SymbolLogo symbol={p.s.symbol} size={size}
                                        style={{ border:'none', boxShadow:'none', background:'#fff', padding: Math.round(size * 0.12), imageRendering:'auto' }} />
                                    </span>
                                    {/* rank number */}
                                    {n > 1 && (
                                      <span className="absolute flex items-center justify-center rounded-full text-[9px] font-extrabold tabular-nums"
                                        style={{ width: 16, height: 16, right: -5, bottom: -4,
                                          background: lead ? '#FEA500' : 'var(--bg-card)', color: lead ? '#1a1a1a' : 'var(--text-primary)',
                                          border: `1.5px solid ${lead ? '#FEA500' : 'var(--bg-border)'}` }}>{p.rank}</span>
                                    )}
                                  </span>
                                  {/* Hover card */}
                                  <span className="pointer-events-none absolute w-[184px] sm:w-[200px] rounded-xl p-2.5 sm:p-3 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200"
                                    style={{ top: size / 2 + 10, zIndex: 20,
                                      ...(p.x > (isMobile ? 55 : 80) ? { right: -size / 2 } : p.x < (isMobile ? 45 : 20) ? { left: -size / 2 } : { left: '50%', marginLeft: -100 }),
                                      background:'linear-gradient(160deg, rgba(38,34,24,0.94), rgba(17,20,29,0.92))',
                                      backdropFilter:'blur(14px) saturate(160%)', WebkitBackdropFilter:'blur(14px) saturate(160%)',
                                      border:`1px solid ${mine ? 'rgba(254,165,0,0.6)' : 'rgba(255,255,255,0.16)'}`,
                                      boxShadow:'0 12px 32px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)' }}>
                                    <span className="flex items-center gap-2">
                                      <span className="flex items-center justify-center rounded-full overflow-hidden shrink-0" style={{ width: 28, height: 28, background:'#fff', boxShadow:`0 0 0 1.5px ${ring}` }}>
                                        <SymbolLogo symbol={p.s.symbol} size={28} style={{ border:'none', background:'#fff', padding: 3 }} />
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="flex items-center gap-1.5 text-[12.5px] font-extrabold" style={{ color:'#fff' }}>
                                          {p.s.symbol}
                                          {mine && <span className="text-[8.5px] font-bold px-1 rounded" style={{ background:'#FEA500', color:'#1a1a1a' }}>You</span>}
                                        </span>
                                        <span className="block text-[10.5px] truncate" style={{ color:'rgba(255,255,255,0.75)' }}>{p.s.name}</span>
                                      </span>
                                    </span>
                                    <span className="flex items-baseline justify-between mt-2.5">
                                      <span className="text-[10.5px] font-medium" style={{ color:'rgba(255,255,255,0.75)' }}>{label}</span>
                                      <span className="text-[13px] font-extrabold tabular-nums" style={{ color: mine ? '#FFC24D' : '#fff' }}>{m.fmt(p.v)}</span>
                                    </span>
                                    <span className="flex items-center gap-2 mt-2">
                                      <span className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background:'rgba(255,255,255,0.12)' }}>
                                        <span className="block h-full rounded-full" style={{ width:`${Math.max(3, p.x)}%`, background: mine ? '#FEA500' : p.s.color }} />
                                      </span>
                                      <span className="text-[10.5px] font-bold tabular-nums" style={{ color:'#fff' }}>{Math.round(p.x)}<span className="font-medium" style={{ color:'rgba(255,255,255,0.65)' }}>/100</span></span>
                                    </span>
                                    <span className="flex items-center justify-between mt-2 text-[10.5px]" style={{ color:'rgba(255,255,255,0.75)' }}>
                                      <span>Rank <b style={{ color:'#fff' }}>#{p.rank}</b> of {n}</span>
                                      {lead && <span className="inline-flex items-center gap-1 font-bold" style={{ color:'#FFC24D' }}><Crown w={11} />Leader</span>}
                                    </span>
                                  </span>
                                </div>
                              )
                            })}
                          </div>

                          {/* Desktop: rank chip */}
                          <div className="hidden sm:flex w-[76px] shrink-0 justify-end" style={{ paddingTop: TOP - 11 }}>{rankChip}</div>
                        </>)}</Reveal>
                      )
                    })}
                  </div>
                ))}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 pt-3 text-[11px] font-medium" style={{ borderTop:'1px solid var(--bg-border)', color:'var(--text-primary)' }}>
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ boxShadow:'0 0 0 2px #FEA500' }} />{symbol}</span>
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ boxShadow:'0 0 0 1px var(--text-muted)' }} />Peers</span>
                  <span className="inline-flex items-center gap-1.5"><Crown w={13} />Group leader</span>
                  <span className="inline-flex items-center gap-1.5"><span className="block w-[7px] h-[7px] rotate-45" style={{ border:'1.5px solid var(--text-secondary)' }} />Group average</span>
                  <span className="inline-flex items-center gap-1.5"><span className="block w-5 h-1.5 rounded-full" style={{ background:'linear-gradient(90deg, rgba(255,194,77,0.55), #FEA500)' }} />Your score</span>
                  <span className="ml-auto hidden sm:inline" style={{ color:'var(--text-secondary)' }}>Hover a logo for details</span>
                </div>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}

// Peer standing track: a soft wave tile repeated across the row, so the crests keep
// the same spacing on a phone and on a wide screen
const WAVE_TILE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='12'%3E%3Cpath d='M0 6 Q11 1.5 22 6 T44 6' fill='none' stroke='black' stroke-width='3.5' stroke-linecap='round'/%3E%3C/svg%3E")`
const WAVE_MASK: React.CSSProperties = {
  maskImage: WAVE_TILE, WebkitMaskImage: WAVE_TILE,
  maskRepeat: 'repeat-x', WebkitMaskRepeat: 'repeat-x',
  maskSize: '44px 12px', WebkitMaskSize: '44px 12px',
  maskPosition: 'left center', WebkitMaskPosition: 'left center',
}

// Small crown for the group leader on each metric
function Crown({ w }: { w: number }) {
  return (
    <svg width={w} height={w * 0.8} viewBox="0 0 20 16" aria-hidden>
      <path d="M2 12.5 3.6 3.5 7.6 7.4 10 1.5l2.4 5.9 4-3.9 1.6 9z" fill="#FEA500" stroke="#B87700" strokeWidth="0.9" strokeLinejoin="round" />
      <rect x="2" y="13.4" width="16" height="2" rx="1" fill="#FEA500" />
    </svg>
  )
}

// Icons for the metric groups
function GroupIcon({ name }: { name: string }) {
  const d: Record<string, string> = {
    'Size':          'M3 12V8M7 12V3M11 12V6',
    'Valuation':     'M2 7.2V2h5.2L12 6.8 6.8 12zM4.6 4.6h.01',
    'Profitability': 'M2 11l3.4-3.4 2.4 2.4L12 5.6M9.2 5.6H12v2.8',
    'Balance sheet': 'M7 2v10M3.5 12h7M2.5 4.5h9M2.5 4.5 1 8h3zM11.5 4.5 10 8h3z',
  }
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d[name] ?? d['Size']} />
    </svg>
  )
}

// Renders children with go=false until the block scrolls into view (and the comparison is ready),
// then go=true so its animation plays where the user can see it. Resets on each new comparison.
function Reveal({ active, className, children }: { active: boolean; className?: string; children: (go: boolean) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    setSeen(false)
    const el = ref.current
    if (!active || !el) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setSeen(true); io.disconnect() }
    }, { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [active])
  return <div ref={ref} className={className}>{children(active && seen)}</div>
}

// Multi-company trend lines for one metric (years oldest → newest)
function TrendLines({ years, series, format, go: goProp = true }: {
  go?: boolean
  years: string[]
  series: { symbol: string; color: string; rows: { year: string; value: number }[] }[]
  format: (v: number) => string
}) {
  const [hi, setHi] = useState<number | null>(null)
  // Last hovered column: the guide and tooltip stay there while fading out, and glide between columns
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => { if (hi != null) setAt(hi) }, [hi])
  const tipRef = useRef<HTMLDivElement>(null)
  const [tipW, setTipW] = useState(150)
  useEffect(() => { if (tipRef.current) setTipW(tipRef.current.offsetWidth) }, [at])
  const [W, setW] = useState(0)
  const boxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // Start drawing only once the SVG has been painted at 0, so the lines always animate in
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!W || !goProp) { if (!goProp) setReady(false); return }
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setReady(true)) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [W > 0, goProp])  // eslint-disable-line react-hooks/exhaustive-deps
  const go = goProp && ready

  // Real pixel geometry, so text and strokes never scale with the card
  const H = 190, PL = 44, PR = 12, PT = 12, PB = 26
  const vals = series.flatMap(s => s.rows.filter(r => years.includes(r.year)).map(r => r.value))
  let lo = Math.min(0, ...vals), top = Math.max(0, ...vals)
  if (lo === top) top = lo + 1
  const pad = (top - lo) * 0.06
  if (top > 0) top += pad
  if (lo < 0) lo -= pad
  const iw = Math.max(W - PL - PR, 1)
  const x = (i: number) => PL + (years.length === 1 ? iw / 2 : (i / (years.length - 1)) * iw)
  const y = (v: number) => PT + (1 - (v - lo) / (top - lo)) * (H - PT - PB)
  const ticks = [0, 1, 2, 3].map(k => lo + ((top - lo) * k) / 3)

  // Smooth path (monotone-ish cubic through points)
  const path = (pts: { px: number; py: number }[]) => {
    if (pts.length < 2) return ''
    let d = `M${pts[0].px},${pts[0].py}`
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], dx = (b.px - a.px) / 2.4
      d += ` C${a.px + dx},${a.py} ${b.px - dx},${b.py} ${b.px},${b.py}`
    }
    return d
  }

  const lines = series.map(s => {
    const pts = years.map((yr, i) => {
      const r = s.rows.find(r => r.year === yr)
      return r ? { i, v: r.value, px: x(i), py: y(r.value) } : null
    }).filter(Boolean) as { i: number; v: number; px: number; py: number }[]
    return { ...s, pts }
  }).filter(s => s.pts.length)

  return (
    <div ref={boxRef} className="relative select-none" style={{ height: H }}>
      {W > 0 && (
        <svg width={W} height={H} className="block overflow-visible"
          onMouseMove={e => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
            const rel = (e.clientX - r.left - PL) / iw
            setHi(Math.max(0, Math.min(years.length - 1, Math.round(rel * (years.length - 1)))))
          }}
          onMouseLeave={() => setHi(null)}>
          <defs>
            {lines.map(s => (
              <linearGradient key={s.symbol} id={`tl-${s.symbol}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.14} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>

          {/* grid + y labels */}
          {ticks.map((t, k) => (
            <g key={k}>
              <line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} stroke="var(--bg-border)" strokeOpacity={1} />
              <text x={PL - 8} y={y(t) + 3.5} textAnchor="end"
                style={{ fontSize: 10.5, fontWeight: 600, fill: 'var(--text-secondary)', fontFamily: 'inherit' }} className="tabular-nums">{Math.abs(t) < 1e-9 ? '0' : format(t)}</text>
            </g>
          ))}
          {lo < 0 && top > 0 && <line x1={PL} x2={W - PR} y1={y(0)} y2={y(0)} stroke="var(--text-secondary)" strokeOpacity={0.35} />}

          {/* hover guide: one line that glides between columns */}
          {at != null && (
            <line x1={0} x2={0} y1={PT} y2={H - PB} stroke="var(--text-secondary)" strokeOpacity={0.45} strokeDasharray="3 3"
              style={{ transform: `translateX(${x(at)}px)`, opacity: hi != null ? 1 : 0, transition: 'transform .28s cubic-bezier(.3,.7,.3,1), opacity .2s ease' }} />
          )}

          {/* soft area for the highlighted (first) series only */}
          {lines[0] && lines[0].pts.length > 1 && (
            <path d={`${path(lines[0].pts)} L${lines[0].pts[lines[0].pts.length - 1].px},${y(Math.max(lo, Math.min(0, top)))} L${lines[0].pts[0].px},${y(Math.max(lo, Math.min(0, top)))} Z`}
              fill={`url(#tl-${lines[0].symbol})`}
              style={{ opacity: go ? 1 : 0, transition: go ? 'opacity 1.2s ease 1.6s' : 'none' }} />
          )}

          {lines.map((s, si) => (
            <g key={s.symbol}>
              <path d={path(s.pts)} fill="none" stroke={s.color} strokeWidth={si === 0 ? 2 : 1.6}
                strokeLinecap="round" strokeLinejoin="round"
                pathLength={1} strokeDasharray="1 1" strokeDashoffset={go ? 0 : 1}
                style={{ transition: go ? `stroke-dashoffset 2.6s cubic-bezier(.25,.75,.25,1) ${si * 160}ms` : 'none' }} />
              {/* end-point dot */}
              {(() => { const p = s.pts[s.pts.length - 1]; return (
                <circle cx={p.px} cy={p.py} r={2.8} fill={s.color} stroke="var(--bg-card)" strokeWidth={1.5}
                  style={{ opacity: go ? 1 : 0, transition: go ? `opacity .4s ease ${2.4 + si * 0.16}s` : 'none' }} />
              )})()}
              {/* hover dot that glides along the line */}
              {at != null && (() => {
                const p = s.pts.find(q => q.i === at)
                const prev = [...s.pts].reverse().find(q => q.i <= at) ?? s.pts[0]
                const t = p ?? prev
                return (
                  <circle cx={0} cy={0} r={4.5} fill={s.color} stroke="var(--bg-card)" strokeWidth={2}
                    style={{ transform: `translate(${t.px}px, ${t.py}px)`, opacity: hi != null && p ? 1 : 0,
                      transition: 'transform .28s cubic-bezier(.3,.7,.3,1), opacity .2s ease' }} />
                )
              })()}
            </g>
          ))}

          {/* x labels */}
          {years.map((yr, i) => {
            const step = Math.max(1, Math.ceil((years.length * 40) / iw))   // ~40px per label
            const last = i === years.length - 1
            if (hi !== i && !last && i % step !== 0) return null
            if (!last && hi !== i && years.length - 1 - i < step && i !== 0) return null
            return (
              <text key={yr} x={x(i)} y={H - 7} textAnchor={i === 0 ? 'start' : last ? 'end' : 'middle'}
                style={{ fontSize: 11, fontWeight: hi === i ? 800 : 600, fill: hi === i ? '#FEA500' : 'var(--text-primary)', fontFamily: 'inherit' }}>{yr}</text>
            )
          })}
        </svg>
      )}

      {at != null && W > 0 && (() => {
        // Sit to the right of the guide, or flip to the left near the edge; slide either way
        const gx = x(at)
        const left = gx + 12 + tipW > W ? gx - 12 - tipW : gx + 12
        return (
          <div ref={tipRef} className="absolute pointer-events-none rounded-xl px-3 py-2.5 text-[11px] z-10 min-w-[150px]"
            style={{
              top: PT, left: 0, transform: `translateX(${Math.max(0, left)}px) translateY(${hi != null ? 0 : 4}px)`,
              opacity: hi != null ? 1 : 0,
              transition: 'transform .28s cubic-bezier(.3,.7,.3,1), opacity .2s ease',
              background: 'linear-gradient(135deg, color-mix(in srgb, var(--bg-card) 55%, transparent), color-mix(in srgb, var(--bg-card) 35%, transparent))',
              backdropFilter: 'blur(14px) saturate(160%)', WebkitBackdropFilter: 'blur(14px) saturate(160%)',
              border: '1px solid color-mix(in srgb, var(--text-primary) 14%, transparent)',
              boxShadow: '0 8px 28px rgba(0,0,0,0.18), inset 0 1px 0 color-mix(in srgb, #fff 35%, transparent)',
            }}>
            <p className="font-semibold mb-1" style={{ color: '#FEA500' }}>{years[at]}</p>
            {series.map(s => {
              const r = s.rows.find(r => r.year === years[at])
              return (
                <p key={s.symbol} className="flex items-center justify-between gap-3 tabular-nums leading-5">
                  <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <span className="w-2 h-2 rounded-full" style={{ background: s.color }} />{s.symbol}
                  </span>
                  <span className="font-bold" style={{ color: r ? (r.value < 0 ? '#ef4444' : 'var(--text-primary)') : 'var(--text-muted)' }}>{r ? format(r.value) : '-'}</span>
                </p>
              )
            })}
          </div>
        )
      })()}
    </div>
  )
}

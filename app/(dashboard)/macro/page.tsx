'use client'

import { useState, useEffect, useRef } from 'react'
import SymbolLogo from '@/components/ui/SymbolLogo'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts'
import { AlertCircle, RefreshCw, Info } from 'lucide-react'
import { serif, FIG, PANEL, EASE, FOCUS, ACCENT, ACCENT_HOVER } from '@/lib/ui/editorial'

// Live fallbacks while fetching
const LIVE_FALLBACK = {
  usdPkr:      { value: 278.40,   change: 0, label: 'USD / PKR',       note: 'Live — open.er-api.com' },
  oilBrent:    { value: 82.40,    change: 0, label: 'Brent Crude',     note: 'Live — Yahoo Finance (BZ=F)' },
  gold:        { value: 0,        change: 0, label: 'Gold',            note: 'Live — COMEX gold (USD / oz)' },
  wti:         { value: 78.20,    change: 0, label: 'WTI Crude',       note: 'Live — Yahoo Finance (CL=F)' },
  sbpRate:     { value: 12.00,    change: 0, label: 'SBP Policy Rate', note: 'MPC Oct 26, 2026 — Hike 50bps' },
  inflation:   { value: 4.50,     change: 0, label: 'CPI Inflation',   note: 'IMF WEO 2025 annual avg' },
  forex:       { value: 21.57,    change: 0, label: 'Forex Reserves',  note: 'SBP holdings — Nov 26' },
  currentAcct: { value: -0.20,    change: 0, label: 'Current Account', note: 'FY2026 full-year (est.) — USD billion' },
  gdpGrowth:   { value: 3.70,     change: 0, label: 'GDP Growth',      note: 'Real GDP growth — latest estimate' },
  remittances: { value: 3.20,     change: 0, label: 'Remittances',     note: 'SBP — monthly (Jul 2026, USD billion)' },
  kse100:      { value: 115000,   change: 0, label: 'KSE-100',         note: 'Live — Capital Stake' },
}

// IMF EFF (SDR 5.32bn ≈ $7.0B, 37 months, approved Sep 25 2024) — USD amounts approximate
const IMF_TRANCHES = [
  { tranche: 'Approval',   amt: 1.0, date: 'Sep 2024', status: 'received', note: 'Board approved EFF' },
  { tranche: '1st Review', amt: 1.0, date: 'May 2025', status: 'received', note: 'Board completed review' },
  { tranche: '2nd Review', amt: 1.0, date: 'Dec 2025', status: 'received', note: 'Board completed review' },
  { tranche: '3rd Review', amt: 1.1, date: 'May 2026', status: 'received', note: 'Board completed May 8' },
  { tranche: '4th Review', amt: 1.0, date: 'Dec 2026', status: 'upcoming', note: 'Staff-level deal Oct 2026 — Board pending' },
  { tranche: '5th Review', amt: 1.0, date: 'mid-2027', status: 'future',   note: 'Scheduled — estimated' },
  { tranche: '6th Review', amt: 0.9, date: 'late 2027', status: 'future',  note: 'Final review — program end' },
]
const IMF_TOTAL     = 7.0
const IMF_RECEIVED  = IMF_TRANCHES.filter(t => t.status === 'received')
const IMF_DISBURSED = +IMF_RECEIVED.reduce((s, t) => s + t.amt, 0).toFixed(1)
const IMF_PENDING   = IMF_TRANCHES.filter(t => t.status === 'upcoming').reduce((s, t) => s + t.amt, 0)
const IMF_PCT       = Math.round((IMF_DISBURSED / IMF_TOTAL) * 100)


const MPC_MEETINGS = [
  { date: 'Jul 29, 2025', decision: 'Cut 100bps', rate: '14.00%', status: 'past' },
  { date: 'Sep 12, 2025', decision: 'Cut 100bps', rate: '13.00%', status: 'past' },
  { date: 'Nov 03, 2025', decision: 'Hold',        rate: '13.00%', status: 'past' },
  { date: 'Jan 27, 2026', decision: 'Hold',        rate: '13.00%', status: 'past' },
  { date: 'Mar 17, 2026', decision: 'Cut 50bps',   rate: '12.50%', status: 'past' },
  { date: 'Apr 27, 2026', decision: 'Cut 100bps',  rate: '11.50%', status: 'past' },
  { date: 'Jun 23, 2026', decision: 'Hold',        rate: '11.50%', status: 'past' },
  { date: 'Jul 27, 2026', decision: 'Hold',        rate: '11.50%', status: 'past' },
  { date: 'Sep 14, 2026', decision: 'Hold',        rate: '11.50%', status: 'past' },
  { date: 'Oct 26, 2026', decision: 'Hike 50bps',  rate: '12.00%', status: 'past' },
]

// SBP official FY27 advance calendar of MPC meetings & communications
const MPC_CALENDAR_FY27 = [
  { meeting: '2026-07-27', statement: '27-Jul-26', briefing: '28-Jul-26', presser: '27-Jul-26', minutes: '21-Aug-26', mpr: '10-Aug-26' },
  { meeting: '2026-09-14', statement: '14-Sep-26', briefing: '15-Sep-26', presser: '–',         minutes: '09-Oct-26', mpr: '–' },
  { meeting: '2026-10-26', statement: '26-Oct-26', briefing: '27-Oct-26', presser: '26-Oct-26', minutes: '20-Nov-26', mpr: '–' },
  { meeting: '2026-12-14', statement: '14-Dec-26', briefing: '15-Dec-26', presser: '–',         minutes: '08-Jan-27', mpr: '–' },
  { meeting: '2027-01-25', statement: '25-Jan-27', briefing: '26-Jan-27', presser: '25-Jan-27', minutes: '19-Feb-27', mpr: '08-Feb-27' },
  { meeting: '2027-03-08', statement: '08-Mar-27', briefing: '09-Mar-27', presser: '–',         minutes: '02-Apr-27', mpr: '–' },
  { meeting: '2027-04-26', statement: '26-Apr-27', briefing: '27-Apr-27', presser: '26-Apr-27', minutes: '21-May-27', mpr: '–' },
  { meeting: '2027-06-17', statement: '17-Jun-27', briefing: '18-Jun-27', presser: '–',         minutes: '12-Jul-27', mpr: '–' },
]

const fmtMpcDate = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })

const NEXT_MPC = MPC_CALENDAR_FY27.find(m => new Date(m.meeting + 'T23:59:59') >= new Date()) ?? null

// SBP weekly liquid FX reserves (USD bn) — month's latest reported week
const RESERVES_DATA = [
  { month: 'Jan 26', sbp: 16.16, total: 21.34 },  // week ended Jan 30
  { month: 'Feb 26', sbp: 16.30, total: 21.43 },  // week ended Feb 27
  { month: 'Mar 26', sbp: 16.38, total: 21.79 },  // week ended Mar 27
  { month: 'Apr 26', sbp: 15.85, total: 21.29 },  // week ended Apr 30
  { month: 'May 26', sbp: 17.19, total: 22.64 },  // week ended May 29
  { month: 'Jun 26', sbp: 16.50, total: 22.00 },  // week ended Jun 24
  { month: 'Jul 26', sbp: 17.04, total: 22.47 },  // week ended Jul 31
  { month: 'Aug 26', sbp: 17.12, total: 22.53 },  // week ended Aug 28
  { month: 'Sep 26', sbp: 21.44, total: 26.77 },  // week ended Sep 25
  { month: 'Oct 26', sbp: 21.56, total: 26.86 },  // week ended Oct 30
  { month: 'Nov 26', sbp: 21.57, total: 26.84 },  // week ended Nov 06
]

// CPEC-linked PSX names. Exposure is general guidance from public project
// information; name, live price, today's move and KMI status come from quotes.
const CPEC_STOCKS: { symbol: string; sector: string; exposure: 'High' | 'Medium' | 'Low'; note: string }[] = [
  { symbol: 'HUBC', sector: 'Power',  exposure: 'High',   note: 'China Power Hub & Thar coal plants' },
  { symbol: 'LUCK', sector: 'Cement', exposure: 'High',   note: 'Lucky Electric (Chinese JV), cement demand' },
  { symbol: 'CHCC', sector: 'Cement', exposure: 'High',   note: 'Northern plant near CPEC road projects' },
  { symbol: 'KOHC', sector: 'Cement', exposure: 'High',   note: 'Northern cement for CPEC infrastructure' },
  { symbol: 'PIOC', sector: 'Cement', exposure: 'Medium', note: 'Infrastructure construction demand' },
  { symbol: 'FCCL', sector: 'Cement', exposure: 'Medium', note: 'Infrastructure construction demand' },
  { symbol: 'DGKC', sector: 'Cement', exposure: 'Medium', note: 'Infrastructure construction demand' },
  { symbol: 'PKGS', sector: 'Paper',  exposure: 'Low',    note: 'Industrial and packaging growth' },
]

// FX exposure of well-known PSX names. Live price, today's move and Shariah
// (KMI index) status are filled in from /api/market/quotes — no estimates.
const PKR_IMPACT: { symbol: string; type: 'Exporter' | 'Importer'; note: string }[] = [
  { symbol: 'SYS',  type: 'Exporter', note: 'IT services billed in USD' },
  { symbol: 'ILP',  type: 'Exporter', note: 'Textile exports (apparel)' },
  { symbol: 'NML',  type: 'Exporter', note: 'Textile exports' },
  { symbol: 'LUCK', type: 'Exporter', note: 'Cement exports + foreign ops' },
  { symbol: 'PSO',  type: 'Importer', note: 'Imported fuel costs' },
  { symbol: 'ATRL', type: 'Importer', note: 'Crude oil priced in USD' },
  { symbol: 'HCAR', type: 'Importer', note: 'Imported CKD kits' },
  { symbol: 'INDU', type: 'Importer', note: 'Imported CKD kits' },
]

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatVal(key: string, val: number) {
  if (key === 'usdPkr')      return val.toFixed(2)
  if (key === 'oilBrent')    return `$${val.toFixed(2)}`
  if (key === 'gold')        return val <= 0 ? '—' : `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  if (key === 'wti')         return `$${val.toFixed(2)}`
  if (key === 'forex')       return `$${val.toFixed(1)}B`
  if (key === 'currentAcct') return `${val < 0 ? '−' : ''}$${Math.abs(val).toFixed(2)}B`
  if (key === 'remittances') return `$${val.toFixed(1)}B`
  if (key === 'kse100')      return val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${val.toFixed(2)}%`
}


const LIVE_IDS = new Set(['usdPkr', 'oilBrent', 'gold', 'wti', 'sbpRate', 'inflation', 'forex', 'currentAcct', 'gdpGrowth', 'remittances', 'kse100'])

// ── KPI card (editorial: label, serif figure, change or note) ───────────────
function KpiSkeleton() {
  return (
    <div className="rounded-xl border border-[var(--bg-border)] px-4 py-4 space-y-3">
      <div className="h-3 w-20 rounded bg-[var(--bg-hover)]" />
      <div className="h-6 w-28 rounded bg-[var(--bg-hover)]" />
      <div className="h-3 w-32 rounded bg-[var(--bg-hover)]" />
    </div>
  )
}

function KpiCard({ id, d, loading }: { id: string; d: { value: number; change: number; label: string; note: string } | null; loading?: boolean }) {
  if (!d) return <KpiSkeleton />
  const moving = d.change !== 0
  const up     = d.change > 0
  const neg    = !moving && d.value < 0
  const isLive = LIVE_IDS.has(id)

  return (
    <div className={`rounded-xl border border-[var(--bg-border)] bg-[var(--bg-card)] px-4 py-4 min-w-0 cursor-default transition-opacity duration-150 ${EASE}`}
      style={{ opacity: loading ? 0.7 : 1 }}
      title={d.note}>
      <div className="flex items-center gap-2 min-w-0">
        <p className="text-[13px] truncate text-[var(--text-secondary)]">{d.label}</p>
        {isLive && <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-[#16a34a]" title="Live data" />}
      </div>
      <p className={`${FIG} mt-1 text-[24px] xl:text-[26px] leading-[1.15] truncate`}
        style={{ color: neg ? '#dc2626' : 'var(--text-primary)' }}>
        {formatVal(id, d.value)}
      </p>
      {moving ? (
        <p className="text-[12px] tabular-nums mt-1 whitespace-nowrap truncate" style={{ color: up ? '#16a34a' : '#dc2626' }}>
          {up ? '+' : ''}{d.change.toFixed(2)}% today
          {id === 'gold' && d.note.startsWith('≈') && (
            <span className="text-[var(--text-secondary)]"> · {d.note}</span>
          )}
        </p>
      ) : (
        <p className="text-[12px] mt-1 truncate text-[var(--text-secondary)]">{d.note}</p>
      )}
    </div>
  )
}

// ── Section wrapper ───────────────────────────────────────────────────────────
function Section({ title, subtitle, children }: {
  title: string; subtitle: string; children: React.ReactNode
}) {
  return (
    <section className={`${PANEL} overflow-hidden`}>
      <header className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6 border-b border-[var(--bg-border)]">
        <h2 className={`${serif.className} text-[22px] sm:text-[24px] leading-tight font-normal text-[var(--text-primary)]`}>{title}</h2>
        <p className="text-[13px] mt-1 text-[var(--text-secondary)]">{subtitle}</p>
      </header>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  )
}

// ── Stat: label, serif figure, comparison line ───────────────────────────────
function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'up' | 'down' | 'accent' }) {
  const color = tone === 'up' ? '#16a34a' : tone === 'down' ? '#dc2626' : undefined
  return (
    <div className="rounded-xl bg-[var(--bg-hover)] px-4 py-4 min-w-0">
      <p className="text-[13px] text-[var(--text-secondary)]">{label}</p>
      <p className={`${FIG} mt-1 text-[26px] leading-[1.1] truncate ${tone === 'accent' ? ACCENT : color ? '' : 'text-[var(--text-primary)]'}`}
        style={color ? { color } : undefined}>{value}</p>
      <p className="text-[12px] mt-1 text-[var(--text-secondary)] truncate">{sub}</p>
    </div>
  )
}

function SubHead({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 flex-wrap mb-3">
      <h3 className="text-[14px] font-medium text-[var(--text-primary)]">{children}</h3>
      {right}
    </div>
  )
}

/** Sideways scroller for charts: bars keep a readable width on phones instead of squeezing.
 *  Starts scrolled to the right so the latest period is in view. */
function ChartScroller({ minWidth, children }: { minWidth: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = ref.current; if (el) el.scrollLeft = el.scrollWidth }, [])
  return (
    <div ref={ref} className="overflow-x-auto overscroll-x-contain -mx-1 px-1 pb-2">
      <div style={{ minWidth }}>{children}</div>
    </div>
  )
}

function SourceNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[12px] mt-5 pt-4 border-t border-[var(--bg-border)] flex items-start gap-2 text-[var(--text-secondary)]">
      <Info size={16} strokeWidth={1.5} className="shrink-0" /> <span>{children}</span>
    </p>
  )
}

function KmiTag() {
  return <span className="text-[11px] px-1.5 rounded-md border border-[var(--bg-border)] text-[var(--text-secondary)]">KMI</span>
}

// Live stock card used by the Rupee and CPEC sections
function StockTile({ symbol, title, sub, q, side }: {
  symbol: string; title: string; sub?: string
  q?: { price: number; changePct: number; shariah: boolean; name: string }
  side?: React.ReactNode
}) {
  const chg = q ? q.changePct * 100 : null
  const up  = (chg ?? 0) >= 0
  return (
    <a href={`/stocks/${symbol}`}
      className={`group rounded-xl border border-[var(--bg-border)] bg-[var(--bg-card)] p-4 flex flex-col gap-3 min-w-0 hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <SymbolLogo symbol={symbol} size={40} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`text-sm font-medium text-[var(--text-primary)] ${ACCENT_HOVER} transition-colors duration-150`}>{symbol}</span>
              {q?.shariah && <KmiTag />}
            </div>
            <p className="text-[13px] truncate text-[var(--text-secondary)]">{title}</p>
          </div>
        </div>
        {side}
      </div>
      <div className="flex items-end justify-between gap-3">
        <p className={`${FIG} text-[22px] leading-none text-[var(--text-primary)]`}>{q ? q.price.toFixed(2) : '—'}</p>
        {chg != null && (
          <p className="text-[12px] tabular-nums" style={{ color: up ? '#16a34a' : '#dc2626' }}>
            {up ? '+' : ''}{chg.toFixed(2)}% today
          </p>
        )}
      </div>
      {sub && <p className="text-[12px] leading-snug pt-3 mt-auto border-t border-[var(--bg-border)] text-[var(--text-secondary)]">{sub}</p>}
    </a>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function MacroDashboard() {
  const [lastUpdated, setLastUpdated] = useState('')
  const [rupeeQuotes, setRupeeQuotes] = useState<Record<string, { price: number; changePct: number; shariah: boolean; name: string }>>({})

  // Live prices for the Rupee Impact stocks (shared, cached quotes endpoint)
  useEffect(() => {
    const want = new Set([...PKR_IMPACT, ...CPEC_STOCKS].map(x => x.symbol))
    fetch('/api/market/quotes')
      .then(r => r.json())
      .then(j => {
        const out: Record<string, { price: number; changePct: number; shariah: boolean; name: string }> = {}
        for (const q of (j.quotes ?? []) as { symbol: string; name: string; price: number; changePct: number; indexKeys?: string[] }[]) {
          if (want.has(q.symbol)) out[q.symbol] = {
            price: q.price, changePct: q.changePct, name: q.name,
            shariah: !!q.indexKeys?.some(k => k.startsWith('KMI')),
          }
        }
        setRupeeQuotes(out)
      })
      .catch(() => {})
  }, [])
  const [liveLoading, setLiveLoading] = useState(true)

  type KpiEntry = { value: number; change: number; label: string; note: string }
  const [liveData, setLiveData] = useState<Record<string, KpiEntry | null>>({
    usdPkr: null, oilBrent: null, gold: null, wti: null,
    sbpRate: null, inflation: null, forex: null,
    currentAcct: null, gdpGrowth: null, remittances: null, kse100: null,
  })

  function fetchLive() {
    setLiveLoading(true)

    // SBP Rate: derive from MPC calendar (last confirmed decision)
    const lastPastMPC = [...MPC_MEETINGS].filter(m => m.status === 'past' && m.rate !== '?').at(-1)
    const sbpRateVal  = lastPastMPC ? parseFloat(lastPastMPC.rate) : 12.00
    const sbpRateNote = lastPastMPC ? `MPC ${lastPastMPC.date} — ${lastPastMPC.decision}` : 'MPC calendar'

    // Forex Reserves: derive from RESERVES_DATA (latest weekly SBP data)
    const lastReserve  = RESERVES_DATA.at(-1)
    const forexVal     = lastReserve ? lastReserve.sbp : 21.57
    const forexNote    = lastReserve ? `SBP holdings — ${lastReserve.month}` : 'SBP weekly data'

    // Remittances: latest published monthly figure (PBS / SBP)
    const remittancesVal  = 3.89
    const remittancesNote = 'SBP — Oct 2026 workers\' remittances (USD bn)'

    // Latest official monthly prints (PBS / SBP) — override annual IMF WEO figures
    const LATEST = {
      inflation:   { value: 9.6,   change: 0, label: 'CPI Inflation',   note: 'PBS — Oct 2026 YoY (Sep: 10.3%)' },
      currentAcct: { value: -0.85, change: 0, label: 'Current Account', note: 'SBP — Jul–Oct FY27 deficit (Oct: +$39M surplus)' },
      gdpGrowth:   { value: 3.7,   change: 0, label: 'GDP Growth',      note: 'Real GDP growth — latest estimate' },
    }

    Promise.all([
      fetch('/api/market/macro').then(r => r.json()),
      fetch('/api/market/indices').then(r => r.json()).catch(() => ({ indices: [] })),
    ]).then(([j, idxData]) => {
      const kse = (idxData?.indices ?? []).find((i: any) => i.key === 'KSE100')
      const kse100Entry: KpiEntry = kse
        ? { value: kse.current, change: (kse.changePct ?? 0) * 100, label: 'KSE-100', note: 'Live — Capital Stake' }
        : LIVE_FALLBACK.kse100
        function pick(apiKey: string, fbKey: keyof typeof LIVE_FALLBACK, label: string, note: string): KpiEntry {
          const d = j[apiKey]
          if (d?.value != null) return { value: d.value, change: d.change ?? 0, label, note }
          return { ...LIVE_FALLBACK[fbKey], note: LIVE_FALLBACK[fbKey].note }
        }

        // Use live Capital Stake policy rate if available
        const pr = j.policyRate
        const sbpEntry: KpiEntry = pr?.value != null && pr.value === sbpRateVal
          ? { value: pr.value, change: pr.change ?? 0, label: 'SBP Policy Rate', note: `Capital Stake — ${pr.period}` }
          : { value: sbpRateVal, change: 0, label: 'SBP Policy Rate', note: sbpRateNote }

        // Use live Capital Stake NCPI if available
        const inflationEntry: KpiEntry = LATEST.inflation

        setLiveData({
          usdPkr:      pick('usdPkr',      'usdPkr',      'USD / PKR',       'Live — open.er-api.com'),
          oilBrent:    pick('brent',        'oilBrent',    'Brent Crude',     'Live — Yahoo Finance (BZ=F)'),
          gold:        { ...pick('gold', 'gold', 'Gold (per oz)', 'Live — COMEX gold futures'), note: '' },
          wti:         pick('wti',          'wti',         'WTI Crude',       'Live — Yahoo Finance (CL=F)'),
          sbpRate:     sbpEntry,
          inflation:   inflationEntry,
          forex:       { value: forexVal,        change: 0, label: 'Forex Reserves',  note: forexNote },
          currentAcct: LATEST.currentAcct,
          gdpGrowth:   LATEST.gdpGrowth,
          remittances: { value: remittancesVal,  change: 0, label: 'Remittances',     note: remittancesNote },
          kse100:      kse100Entry,
        })
        setLastUpdated(new Date().toLocaleString('en-PK', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' }))
    }).catch(() => {
        setLiveData({
          ...Object.fromEntries(Object.keys(LIVE_FALLBACK).map(k => [k, LIVE_FALLBACK[k as keyof typeof LIVE_FALLBACK]])),
          sbpRate:     { value: sbpRateVal,     change: 0, label: 'SBP Policy Rate', note: sbpRateNote },
          ...LATEST,
          forex:       { value: forexVal,       change: 0, label: 'Forex Reserves',  note: forexNote },
          remittances: { value: remittancesVal, change: 0, label: 'Remittances',     note: remittancesNote },
          kse100:      LIVE_FALLBACK.kse100,
        })
      }).finally(() => setLiveLoading(false))
  }

  useEffect(() => {
    fetchLive()
    setLastUpdated(new Date().toLocaleString('en-PK', { timeZone: 'Asia/Karachi', dateStyle: 'medium', timeStyle: 'short' }))
  }, [])

  // All KPIs are now live — null means loading (skeleton shown)
  const MACRO_DATA = liveData

  // Days to next MPC
  const today     = new Date()
  const daysToMPC = NEXT_MPC
    ? Math.max(0, Math.ceil((new Date(NEXT_MPC.meeting + 'T00:00:00').getTime() - today.getTime()) / 86400000))
    : 0

  const nextTranche = IMF_TRANCHES.find(t => t.status === 'upcoming')

  return (
    <div className="space-y-6 animate-data pb-8">

      {/* Header */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.01em] font-normal text-[var(--text-primary)]`}>
            Pakistan Macro
          </h1>
          <p className="text-sm mt-2 text-[var(--text-secondary)]">
            IMF programme, SBP policy, reserves, the rupee and commodities
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
            Updated {lastUpdated || '—'}
          </span>
          <button
            onClick={fetchLive}
            disabled={liveLoading}
            className={`h-8 px-3 rounded-lg border border-[var(--bg-border)] text-[13px] flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-60`}>
            <RefreshCw size={16} strokeWidth={1.5} className={liveLoading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <KpiCard id="kse100"      d={MACRO_DATA.kse100}      loading={liveLoading} />
        <KpiCard id="usdPkr"      d={MACRO_DATA.usdPkr}      loading={liveLoading} />
        <KpiCard id="sbpRate"     d={MACRO_DATA.sbpRate}     loading={liveLoading} />
        <KpiCard id="inflation"   d={MACRO_DATA.inflation}   loading={liveLoading} />
        <KpiCard id="gold"        d={MACRO_DATA.gold}        loading={liveLoading} />
        <KpiCard id="wti"         d={MACRO_DATA.wti}         loading={liveLoading} />
        <KpiCard id="forex"       d={MACRO_DATA.forex}       loading={liveLoading} />
        <KpiCard id="currentAcct" d={MACRO_DATA.currentAcct} loading={liveLoading} />
        <KpiCard id="gdpGrowth"   d={MACRO_DATA.gdpGrowth}   loading={liveLoading} />
        <KpiCard id="remittances" d={MACRO_DATA.remittances} loading={liveLoading} />
      </div>

      {/* IMF note */}
      <div className={`${PANEL} px-5 py-4 sm:px-6 flex items-start gap-3`}>
        <AlertCircle size={18} strokeWidth={1.5} className={`${ACCENT} shrink-0 mt-0.5`} />
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-[var(--text-primary)]">
            IMF 4th review: staff-level agreement reached, about $1.0B awaits Board approval
          </p>
          <p className="text-[13px] mt-1 text-[var(--text-secondary)]">
            Banking, cement and fertilizer stocks have historically rallied on tranche approvals.
            SBP reserves stand at $21.57B (Nov 6, 2026), supported by IMF and other inflows.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">

        {/* ── IMF Program Tracker ─────────────────────────────────────────── */}
        <Section title="IMF Programme" subtitle="Extended Fund Facility · $7.0B · Sep 2024 to 2027">
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <Stat label="Total programme" value="$7.0B" sub="EFF commitment" />
            <Stat label="Disbursed" value={`~$${IMF_DISBURSED}B`} sub={`${IMF_RECEIVED.length} of ${IMF_TRANCHES.length} tranches`} tone="up" />
            <Stat label="Remaining" value={`~$${(IMF_TOTAL - IMF_DISBURSED).toFixed(1)}B`} sub={`${IMF_TRANCHES.length - IMF_RECEIVED.length} tranches left`} />
            <Stat label="Programme end" value="Late 2027" sub="37-month EFF" />
          </div>

          {/* Progress */}
          <div className="mb-6">
            <SubHead right={<span className="text-[13px] tabular-nums text-[var(--text-secondary)]">~${IMF_DISBURSED}B of ${IMF_TOTAL.toFixed(1)}B · {IMF_PCT}%</span>}>
              Disbursement progress
            </SubHead>
            <div className="h-2 rounded-full bg-[var(--bg-hover)] overflow-hidden flex">
              <div className="h-full bg-[#16a34a]" style={{ width: `${IMF_PCT}%` }} />
              <div className="h-full bg-[#FEA500]" style={{ width: `${(IMF_PENDING / IMF_TOTAL) * 100}%` }} />
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-[12px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-[#16a34a]" />Received ({IMF_RECEIVED.length})</span>
              <span className="inline-flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-[#FEA500]" />In progress ({IMF_TRANCHES.filter(t => t.status === 'upcoming').length})</span>
              <span className="inline-flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-[var(--bg-border)]" />Scheduled ({IMF_TRANCHES.filter(t => t.status === 'future').length})</span>
            </div>
          </div>

          {/* Tranche timeline */}
          <div className="pt-5 border-t border-[var(--bg-border)]">
            <SubHead>Tranche timeline</SubHead>
            <ol className="grid grid-cols-2 min-[480px]:grid-cols-4 xl:grid-cols-7 gap-3" style={{ gridAutoRows: '1fr' }}>
              {IMF_TRANCHES.map((t, i) => {
                const received = t.status === 'received'
                const isNext   = t.status === 'upcoming'
                const dot      = received ? '#16a34a' : isNext ? '#FEA500' : 'var(--bg-border)'
                return (
                  <li key={i} className="flex flex-col">
                    <div className="flex items-center mb-3">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: dot }} />
                      {i < IMF_TRANCHES.length - 1 && <span className="flex-1 h-px ml-2 bg-[var(--bg-border)]" />}
                    </div>
                    <div className={`flex-1 rounded-xl px-3 py-3 border ${isNext ? 'border-[#FEA500] bg-[var(--bg-card)]' : 'border-[var(--bg-border)] bg-[var(--bg-hover)]'}`}>
                      <p className="text-[12px] text-[var(--text-secondary)]">{t.tranche}</p>
                      <p className={`${FIG} text-[20px] leading-tight mt-1`} style={{ color: received ? '#16a34a' : 'var(--text-primary)' }}>~${t.amt.toFixed(1)}B</p>
                      <p className={`text-[12px] mt-1 tabular-nums ${isNext ? `${ACCENT} font-medium` : 'text-[var(--text-secondary)]'}`}>{t.date}</p>
                      <p className="text-[12px] mt-1 leading-snug text-[var(--text-secondary)] line-clamp-2">{t.note}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>

          <SourceNote>USD values are approximate (the EFF is denominated in SDR). Source: IMF press releases; future dates are estimates.</SourceNote>
        </Section>

        {/* ── SBP Policy Rate ──────────────────────────────────────────────── */}
        <Section title="SBP Policy Rate" subtitle="Monetary Policy Committee · FY27">
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <Stat label="Current rate" value="12.00%" sub="Effective Oct 27, 2026" />
            <Stat label="Last decision" value="+50bps" sub="Hike · MPC Oct 26, 2026 (9–1 vote)" tone="down" />
            <Stat label="Next MPC" value={NEXT_MPC ? fmtMpcDate(NEXT_MPC.meeting) : 'TBA'}
              sub={NEXT_MPC ? (daysToMPC === 0 ? 'Today' : `${daysToMPC} days away`) : 'FY28 calendar pending'} tone="accent" />
            <Stat label="Rate corridor" value="11%–13%" sub="Floor and ceiling (O/N repo)" />
          </div>

          <SubHead>FY27 MPC calendar and communications</SubHead>
          <div className="overflow-x-auto rounded-xl border border-[var(--bg-border)]">
            <table className="w-full min-w-[720px] border-collapse text-[13px]">
              <thead>
                <tr className="bg-[var(--bg-hover)]">
                  {['MPC meeting', 'Policy statement', 'Analyst briefing', 'Press conference', 'Minutes (week ending)', 'Monetary Policy Report'].map(h => (
                    <th key={h} className="text-left px-4 py-2.5 text-[12px] font-normal whitespace-nowrap text-[var(--text-secondary)]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MPC_CALENDAR_FY27.map(m => {
                  const isNext = m === NEXT_MPC
                  const past   = new Date(m.meeting + 'T23:59:59') < today
                  return (
                    <tr key={m.meeting} className={`border-t border-[var(--bg-border)] ${isNext ? 'bg-[var(--bg-hover)]' : ''}`}>
                      <td className={`px-4 py-2.5 whitespace-nowrap tabular-nums ${isNext ? 'font-medium text-[var(--text-primary)]' : past ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'}`}>
                        {fmtMpcDate(m.meeting)}
                        {isNext && <span className={`ml-2 text-[12px] ${ACCENT}`}>Next</span>}
                      </td>
                      {[m.statement, m.briefing, m.presser, m.minutes, m.mpr].map((v, j) => (
                        <td key={j} className="px-4 py-2.5 whitespace-nowrap tabular-nums"
                          style={{ color: v === '–' ? 'var(--text-muted)' : past ? 'var(--text-secondary)' : 'var(--text-primary)' }}>{v}</td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <SourceNote>Dates from SBP&apos;s FY27 advance MPC calendar. Rate corridor: 11.00%–13.00%.</SourceNote>
        </Section>

        {/* ── Foreign Reserves ─────────────────────────────────────────────── */}
        <Section title="Foreign Reserves" subtitle="SBP weekly data, USD billions">
          {(() => {
            const latest       = RESERVES_DATA[RESERVES_DATA.length - 1]
            const first        = RESERVES_DATA[0]
            const gain         = +(latest.sbp - first.sbp).toFixed(1)
            const banksPortion = +(latest.total - latest.sbp).toFixed(1)
            const sbpPct       = +((latest.sbp / latest.total) * 100).toFixed(1)
            const bankPct      = +(100 - sbpPct).toFixed(1)

            return (
              <>
                <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                  <Stat label="Total reserves" value={`$${latest.total}B`} sub={`SBP and commercial banks · ${latest.month}`} />
                  <Stat label="SBP holdings" value={`$${latest.sbp}B`} sub={`${sbpPct}% of total`} />
                  <Stat label="Commercial banks" value={`$${banksPortion}B`} sub={`${bankPct}% of total`} />
                  <Stat label="SBP change" value={`${gain >= 0 ? '+' : '−'}$${Math.abs(gain)}B`} sub={`${first.month} to ${latest.month}`} tone={gain >= 0 ? 'up' : 'down'} />
                </div>

                {/* Composition */}
                <div className="mb-6">
                  <SubHead right={<span className="text-[13px] text-[var(--text-secondary)]">Total <span className="tabular-nums text-[var(--text-primary)]">${latest.total}B</span></span>}>
                    Composition, {latest.month}
                  </SubHead>
                  <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5 mb-4">
                    <div className="h-full bg-[#FEA500]" style={{ width: `${sbpPct}%` }} />
                    <div className="h-full flex-1 bg-[var(--bg-border)]" />
                  </div>
                  <div className="flex gap-8">
                    <div>
                      <p className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]"><span className="w-2 h-2 rounded-full bg-[#FEA500]" />SBP holdings</p>
                      <p className={`${FIG} text-[22px] mt-1 pl-4 text-[var(--text-primary)]`}>${latest.sbp}B <span className="font-sans text-[13px] text-[var(--text-secondary)]">{sbpPct}%</span></p>
                    </div>
                    <div className="w-px bg-[var(--bg-border)]" />
                    <div>
                      <p className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]"><span className="w-2 h-2 rounded-full bg-[var(--text-muted)]" />Commercial banks</p>
                      <p className={`${FIG} text-[22px] mt-1 pl-4 text-[var(--text-primary)]`}>${banksPortion}B <span className="font-sans text-[13px] text-[var(--text-secondary)]">{bankPct}%</span></p>
                    </div>
                  </div>
                </div>

                {/* Monthly trend */}
                <div className="pt-5 border-t border-[var(--bg-border)]">
                  <SubHead right={
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-2 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-[#FEA500]" />Latest SBP</span>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-[var(--text-secondary)]" />SBP holdings</span>
                      <span className="inline-flex items-center gap-2 whitespace-nowrap"><span className="w-2 h-2 rounded-full bg-[var(--bg-border)]" />Commercial banks</span>
                    </div>
                  }>
                    Monthly trend{RESERVES_DATA[0]?.month.split(' ')[1] ? `, 20${RESERVES_DATA[0].month.split(' ')[1]}` : ''}
                  </SubHead>
                  {/* ~52px per month (bar + gap + label) plus the axis; scrolls on phones */}
                  <ChartScroller minWidth={48 + RESERVES_DATA.length * 52}>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart
                      data={RESERVES_DATA.map((d, i) => ({
                        month:  d.month,
                        sbp:    d.sbp,
                        banks:  +(d.total - d.sbp).toFixed(1),
                        isLast: i === RESERVES_DATA.length - 1,
                      }))}
                      margin={{ top: 4, right: 0, left: -6, bottom: 0 }}
                      barCategoryGap="20%"
                    >
                      <CartesianGrid vertical={false} stroke="var(--bg-border)" />
                      <XAxis dataKey="month" interval={0} tickFormatter={(m: string) => m.split(' ')[0]}
                        tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                      <YAxis width={44} tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false}
                        tickFormatter={(v: number) => `$${v}B`} domain={[0, 'auto']} tickCount={5} />
                      <Tooltip
                        cursor={{ fill: 'var(--bg-hover)', radius: 4 }}
                        contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)', borderRadius: 10, fontSize: 12, color: 'var(--text-primary)', boxShadow: '0 8px 24px -8px rgba(0,0,0,.18)' }}
                        formatter={(value, name) => [`$${value}B`, name === 'sbp' ? 'SBP holdings' : 'Commercial banks']}
                        labelStyle={{ fontWeight: 500, marginBottom: 4, color: 'var(--text-primary)', fontSize: 13 }}
                        itemStyle={{ color: 'var(--text-secondary)', padding: '1px 0' }}
                      />
                      <Bar dataKey="sbp" stackId="a" radius={[0, 0, 3, 3]} maxBarSize={44}>
                        {RESERVES_DATA.map((d, i) => (
                          <Cell key={d.month} fill={i === RESERVES_DATA.length - 1 ? '#FEA500' : 'var(--text-secondary)'} fillOpacity={i === RESERVES_DATA.length - 1 ? 1 : 0.55} />
                        ))}
                      </Bar>
                      <Bar dataKey="banks" stackId="a" radius={[3, 3, 0, 0]} maxBarSize={44} fill="var(--bg-border)" />
                    </BarChart>
                  </ResponsiveContainer>
                  </ChartScroller>
                </div>

                <SourceNote>Source: SBP weekly liquid FX reserves (latest week ended Nov 06, 2026).</SourceNote>
              </>
            )
          })()}
        </Section>

        {/* ── Rupee Impact ─────────────────────────────────────────────────── */}
        <Section title="Rupee Impact" subtitle="Who gains and who loses when the rupee weakens">
          {(() => {
            const fx = MACRO_DATA.usdPkr
            const Group = ({ type }: { type: 'Exporter' | 'Importer' }) => {
              const exp = type === 'Exporter'
              return (
                <div>
                  <div className="mb-3">
                    <h3 className="text-[14px] font-medium text-[var(--text-primary)] flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full" style={{ background: exp ? '#16a34a' : '#dc2626' }} />
                      {exp ? 'Exporters' : 'Importers'}
                    </h3>
                    <p className="text-[13px] mt-1 text-[var(--text-secondary)]">
                      {exp ? 'Earn in USD and benefit when the rupee falls' : 'Pay in USD and see costs rise when the rupee falls'}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-3">
                    {PKR_IMPACT.filter(x => x.type === type).map(x => (
                      <StockTile key={x.symbol} symbol={x.symbol} title={x.note} q={rupeeQuotes[x.symbol]} />
                    ))}
                  </div>
                </div>
              )
            }
            return (
              <div className="space-y-6">
                <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2 rounded-xl bg-[var(--bg-hover)] px-4 py-3">
                  <span className="text-[13px] text-[var(--text-secondary)]">USD / PKR now</span>
                  <span className={`${FIG} text-[26px] leading-none text-[var(--text-primary)]`}>
                    {fx && fx.value > 0 ? fx.value.toFixed(2) : '—'}
                  </span>
                  {fx && fx.change !== 0 && (
                    <span className="text-[13px] tabular-nums" style={{ color: fx.change > 0 ? '#dc2626' : '#16a34a' }}>
                      {fx.change > 0 ? '+' : ''}{fx.change.toFixed(2)}% · rupee {fx.change > 0 ? 'weaker' : 'stronger'}
                    </span>
                  )}
                  <span className="text-[13px] sm:ml-auto text-[var(--text-secondary)]">
                    A weaker rupee favours exporters and hurts importers
                  </span>
                </div>
                <Group type="Exporter" />
                <Group type="Importer" />
              </div>
            )
          })()}

          <SourceNote>Prices and moves are live. FX exposure is general guidance, not a forecast or investment advice.</SourceNote>
        </Section>

        {/* ── CPEC ─────────────────────────────────────────────────────────── */}
        <Section title="CPEC Beneficiaries" subtitle="Listed companies linked to China–Pakistan Economic Corridor projects">
          <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-3">
            {CPEC_STOCKS.map(x => {
              const q = rupeeQuotes[x.symbol]
              const dot = x.exposure === 'High' ? '#16a34a' : x.exposure === 'Medium' ? '#FEA500' : 'var(--text-muted)'
              return (
                <StockTile key={x.symbol} symbol={x.symbol} title={q?.name ?? x.sector} q={q}
                  sub={`${x.sector} · ${x.note}`}
                  side={
                    <span className="shrink-0 inline-flex items-center gap-1.5 h-6 px-2 rounded-md border border-[var(--bg-border)] text-[12px] text-[var(--text-secondary)]">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: dot }} />{x.exposure}
                    </span>
                  } />
              )
            })}
          </div>
          <SourceNote>Prices are live. Exposure ratings are general guidance from public project information, not investment advice.</SourceNote>
        </Section>
      </div>

    </div>
  )
}

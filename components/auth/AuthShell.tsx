'use client'

// Shared layout for login / register: a market-terminal brand panel (always
// dark, like a trading screen) beside a theme-aware form panel.
// Design pass: unslop by Damir Sokolovsky (@heydamir), CC BY 4.0.
// The fundamentals snapshot on the left is decorative, with illustrative figures.

import Image from 'next/image'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import SymbolLogo from '@/components/ui/SymbolLogo'
import { serif, FIG } from '@/lib/ui/editorial'
import { Activity, LayoutGrid, FileText, Star, ShieldCheck } from 'lucide-react'

const FEATURES = [
  { icon: Activity,   title: 'Live PSX Market Data',      text: 'Prices, indices and movers through the trading day' },
  { icon: LayoutGrid, title: 'Sector & Index Analytics',  text: 'Heatmaps, sector weights and index contributors' },
  { icon: FileText,   title: 'Fundamentals & Filings',    text: 'Ratios, financial statements and announcements' },
  { icon: Star,       title: 'Watchlists',                text: 'Track the companies you follow in one place' },
]

// Fundamentals snapshot — real figures from the stored annual fundamentals
// (Supabase "fundamentals" table, annual: TTM + last two fiscal years). Update when refreshed.
type Snap = {
  sym: string; name: string; sector: string; fyPrev: string; fyCur: string
  ratios: { k: string; v: string; s: string; good: boolean }[]
  rows: { k: string; a: string; b: string; g: string; up: boolean }[]
}
const SNAPS: Snap[] = [
  {
    sym: 'FFC', name: 'Fauji Fertilizer Company Ltd', sector: 'Fertilizer', fyPrev: 'FY2024', fyCur: 'FY2025',
    ratios: [
      { k: 'P/E (TTM)', v: '10.28x', s: 'FY2025 11.43x', good: true },
      { k: 'P/B (TTM)', v: '5.34x', s: 'FY2025 6.20x', good: true },
      { k: 'EPS (TTM)', v: '55.78', s: '+7.9% vs FY2025', good: true },
      { k: 'Net Margin', v: '16.8%', s: 'FY2025 17.0%', good: false },
      { k: 'Div Yield', v: '8.72%', s: 'DPS Rs 50.0', good: true },
      { k: 'LT Debt / Eq', v: '0.47x', s: 'FY2025 0.37x', good: false },
    ],
    rows: [
      { k: 'Revenue',    a: '373,537', b: '432,410', g: '+15.8%', up: true },
      { k: 'Net Profit', a: '64,731',  b: '73,564',  g: '+13.6%', up: true },
    ],
  },
  {
    sym: 'LUCK', name: 'Lucky Cement Ltd', sector: 'Cement', fyPrev: 'FY2025', fyCur: 'FY2026',
    ratios: [
      { k: 'P/E (TTM)', v: '12.38x', s: 'FY2026 14.75x', good: true },
      { k: 'P/B (TTM)', v: '2.69x', s: 'FY2026 3.17x', good: true },
      { k: 'EPS (TTM)', v: '33.54', s: '+5.4% vs FY2026', good: true },
      { k: 'Net Margin', v: '34.2%', s: 'FY2026 34.2%', good: true },
      { k: 'Div Yield', v: '1.20%', s: 'DPS Rs 5.0', good: false },
      { k: 'LT Debt / Eq', v: '0.03x', s: 'FY2026 0.03x', good: true },
    ],
    rows: [
      { k: 'Revenue',    a: '124,512', b: '136,527', g: '+9.6%',  up: true },
      { k: 'Net Profit', a: '33,092',  b: '46,629',  g: '+40.9%', up: true },
    ],
  },
  {
    sym: 'MARI', name: 'Mari Energies Ltd', sector: 'Oil & Gas Exploration', fyPrev: 'FY2025', fyCur: 'FY2026',
    ratios: [
      { k: 'P/E (TTM)', v: '8.16x', s: 'FY2026 9.30x', good: true },
      { k: 'P/B (TTM)', v: '2.36x', s: 'FY2026 2.51x', good: true },
      { k: 'EPS (TTM)', v: '77.62', s: '+7.0% vs FY2026', good: true },
      { k: 'Net Margin', v: '46.0%', s: 'FY2026 45.4%', good: true },
      { k: 'Div Yield', v: '4.26%', s: 'DPS Rs 27.0', good: true },
      { k: 'LT Debt / Eq', v: '0.00x', s: 'Debt-free', good: true },
    ],
    rows: [
      { k: 'Revenue',    a: '177,097', b: '191,663', g: '+8.2%',  up: true },
      { k: 'Net Profit', a: '65,136',  b: '87,069',  g: '+33.7%', up: true },
    ],
  },
  {
    sym: 'MEBL', name: 'Meezan Bank Ltd', sector: 'Commercial Banks', fyPrev: 'FY2024', fyCur: 'FY2025',
    ratios: [
      { k: 'P/E (TTM)', v: '10.40x', s: 'FY2025 8.97x', good: false },
      { k: 'P/B (TTM)', v: '3.37x', s: 'FY2025 2.86x', good: false },
      { k: 'EPS (TTM)', v: '53.35', s: '+7.7% vs FY2025', good: true },
      { k: 'Net Margin', v: '20.9%', s: 'FY2025 21.2%', good: false },
      { k: 'Div Yield', v: '5.50%', s: 'DPS Rs 30.5', good: true },
      { k: 'LT Debt / Eq', v: '—', s: 'N/A for banks', good: false },
    ],
    rows: [
      { k: 'Revenue',    a: '494,297', b: '420,462', g: '−14.9%', up: false },
      { k: 'Net Profit', a: '101,508', b: '89,041',  g: '−12.3%', up: false },
    ],
  },
]

function FundamentalsCard() {
  const [idx, setIdx] = useState(0)
  const [paused, setPaused] = useState(false)
  // Live figures from Supabase (via /api/public/snapshot); the built-in SNAPS show until they
  // arrive, and stay if the request fails. Names/sectors come from SNAPS.
  const [snaps, setSnaps] = useState<Snap[]>(SNAPS)
  useEffect(() => {
    let alive = true
    fetch('/api/public/snapshot')
      .then(r => r.json())
      .then((j: { snapshots?: Pick<Snap, 'sym' | 'fyPrev' | 'fyCur' | 'ratios' | 'rows'>[] }) => {
        if (!alive || !Array.isArray(j.snapshots) || !j.snapshots.length) return
        const live = new Map(j.snapshots.map(s => [s.sym, s]))
        setSnaps(SNAPS.map(s => { const l = live.get(s.sym); return l ? { ...s, ...l } : s }))
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])
  // Auto-rotate through the companies every 5 s (pauses on hover)
  useEffect(() => {
    if (paused) return
    const t = setInterval(() => setIdx(i => (i + 1) % snaps.length), 5000)
    return () => clearInterval(t)
  }, [paused, snaps.length])
  const c = snaps[idx]

  return (
    <div className="mt-6" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="auth-card rounded-2xl overflow-hidden">
        {/* Header: company identity + period */}
        <div key={`h-${c.sym}`} className="auth-swap flex items-center justify-between gap-3 px-5 pt-4 pb-3.5" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <span className="flex items-center gap-2.5 min-w-0">
            <SymbolLogo symbol={c.sym} size={36} />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="text-[13px] font-semibold text-white">{c.sym}</span>
                <span className="text-[10px] font-medium px-1.5 py-[1px] rounded" style={{ background: 'rgba(148,163,184,0.12)', color: '#a3b0c2' }}>KSE-100</span>
              </span>
              <span className="block text-[11px] truncate" style={{ color: '#8b98ab' }}>{c.name} · {c.sector}</span>
            </span>
          </span>
          <span className="text-right shrink-0">
            <span className="block text-[12px] font-medium text-white">Annual</span>
            <span className="block text-[11px]" style={{ color: '#8b98ab' }}>TTM · {c.fyCur}</span>
          </span>
        </div>

        {/* Company switcher */}
        <div className="flex items-center gap-1.5 px-5 pt-3">
          {snaps.map((s, i) => (
            <button key={s.sym} type="button" onClick={() => setIdx(i)}
              aria-pressed={i === idx}
              className="flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-[11px] font-medium transition-colors"
              style={i === idx
                ? { background: 'rgba(255,255,255,0.08)', color: '#FEA500', border: '1px solid rgba(254,165,0,0.35)' }
                : { background: 'transparent', color: '#a3b0c2', border: '1px solid rgba(255,255,255,0.08)' }}>
              <SymbolLogo symbol={s.sym} size={18} />{s.sym}
            </button>
          ))}
        </div>

        <div key={`b-${c.sym}`} className="auth-swap px-5 pt-3 pb-4">
          {/* Ratio tiles */}
          <div className="grid grid-cols-3 gap-2">
            {c.ratios.map(r => (
              <div key={r.k} className="auth-tile rounded-lg px-3 py-2.5">
                <p className="text-[11px]" style={{ color: '#8b98ab' }}>{r.k}</p>
                <p className={`${FIG} text-[17px] text-white leading-tight mt-0.5`}>{r.v}</p>
                <p className="text-[11px] mt-0.5" style={{ color: r.good ? '#4ade80' : '#8b98ab' }}>{r.s}</p>
              </div>
            ))}
          </div>

          {/* Mini income statement: previous vs current fiscal year */}
          <div className="mt-4 rounded-lg overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.07)' }}>
            <div className="grid grid-cols-[1.4fr_1fr_1fr_0.8fr] gap-2 px-3 py-1.5 text-[11px]"
              style={{ color: '#8b98ab', background: 'rgba(255,255,255,0.03)' }}>
              <span>PKR Mn</span><span className="text-right">{c.fyPrev}</span><span className="text-right" style={{ color: '#FEA500' }}>{c.fyCur}</span><span className="text-right">YoY</span>
            </div>
            {c.rows.map(r => (
              <div key={r.k} className="grid grid-cols-[1.4fr_1fr_1fr_0.8fr] gap-2 px-3 py-[7px] text-[11px] tabular-nums"
                style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ color: '#cbd5e1' }}>{r.k}</span>
                <span className="text-right" style={{ color: '#8b98ab' }}>{r.a}</span>
                <span className="text-right font-medium text-white">{r.b}</span>
                <span className="text-right font-medium" style={{ color: r.up ? '#4ade80' : '#f87171' }}>{r.g}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between mt-3 text-[11px]" style={{ color: '#8b98ab' }}>
            <span>Annual accounts · PKR Mn</span>
            <span>Source: company filings</span>
          </div>
        </div>
      </div>
    </div>
  )
}

// Scale a panel's content down (CSS zoom) just enough to fit the visible height,
// so nothing is cut off on short screens or when the browser is zoomed in.
function useFitToHeight() {
  const brandRef = useRef<HTMLElement>(null)
  const brandInner = useRef<HTMLDivElement>(null)
  const formSide = useRef<HTMLElement>(null)
  const formCard = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const fit = () => {
      const desktop = window.matchMedia('(min-width: 1024px)').matches
      const b = brandRef.current, bi = brandInner.current
      if (b && bi) {
        bi.style.zoom = '1'; bi.style.height = 'auto'
        const cs = getComputedStyle(b)
        const avail = b.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
        const need = bi.scrollHeight
        const z = desktop && need > avail ? Math.max(0.4, avail / need) : 1
        bi.style.zoom = String(z)
        bi.style.height = z < 1 ? (avail / z) + 'px' : ''
      }
      const m = formSide.current, c = formCard.current
      if (m && c) {
        c.style.zoom = '1'
        const over = m.scrollHeight - m.clientHeight
        const h = c.offsetHeight
        c.style.zoom = String(desktop && over > 0 && h > 0 ? Math.max(0.4, (h - over - 4) / h) : 1)
      }
    }
    fit()
    window.addEventListener('resize', fit)
    const t = setTimeout(fit, 300) // after fonts/images settle
    return () => { window.removeEventListener('resize', fit); clearTimeout(t) }
  }, [])
  return { brandRef, brandInner, formSide, formCard }
}

export function AuthShell({ title, subtitle, children, footer }: {
  title: string; subtitle: string; children: ReactNode; footer?: ReactNode
}) {
  const { brandRef, brandInner, formSide, formCard } = useFitToHeight()

  return (
    <div className="auth-root">
      {/* ── Brand / terminal panel ───────────────────────────────── */}
      <aside ref={brandRef} className="auth-brand" aria-hidden={false}>
        <div ref={brandInner} className="relative z-10 flex flex-col h-full w-full max-w-[560px] mx-auto">
          <Image src="/images/logo.svg" alt="Stockifyy" width={150} height={42} style={{ height: 'auto', objectFit: 'contain', objectPosition: 'left' }} priority />

          <div className="my-auto py-2">
            <p className="text-[12px]" style={{ color: '#8b98ab' }}>
              Pakistan Stock Exchange · KSE-100 · KMI-30
            </p>
            <h2 className={`${serif.className} mt-3 text-[36px] xl:text-[40px] font-normal leading-[1.1] text-white`}>
              Discover. Decode. <span style={{ color: '#FEA500' }}>Decide.</span>
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed max-w-[440px]" style={{ color: '#a3b0c2' }}>
              Prices, fundamentals and filings for every company on the PSX, in one place
            </p>

            {/* Fundamentals snapshot (illustrative) */}
            <FundamentalsCard />

            {/* Features: plain two-column list on hairlines */}
            <ul className="mt-6 grid grid-cols-2 gap-x-6">
              {FEATURES.map(f => (
                <li key={f.title} className="auth-feature flex gap-3 py-3">
                  <f.icon size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" style={{ color: '#8b98ab' }} />
                  <span>
                    <span className="block text-[13px] font-medium text-white">{f.title}</span>
                    <span className="block text-[12px] leading-relaxed mt-0.5" style={{ color: '#8b98ab' }}>{f.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[11px]" style={{ color: '#6b7684' }}>
            Market data provided by Capital Stake. For information only, not investment advice
          </p>
        </div>
      </aside>

      {/* ── Form panel ───────────────────────────────────────────── */}
      <main ref={formSide} className="auth-form-side">
        <div className="flex items-center justify-between w-full max-w-[420px] mx-auto">
          <span className="lg:hidden">
            <Image src="/images/logo.svg" alt="Stockifyy" width={130} height={36} style={{ height: 'auto', objectFit: 'contain' }} priority />
          </span>
        </div>

        <div className="flex-1 flex items-center w-full">
          <div ref={formCard} className="w-full max-w-[420px] mx-auto py-8">
            <h1 className={`${serif.className} text-[32px] font-normal leading-tight`} style={{ color: 'var(--text-primary)' }}>{title}</h1>
            <p className="mt-2 mb-8 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{subtitle}</p>
            {children}
            {footer}
          </div>
        </div>

        <p className="w-full max-w-[420px] mx-auto flex items-center justify-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <ShieldCheck size={12} strokeWidth={1.5} /> Secure sign-in · Your data stays private
        </p>
      </main>

      {/* Raw CSS via innerHTML: as a text child React escapes quotes differently on
          the server and the client, which caused a hydration mismatch. */}
      <style dangerouslySetInnerHTML={{ __html: AUTH_CSS }} />
    </div>
  )
}

// Styles shared by the auth pages (form controls use theme tokens)
const AUTH_CSS = `
.auth-root { min-height: 100vh; display: grid; grid-template-columns: 1fr; background: var(--bg-page); }
@media (min-width: 1024px) { .auth-root { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); height: 100vh; overflow: hidden; }
  .auth-root > .auth-brand { height: 100vh; overflow: hidden; }
  /* Shrink the brand panel content to fit shorter / zoomed screens (no cut-off, no scroll) */
  .auth-brand > .relative { transform-origin: top center; }
  .auth-root > .auth-form-side { height: 100vh; min-height: 0; overflow-y: auto; scrollbar-width: none; }
  .auth-root > .auth-brand::-webkit-scrollbar, .auth-root > .auth-form-side::-webkit-scrollbar { display: none; } }

/* Brand panel: a flat graphite trading screen, depth from surface steps and hairlines */
.auth-brand { display: none; position: relative; overflow: hidden; padding: 24px 56px 16px;
  background: #111316; border-right: 1px solid rgba(255,255,255,0.06); }
@media (min-width: 1024px) { .auth-brand { display: block; } }
.auth-card { background: #181b1f; border: 1px solid rgba(255,255,255,0.08); }
.auth-swap { animation: authSwap .4s cubic-bezier(0.22,1,0.36,1) both; }
@keyframes authSwap { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .auth-swap { animation: none; } }
.auth-tile { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06); }
.auth-feature { border-top: 1px solid rgba(255,255,255,0.08); }

.auth-form-side { position: relative; overflow: hidden; display: flex; flex-direction: column; align-items: center; padding: 24px 20px; min-height: 100vh; background: var(--bg-card); }
.auth-form-side > * { position: relative; z-index: 1; }
@media (min-width: 640px) { .auth-form-side { padding: 32px 40px; } }

/* Form controls */
.a-form { display: flex; flex-direction: column; gap: 16px; }
.a-field { display: flex; flex-direction: column; gap: 6px; }
.a-label { font-size: 13px; font-weight: 500; color: var(--text-primary); }
.a-input-wrap { position: relative; }
.a-input-icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--text-muted); pointer-events: none; display: flex; }
.a-input { width: 100%; height: 44px; padding: 0 14px 0 40px; border-radius: 10px; background: var(--bg-page);
  border: 1px solid var(--bg-border); color: var(--text-primary); font-size: 14px; outline: none; font-family: inherit;
  box-sizing: border-box; transition: border-color .15s, box-shadow .15s; }
.a-input:focus { border-color: #FEA500; box-shadow: 0 0 0 3px rgba(254,165,0,0.16); }
.a-input::placeholder { color: var(--text-muted); }
.a-eye { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); background: none; border: none; border-radius: 6px;
  cursor: pointer; color: var(--text-muted); display: flex; padding: 6px; }
.a-eye:hover { color: var(--text-primary); }
.a-eye:focus-visible { outline: 2px solid #FEA500; outline-offset: 0; }
.a-forgot { font-size: 12px; color: #986300; text-decoration: none; font-weight: 500; }
.dark .a-forgot { color: #FEA500; }
.a-forgot:hover { text-decoration: underline; }

.a-google { width: 100%; height: 44px; border-radius: 10px; background: var(--bg-card); border: 1px solid var(--bg-border);
  color: var(--text-primary); font-size: 14px; font-weight: 500; cursor: pointer; display: flex; align-items: center;
  justify-content: center; gap: 10px; transition: background .15s, border-color .15s; font-family: inherit; }
.a-google:hover:not(:disabled) { background: var(--bg-hover); }
.a-google:focus-visible { outline: 2px solid #FEA500; outline-offset: 2px; }
.a-google:disabled { opacity: .6; cursor: not-allowed; }

.a-divider { display: flex; align-items: center; gap: 12px; margin: 24px 0; }
.a-divider-line { flex: 1; height: 1px; background: var(--bg-border); }
.a-divider-text { font-size: 12px; color: var(--text-muted); white-space: nowrap; }

.a-error { padding: 10px 14px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; font-size: 13px; line-height: 1.5; }
.a-captcha { display: flex; justify-content: center; }
.a-captcha:empty { display: none; }
.dark .a-error { background: rgba(127,29,29,0.2); border-color: rgba(248,113,113,0.25); color: #fca5a5; }

/* Primary action: flat brand gold with dark text (passes 4.5:1), no glow */
.a-submit { width: 100%; height: 44px; margin-top: 4px; border-radius: 10px; border: none; cursor: pointer;
  background: #FEA500; color: #1f1300; font-size: 14px; font-weight: 600; font-family: inherit;
  transition: background .15s, opacity .15s; }
.a-submit:hover:not(:disabled) { background: #f09a00; }
.a-submit:focus-visible { outline: 2px solid #FEA500; outline-offset: 2px; }
.a-submit:disabled { opacity: .6; cursor: not-allowed; }

.a-switch { text-align: center; font-size: 13px; color: var(--text-secondary); margin-top: 24px; }
.a-link { color: #986300; font-weight: 500; text-decoration: none; background: none; border: none; cursor: pointer; font-family: inherit; }
.dark .a-link { color: #FEA500; }
.a-link:hover { text-decoration: underline; }
.a-tos { font-size: 12px; color: var(--text-muted); text-align: center; line-height: 1.6; margin: 0; }
`

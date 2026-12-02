'use client'

import { useEffect, useState } from 'react'
import { Menu, ChevronsLeft } from 'lucide-react'
import Link          from 'next/link'
import Image         from 'next/image'
import logo          from '@/public/images/logo.svg'
import Sidebar       from '@/components/layout/Sidebar'
import StockSearch   from '@/components/market/StockSearchModal'
import StockTicker   from '@/components/layout/StockTicker'
import PresencePing  from '@/components/layout/PresencePing'
import WhatsNewToast from '@/components/layout/WhatsNewToast'
import GlobalTicker  from '@/components/layout/GlobalTicker'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  // Desktop: collapse the sidebar to an icon rail — remembered per browser
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    // Saved choice wins; otherwise start collapsed on tablets / small laptops (< 1024px)
    let saved: string | null = null
    try { saved = localStorage.getItem('stockifyy:sidebar') } catch {}
    setCollapsed(saved ? saved === 'collapsed' : window.innerWidth < 1024)
  }, [])
  const toggleSidebar = () => setCollapsed(c => {
    try { localStorage.setItem('stockifyy:sidebar', c ? 'open' : 'collapsed') } catch {}
    return !c
  })

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <header
        className="flex shrink-0 sticky top-0 z-40 border-b h-14 md:h-12"
        style={{ borderColor: 'var(--bg-border)' }}
      >
        {/* Logo cell — desktop sidebar width. Like the sidebar, the panel slides over a
            spacer (so the ticker is laid out once), and both logos stay mounted and
            cross-fade instead of swapping, which caused the jump. */}
        <div className="hidden md:block relative shrink-0"
          style={{ width: collapsed ? 64 : 224, transition: `width 0s linear ${collapsed ? '180ms' : '0s'}` }}>
          <div className={`group/logo absolute inset-y-0 left-0 z-30 border-r overflow-hidden transition-[width] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] ${collapsed ? 'w-16' : 'w-56'}`}
            style={{ backgroundColor: 'var(--bg-sidebar)', borderColor: 'var(--bg-border)' }}>
            <Link href="/dashboard" aria-label="Stockifyy home" className="absolute inset-y-0 left-0 w-56">
              <Image src={logo} alt="Stockifyy" width={132} height={37} priority style={{ height: 'auto' }}
                className={`max-w-none absolute left-4 top-1/2 -translate-y-1/2 transition-opacity duration-[180ms] ${collapsed ? 'opacity-0' : 'opacity-100'}`} />
              <span role="img" aria-hidden className={`block w-14 h-14 absolute left-1 top-1/2 -translate-y-1/2 transition-opacity duration-[180ms] ${collapsed ? 'opacity-100 group-hover/logo:opacity-0' : 'opacity-0'}`}
                style={{ background: 'linear-gradient(135deg,#FEA500,#986300)',
                  WebkitMask: 'url(/images/favicon.ico) center / contain no-repeat', mask: 'url(/images/favicon.ico) center / contain no-repeat' }} />
            </Link>
            <button onClick={toggleSidebar} aria-label={collapsed ? 'Open sidebar' : 'Close sidebar'} title={collapsed ? 'Open sidebar' : 'Close sidebar'}
              className={`group absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-all duration-200
                         ${collapsed ? 'opacity-0 group-hover/logo:opacity-100 focus-visible:opacity-100' : 'opacity-100'}
                         border-[var(--bg-border)] text-[var(--text-secondary)] bg-[var(--bg-hover)]
                         hover:border-[#FEA500] hover:text-[#FEA500] hover:bg-[#FEA500]/10 hover:shadow-[0_0_0_3px_rgba(254,165,0,0.15)]
                         active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEA500]/50`}>
              <ChevronsLeft size={17} strokeWidth={2.4}
                className={`transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${collapsed ? 'rotate-180 group-hover:translate-x-0.5' : 'group-hover:-translate-x-0.5'}`} />
            </button>
          </div>
        </div>

        {/* Mobile: hamburger + centered logo */}
        <div
          className="flex md:hidden items-center px-4 relative w-full"
          style={{ backgroundColor: 'var(--bg-sidebar)' }}
        >
          <button onClick={() => setOpen(true)} className="p-1 rounded" style={{ color: 'var(--text-primary)' }}>
            <Menu size={22} />
          </button>
          <div className="absolute left-1/2 -translate-x-1/2">
            <Link href="/dashboard">
              <Image src={logo} alt="Stockifyy" width={150} height={150} style={{ height: 'auto' }} />
            </Link>
          </div>
          {/* Mobile: stock search (icon → popup), on every dashboard page */}
          <div className="ml-auto">
            <StockSearch variant="icon" />
          </div>
        </div>

        {/* Ticker — desktop only */}
        <div className="hidden md:flex flex-1 overflow-hidden">
          <StockTicker />
        </div>
      </header>

      {/* Mobile ticker bar — below navbar */}
      <div
        className="md:hidden shrink-0 overflow-hidden"
        style={{ height: 38, borderBottom: '1px solid var(--bg-border)', backgroundColor: 'var(--bg-sidebar)' }}
      >
        <StockTicker />
      </div>

      {/* ── Below header: sidebar + main ─────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">

        {/* Desktop sidebar — no logo header (it's in the top bar above) */}
        {/* The sidebar animates its own width while floating over this spacer, so the
            page content is laid out once instead of on every animation frame.
            Opening: spacer widens at once. Closing: spacer narrows after the slide ends. */}
        <div className="hidden md:block relative h-full shrink-0"
          style={{ width: collapsed ? 64 : 224, transition: `width 0s linear ${collapsed ? '180ms' : '0s'}` }}>
          <div className="absolute inset-y-0 left-0 z-30 flex h-full will-change-[width]">
            <Sidebar noHeader collapsed={collapsed} />
          </div>
        </div>

        {/* Mobile sidebar overlay */}
        {open && (
          <div className="fixed inset-0 z-[60] flex md:hidden">
            <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
            <div className="relative z-10 flex h-full max-w-[85vw] animate-[slideIn_.25s_ease-out]">
              <Sidebar onClose={() => setOpen(false)} />
            </div>
          </div>
        )}

        {/* Right column: international ticker (beside the sidebar, not under it) + page */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="shrink-0 overflow-hidden"
          style={{ height: 34, marginTop: 6, borderTop: '1px solid var(--bg-border)', borderBottom: '1px solid var(--bg-border)', backgroundColor: 'var(--bg-card)' }}>
          <GlobalTicker />
        </div>

        {/* Main scroll area */}
        <main className="flex-1 overflow-y-auto flex flex-col" style={{ backgroundColor: 'var(--bg-page)' }}>

          {/* Page content */}
          <div className="flex-1 w-full px-4 py-4">
            <PresencePing />
            <WhatsNewToast />
            {children}
          </div>

          {/* Footer — attribution + disclaimer */}
          <div className="w-full px-4 pt-3 pb-4" style={{ borderTop: '1px solid var(--bg-border)' }}>

            {/* Disclaimer (includes the Capital Stake attribution the data contract requires) */}
            <div>
              <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 4 }}>
                Disclaimer
              </p>
              <p style={{ fontSize: 9.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Market data on this portal is sourced from{' '}
                <a
                  href="https://capitalstake.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#FEA500', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 2 }}
                >
                  Capital Stake
                </a>
                {' '}(CS Solutions (Pvt.) Ltd.), a PSX-authorized data vendor. Stockifyy (Pvt.) Ltd. and its data providers
                do not guarantee the timeliness, accuracy or completeness of this data, and accept no liability for any direct or
                indirect loss arising from its use. Nothing on this portal is investment advice or an offer of any financial
                instrument. Do not rely solely on this data for investment decisions.
              </p>
            </div>
          </div>
        </main>
        </div>
      </div>
    </div>
  )
}

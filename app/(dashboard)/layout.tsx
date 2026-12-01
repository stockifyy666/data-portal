'use client'

import { useEffect, useState } from 'react'
import { Menu, ChevronsLeft } from 'lucide-react'
import Link          from 'next/link'
import Image         from 'next/image'
import logo          from '@/public/images/logo.svg'
import Sidebar       from '@/components/layout/Sidebar'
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
        {/* Logo cell — desktop sidebar width */}
        <div
          className={`hidden md:flex shrink-0 items-center justify-between border-r overflow-hidden transition-[width,padding] duration-300 ease-in-out ${collapsed ? 'w-16 px-4' : 'w-56 px-4'}`}
          style={{ backgroundColor: 'var(--bg-sidebar)', borderColor: 'var(--bg-border)' }}
        >
          <Link href="/dashboard" tabIndex={collapsed ? -1 : 0}
            className={`shrink-0 overflow-hidden transition-[opacity,max-width] duration-300 ease-in-out ${collapsed ? 'max-w-0 opacity-0 pointer-events-none' : 'max-w-[140px] opacity-100'}`}>
            <Image src={logo} alt="Stockifyy" width={132} height={37} className="max-w-none" />
          </Link>
          <button onClick={toggleSidebar} aria-label={collapsed ? 'Open sidebar' : 'Close sidebar'} title={collapsed ? 'Open sidebar' : 'Close sidebar'}
            className="group relative shrink-0 w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-all duration-200
                       border-[var(--bg-border)] text-[var(--text-secondary)] bg-[var(--bg-hover)]
                       hover:border-[#FEA500] hover:text-[#FEA500] hover:bg-[#FEA500]/10 hover:shadow-[0_0_0_3px_rgba(254,165,0,0.15)]
                       active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEA500]/50">
            <ChevronsLeft size={17} strokeWidth={2.4}
              className={`transition-transform duration-300 ease-out ${collapsed ? 'rotate-180 group-hover:translate-x-0.5' : 'group-hover:-translate-x-0.5'}`} />
          </button>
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
              <Image src={logo} alt="Stockifyy" width={150} height={150} />
            </Link>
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
        <div className="hidden md:flex h-full">
          <Sidebar noHeader collapsed={collapsed} />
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

'use client'

import { useState }  from 'react'
import { Menu }      from 'lucide-react'
import Link          from 'next/link'
import Image         from 'next/image'
import logo          from '@/public/images/logo.svg'
import Sidebar       from '@/components/layout/Sidebar'
import StockTicker   from '@/components/layout/StockTicker'
import PresencePing  from '@/components/layout/PresencePing'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <header
        className="flex shrink-0 sticky top-0 z-40 border-b"
        style={{ borderColor: 'var(--bg-border)', height: 56 }}
      >
        {/* Logo cell — desktop sidebar width */}
        <div
          className="hidden md:flex w-56 shrink-0 items-center px-4 border-r"
          style={{ backgroundColor: 'var(--bg-sidebar)', borderColor: 'var(--bg-border)' }}
        >
          <Link href="/dashboard">
            <Image src={logo} alt="Stockifyy" width={100} height={100} />
          </Link>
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
        style={{ height: 44, borderBottom: '1px solid var(--bg-border)', backgroundColor: 'var(--bg-sidebar)' }}
      >
        <StockTicker />
      </div>

      {/* ── Below header: sidebar + main ─────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">

        {/* Desktop sidebar — no logo header (it's in the top bar above) */}
        <div className="hidden md:flex h-full">
          <Sidebar noHeader />
        </div>

        {/* Mobile sidebar overlay */}
        {open && (
          <div className="fixed inset-0 z-[60] flex md:hidden">
            <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
            <div className="relative z-10 flex h-full">
              <Sidebar onClose={() => setOpen(false)} />
            </div>
          </div>
        )}

        {/* Main scroll area */}
        <main className="flex-1 overflow-y-auto flex flex-col" style={{ backgroundColor: 'var(--bg-page)' }}>

          {/* Page content */}
          <div className="flex-1 w-full px-4 py-4">
            <PresencePing />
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
  )
}

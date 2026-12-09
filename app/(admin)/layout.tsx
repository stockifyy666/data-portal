'use client'

// Admin shell: same quiet sidebar as the portal (36px rows, surface-step active state with a
// gold icon), with a small gold "Admin" tag beside the logo. Design pass: unslop by @heydamir, CC BY 4.0.

import Link            from 'next/link'
import Image           from 'next/image'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { LayoutDashboard, Users, Settings, LogOut, Menu, X, Activity, Sun, Moon, MessageSquareText } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTheme }     from '@/components/providers/ThemeProvider'
import PresencePing  from '@/components/layout/PresencePing'
import { EASE, FOCUS } from '@/lib/ui/editorial'

const NAV = [
  { href: '/admin',              label: 'Overview',  icon: LayoutDashboard },
  { href: '/admin/users',        label: 'Users',     icon: Users },
  { href: '/admin/api-usage',    label: 'API Usage', icon: Activity },
  { href: '/admin/feedback',     label: 'Feedback',  icon: MessageSquareText },
  { href: '/admin/settings',     label: 'Settings',  icon: Settings },
]

const ROW  = `flex items-center gap-3 h-9 px-3 rounded-lg text-[14px] whitespace-nowrap transition-colors duration-150 ${EASE} ${FOCUS}`
const IDLE = 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
const ON   = 'bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium shadow-[inset_0_0_0_1px_var(--bg-border)]'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname    = usePathname()
  const supabase    = createClient()
  const [open, setOpen] = useState(false)
  const { theme, toggle } = useTheme()   // shared with the user side; light by default
  const isDark = theme === 'dark'
  const ThemeIcon = isDark ? Sun : Moon

  // Close the drawer on navigation and with Escape
  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  async function handleSignOut() {
    await supabase.auth.signOut()
    window.location.replace('/login')
  }

  const sidebar = (
    <aside className="w-60 shrink-0 h-full flex flex-col border-r border-[var(--bg-border)] bg-[var(--bg-sidebar)]">
      {/* Logo */}
      <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-[var(--bg-border)]">
        <Link href="/admin" aria-label="Stockifyy admin" className={`flex items-center gap-2.5 rounded ${FOCUS}`}>
          <Image src="/images/logo.svg" alt="Stockifyy" width={110} height={30} style={{ height: 'auto', objectFit: 'contain' }} />
          <span className="h-5 px-2 inline-flex items-center rounded-md text-[11px] font-medium leading-none text-[#986300] dark:text-[#FEA500] bg-[rgba(254,165,0,0.12)]">Admin</span>
        </Link>
        <button onClick={() => setOpen(false)} aria-label="Close menu"
          className={`md:hidden w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] ${FOCUS}`}>
          <X size={18} strokeWidth={1.5} />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5" aria-label="Admin">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === '/admin' ? pathname === href : pathname === href || pathname.startsWith(href + '/')
          return (
            <Link key={href} href={href} aria-current={active ? 'page' : undefined}
              className={`${ROW} ${active ? ON : IDLE}`}>
              <Icon size={18} strokeWidth={1.5} className={`shrink-0 ${active ? 'text-[#986300] dark:text-[#FEA500]' : ''}`} />
              {label}
            </Link>
          )
        })}
      </nav>

      {/* Theme + sign out */}
      <div className="px-3 py-3 space-y-0.5 border-t border-[var(--bg-border)]">
        <button onClick={toggle} aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className={`${ROW} w-full text-left ${IDLE}`}>
          <ThemeIcon size={18} strokeWidth={1.5} className="shrink-0" />
          {isDark ? 'Light mode' : 'Dark mode'}
        </button>
        <button onClick={handleSignOut} className={`${ROW} w-full text-left ${IDLE}`}>
          <LogOut size={18} strokeWidth={1.5} className="shrink-0" />
          Sign out
        </button>
      </div>
    </aside>
  )

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[var(--bg-page)]">

      {/* Phone / tablet top bar */}
      <div className="md:hidden sticky top-0 z-50 flex items-center justify-between h-14 px-2 border-b border-[var(--bg-border)] bg-[var(--bg-sidebar)]">
        <button onClick={() => setOpen(true)} aria-label="Open menu"
          className={`w-10 h-10 inline-flex items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] ${FOCUS}`}>
          <Menu size={20} strokeWidth={1.5} />
        </button>
        <Link href="/admin" aria-label="Stockifyy admin" className={`flex items-center gap-2 rounded ${FOCUS}`}>
          <Image src="/images/logo.svg" alt="Stockifyy" width={100} height={26} style={{ height: 'auto', objectFit: 'contain' }} />
          <span className="h-5 px-2 inline-flex items-center rounded-md text-[11px] font-medium leading-none text-[#986300] dark:text-[#FEA500] bg-[rgba(254,165,0,0.12)]">Admin</span>
        </Link>
        <button onClick={toggle} aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className={`w-10 h-10 inline-flex items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-hover)] ${FOCUS}`}>
          <ThemeIcon size={18} strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Desktop sidebar */}
        <div className="hidden md:flex">{sidebar}</div>

        {/* Phone / tablet drawer */}
        {open && (
          <div className="md:hidden fixed inset-0 z-[100] flex" role="dialog" aria-modal="true" aria-label="Admin menu">
            <div className="absolute inset-0 bg-black/45" onClick={() => setOpen(false)} />
            <div className="relative h-full">{sidebar}</div>
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 overflow-y-auto bg-[var(--bg-page)]">
          <div className="w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            <PresencePing />
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}

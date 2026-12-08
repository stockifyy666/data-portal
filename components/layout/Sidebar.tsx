'use client'

import Link          from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard, TrendingUp, BookMarked,
  SlidersHorizontal, Settings, LogOut, User,
  Grid2x2, Sun, Moon, X, Calculator, BookOpen, BarChart2, PanelTopOpen,
  Newspaper, Globe, ArrowUpDown, Activity, MessageSquareText, Megaphone, Briefcase,
  ChevronDown,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTheme }     from '@/components/providers/ThemeProvider'
import logo from "../../public/images/logo.svg"
import { SHOW_USER_SETTINGS, SHOW_PORTFOLIO } from '@/lib/features'
import Image from 'next/image'
import { EASE, FOCUS } from '@/lib/ui/editorial'

type NavItem = { icon: React.ElementType; label: string; href: string; badge?: string; children?: { label: string; href: string; icon: React.ElementType; match?: string[] }[] }

const NAV_ITEMS: NavItem[] = [
  { icon: LayoutDashboard,   label: 'Dashboard',       href: '/dashboard'  },
  { icon: Globe,             label: 'Macro',            href: '/macro'      },
  { icon: TrendingUp,        label: 'Stocks',           href: '/stocks'     },
  { icon: BookMarked,        label: 'Watchlist',        href: '/watchlist'  },
  // Portfolio: switch in lib/features.ts (SHOW_PORTFOLIO). Remove the badge once it's not new any more.
  ...(SHOW_PORTFOLIO ? [{ icon: Briefcase, label: 'Portfolio', href: '/portfolio', badge: 'New' }] : []),
  { icon: Activity,          label: 'Indices',           href: '/indices'    },
  { icon: Grid2x2,           label: 'Heatmap',          href: '/heatmap'    },
  { icon: SlidersHorizontal, label: 'Screener',         href: '/screener'   },
  // { icon: ArrowUpDown,       label: 'FIPI / LIPI',      href: '/fipi'       },
  // { icon: Calculator,        label: 'Tools',            href: '/tools'      },
  // { icon: BookOpen,          label: 'Reports',          href: '/reports'    },
  { icon: Newspaper,         label: 'News',             href: '/news'       },
  { icon: Megaphone,         label: 'Announcements',    href: '/announcements' },
  { icon: MessageSquareText, label: 'Feedback',         href: '/feedback'   },
  // { icon: BarChart2,         label: 'Technical Chart',  href: '/chart'      },
  // { icon: PanelTopOpen,      label: 'Multi Chart',      href: '/multichart' },
]

function StockifyySVGLogo() {
  return (
    <Image src={logo} alt='Stockifyy' width={170} height={60} priority style={{ width: 170, height: 'auto', objectFit: 'contain' }} />
  )
}

export default function Sidebar({ onClose, noHeader, collapsed = false }: { onClose?: () => void; noHeader?: boolean; collapsed?: boolean }) {
  const pathname = usePathname()
  const router   = useRouter()
  const supabase = createClient()
  const { theme, toggle } = useTheme()
  // Knowledge Base dropdown: opens on click, and stays open while you are on one of its pages
  const inKb = pathname === '/knowledge' || pathname.startsWith('/knowledge/')
  const [kbOpen, setKbOpen] = useState(inKb)
  useEffect(() => { if (inKb) setKbOpen(true) }, [inKb])

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  // Shared row styles: 36px rows, one icon column, active = a surface step with a gold icon
  const ROW   = `flex items-center h-9 px-3 rounded-lg text-[14px] whitespace-nowrap transition-[gap,background-color,color] duration-150 ${EASE} ${FOCUS}`
  const IDLE  = 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
  const ON    = 'bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium shadow-[inset_0_0_0_1px_var(--bg-border)]'
  const ICON  = (on: boolean) => `shrink-0 ${on ? 'text-[#986300] dark:text-[#FEA500]' : ''}`
  const LABEL = `overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-[180ms] ${EASE} ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[160px] opacity-100'}`

  return (
    <aside
      className={`flex flex-col h-full shrink-0 border-r overflow-hidden transition-[width] duration-[180ms] ${EASE} ${collapsed ? 'w-16' : 'w-56'}`}
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor:     'var(--bg-border)',
      }}
    >
      {/* Logo — shown only when not controlled by parent layout */}
      {!noHeader && (
        <div className="px-4 py-2 border-b flex items-center justify-between" style={{ borderColor: 'var(--bg-border)' }}>
          <Link href="/dashboard" className={`flex items-center rounded ${FOCUS}`} onClick={onClose}>
            <StockifyySVGLogo />
          </Link>
          {onClose && (
            <button onClick={onClose} aria-label="Close menu"
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg md:hidden text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] ${FOCUS}`}>
              <X size={18} strokeWidth={1.5} />
            </button>
          )}
        </div>
      )}

      {/* Nav */}
      <nav className="hide-scrollbar flex-1 overflow-y-auto py-3 px-3 space-y-0.5" aria-label="Main">
        {NAV_ITEMS.map(item => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/')

          if (item.children) {
            // Collapsed rail: the icon opens the hub page. Expanded: toggles the list below.
            if (collapsed) return (
              <Link key={item.href} href={item.href} onClick={onClose} title={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`${ROW} gap-0 ${isActive ? ON : IDLE}`}>
                <item.icon size={18} strokeWidth={1.5} className={ICON(isActive)} />
              </Link>
            )
            return (
              <div key={item.href}>
                <button type="button" onClick={() => setKbOpen(o => !o)} aria-expanded={kbOpen}
                  className={`${ROW} w-full gap-3 ${isActive && !kbOpen ? ON : isActive ? 'text-[var(--text-primary)] font-medium hover:bg-[var(--bg-hover)]' : IDLE}`}>
                  <item.icon size={18} strokeWidth={1.5} className={ICON(isActive)} />
                  <span className="flex-1 text-left">{item.label}</span>
                  <ChevronDown size={16} strokeWidth={1.5} className={`shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ${EASE} ${kbOpen ? 'rotate-180' : ''}`} />
                </button>
                <div className={`grid transition-[grid-template-rows] duration-200 ${EASE}`} style={{ gridTemplateRows: kbOpen ? '1fr' : '0fr' }}>
                  <div className="overflow-hidden">
                    <div className="ml-[21px] pl-2 my-1 border-l border-[var(--bg-border)] space-y-0.5">
                      {[{ label: 'Overview', href: item.href, icon: item.icon, match: undefined as string[] | undefined }, ...item.children].map(c => {
                        const on = c.match ? c.match.some(h => pathname === h || pathname.startsWith(h + '/')) : pathname === c.href
                        return (
                          <Link key={c.href} href={c.href} onClick={onClose} aria-current={on ? 'page' : undefined}
                            className={`flex items-center gap-2 h-8 px-2.5 rounded-lg text-[13px] transition-colors duration-150 ${EASE} ${FOCUS} ${on ? ON : IDLE}`}>
                            <c.icon size={16} strokeWidth={1.5} className={ICON(on)} />
                            <span className="truncate">{c.label}</span>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              title={collapsed ? (item.badge ? `${item.label} (${item.badge})` : item.label) : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={`${ROW} ${collapsed ? 'gap-0' : 'gap-3'} ${isActive ? ON : IDLE}`}
            >
              <span className="relative shrink-0 flex">
                <item.icon size={18} strokeWidth={1.5} className={ICON(isActive)} />
                {/* Collapsed rail: a small gold dot stands in for the badge */}
                {item.badge && collapsed && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#FEA500]" aria-hidden="true" />}
              </span>
              <span className={`${LABEL} ${item.badge ? 'flex-1 flex items-center gap-2' : ''}`}>
                {item.label}
                {item.badge && (
                  <span className="ml-auto h-[18px] px-1.5 inline-flex items-center rounded-md text-[11px] font-medium leading-none text-[#986300] dark:text-[#FEA500] bg-[rgba(254,165,0,0.12)]">
                    {item.badge}
                  </span>
                )}
              </span>
            </Link>
          )
        })}
      </nav>

      {/* Bottom section */}
      <div className="px-3 py-3 space-y-0.5 border-t" style={{ borderColor: 'var(--bg-border)' }}>

        <button
          onClick={toggle}
          title={collapsed ? (theme === 'dark' ? 'Light mode' : 'Dark mode') : undefined}
          className={`${ROW} w-full text-left ${IDLE} ${collapsed ? 'gap-0' : 'gap-3'}`}
        >
          {theme === 'dark'
            ? <Sun  size={18} strokeWidth={1.5} className="shrink-0" />
            : <Moon size={18} strokeWidth={1.5} className="shrink-0" />
          }
          <span className={LABEL}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>

        {SHOW_USER_SETTINGS && <Link
          href="/settings"
          title={collapsed ? 'Settings' : undefined}
          className={`${ROW} ${collapsed ? 'gap-0' : 'gap-3'} ${pathname.startsWith('/settings') ? ON : IDLE}`}
        >
          <Settings size={18} strokeWidth={1.5} className={ICON(pathname.startsWith('/settings'))} />
          <span className={LABEL}>Settings</span>
        </Link>}

        <button
          type="button"
          onClick={handleLogout}
          title="Sign out"
          className={`${ROW} w-full text-left ${IDLE} ${collapsed ? 'gap-0' : 'gap-3'}`}
        >
          <span className="w-[18px] h-[18px] rounded-full grid place-items-center shrink-0 border border-[var(--bg-border)] bg-[var(--bg-hover)]">
            <User size={12} strokeWidth={1.5} className="block" />
          </span>
          <span className={`flex-1 flex items-center gap-2 ${LABEL}`}>
            <span className="flex-1 truncate">Sign out</span>
            <LogOut size={16} strokeWidth={1.5} className="shrink-0" />
          </span>
        </button>
      </div>
    </aside>
  )
}

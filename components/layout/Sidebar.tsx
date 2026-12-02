'use client'

import Link          from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard, TrendingUp, BookMarked,
  SlidersHorizontal, Settings, LogOut, User,
  Grid2x2, Sun, Moon, X, Calculator, BookOpen, BarChart2, PanelTopOpen,
  Newspaper, Globe, ArrowUpDown, Activity, MessageSquareText, Megaphone,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useTheme }     from '@/components/providers/ThemeProvider'
import logo from "../../public/images/logo.svg"
import { SHOW_USER_SETTINGS } from '@/lib/features'
import Image from 'next/image'

const NAV_ITEMS = [
  { icon: LayoutDashboard,   label: 'Dashboard',       href: '/dashboard'  },
  { icon: Globe,             label: 'Macro Dashboard',  href: '/macro'      },
  { icon: TrendingUp,        label: 'Stocks',           href: '/stocks'     },
  { icon: BookMarked,        label: 'Watchlist',        href: '/watchlist'  },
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

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <aside
      className={`flex flex-col h-full shrink-0 border-r overflow-hidden transition-[width] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${collapsed ? 'w-16' : 'w-56'}`}
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor:     'var(--bg-border)',
      }}
    >
      {/* Logo — shown only when not controlled by parent layout */}
      {!noHeader && (
        <div className="px-4 py-2 border-b flex items-center justify-between" style={{ borderColor: 'var(--bg-border)' }}>
          <Link href="/dashboard" className="flex items-center" onClick={onClose}>
            <StockifyySVGLogo />
          </Link>
          {onClose && (
            <button onClick={onClose} className="p-1 rounded md:hidden" style={{ color: 'var(--text-muted)' }}>
              <X size={18} />
            </button>
          )}
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-0.5">
        {NAV_ITEMS.map(item => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              title={collapsed ? item.label : undefined}
              className={`
                flex items-center px-3.5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-[gap] duration-[180ms] ${collapsed ? 'gap-0' : 'gap-3'}
                transition-colors duration-150
                ${isActive ? 'text-white' : 'hover:bg-[var(--bg-hover)]'}
              `}
              style={isActive ? {
                background: 'linear-gradient(135deg, #FEA500, #986300)',
                color: 'white',
              } : {
                color: 'var(--text-secondary)',
              }}
            >
              <item.icon size={18} className="shrink-0" />
              <span className={`overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[160px] opacity-100'}`}>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Bottom section */}
      <div className="px-2 pb-2 space-y-0.5 border-t pt-2" style={{ borderColor: 'var(--bg-border)' }}>

        <button
          onClick={toggle}
          title={collapsed ? (theme === 'dark' ? 'Light Mode' : 'Dark Mode') : undefined}
          className={`flex items-center px-3.5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap
                     transition-[gap,background-color] duration-[180ms] w-full text-left
                     hover:bg-[var(--bg-hover)] ${collapsed ? 'gap-0' : 'gap-3'}`}
          style={{ color: 'var(--text-secondary)' }}
        >
          {theme === 'dark'
            ? <Sun  size={16} className="shrink-0 text-amber-400" />
            : <Moon size={16} className="shrink-0" />
          }
          <span className={`overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[160px] opacity-100'}`}>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>

        {SHOW_USER_SETTINGS && <Link
          href="/settings"
          className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
                      transition-colors duration-150
                      ${pathname.startsWith('/settings') ? 'bg-[var(--bg-hover)]' : 'hover:bg-[var(--bg-hover)]'}`}
          style={{ color: 'var(--text-secondary)' }}
        >
          <Settings size={16} className="shrink-0" />
          Settings
        </Link>}

        <div
          className={`flex items-center px-3 py-2.5 rounded-lg cursor-pointer
                     hover:bg-[var(--bg-hover)] transition-[gap,background-color] duration-[180ms] ${collapsed ? 'gap-0' : 'gap-3'}`}
          onClick={handleLogout}
          title="Sign out"
          style={{ color: 'var(--text-secondary)' }}
        >
          <div
            className="w-6 h-6 rounded-full grid place-items-center shrink-0 leading-none"
            style={{ background: 'linear-gradient(135deg, #FEA500, #986300)' }}
          >
            <User size={13} strokeWidth={2.25} className="block text-white" />
          </div>
          <span className={`flex-1 flex items-center gap-2 text-sm font-medium overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[160px] opacity-100'}`}>
            <span className="flex-1 truncate">Logout</span>
            <LogOut size={14} className="shrink-0" />
          </span>
        </div>
      </div>
    </aside>
  )
}

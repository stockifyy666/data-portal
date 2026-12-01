'use client'

// Styled dropdown used across the portal instead of the native <select>:
// orange focus ring, glass menu, check mark on the selected option.

import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Check, type LucideIcon } from 'lucide-react'

export type DropdownOption = { value: string; label: string }

export default function SelectDropdown({ value, onChange, options, icon: Icon, size = 'md', className = '', ariaLabel = 'Select' }: {
  value: string
  onChange: (v: string) => void
  options: readonly DropdownOption[]
  icon?: LucideIcon
  size?: 'sm' | 'md'
  className?: string
  ariaLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = options.find(o => o.value === value)
  const sm = size === 'sm'

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent | TouchEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('touchstart', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('touchstart', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className={`relative min-w-0 ${className}`}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel}
        className={`w-full flex items-center justify-between gap-2 font-semibold transition-all ${sm ? 'rounded-lg pl-2.5 pr-2.5 py-1.5 text-xs' : 'rounded-xl pl-3.5 pr-3 py-2 text-sm'}`}
        style={{
          background: open ? '#FEA50012' : (sm ? 'var(--bg-hover)' : 'var(--bg-card)'),
          border: `1px solid ${open ? '#FEA500' : 'var(--bg-border)'}`,
          boxShadow: open ? '0 0 0 3px #FEA50022' : 'none',
          color: 'var(--text-primary)',
        }}>
        <span className="flex items-center gap-2 min-w-0">
          {Icon && <Icon size={sm ? 13 : 15} className="shrink-0" style={{ color: '#FEA500' }} />}
          <span className="truncate">{current?.label ?? 'Select'}</span>
        </span>
        <ChevronDown size={sm ? 13 : 15} className="shrink-0 transition-transform duration-200" style={{ color: '#FEA500', transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>

      {open && (
        <ul role="listbox" className="absolute left-0 right-0 mt-1.5 z-50 max-h-72 overflow-y-auto rounded-xl p-1 shadow-2xl min-w-[160px]"
          style={{ background: 'linear-gradient(160deg, color-mix(in srgb, var(--bg-card) 55%, rgba(255,255,255,0.10)), color-mix(in srgb, var(--bg-card) 40%, transparent))', backdropFilter: 'blur(28px) saturate(180%)', WebkitBackdropFilter: 'blur(28px) saturate(180%)', border: '1px solid rgba(255,255,255,0.14)', boxShadow: '0 20px 50px -12px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.12)' }}>
          {options.map(o => {
            const on = o.value === value
            return (
              <li key={o.value} role="option" aria-selected={on}>
                <button type="button" onClick={() => { onChange(o.value); setOpen(false) }}
                  className={`w-full flex items-center justify-between gap-2 px-3 rounded-lg text-left transition-colors hover:bg-[var(--bg-hover)] ${sm ? 'py-1.5 text-xs' : 'py-2 text-sm'}`}
                  style={{ color: on ? '#FEA500' : 'var(--text-primary)', fontWeight: on ? 700 : 500, background: on ? '#FEA50014' : undefined }}>
                  <span className="truncate">{o.label}</span>
                  {on && <Check size={14} className="shrink-0" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

'use client'

// Small shared pieces: form field, preview row, before→after value, chart card, P&L text
import { useRef, forwardRef } from 'react'
import { ArrowRight, ChevronUp, ChevronDown, CalendarDays } from 'lucide-react'
import { serif, PANEL } from '@/lib/ui/editorial'

export type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: React.ReactNode; suffix?: string; aside?: React.ReactNode }

// Theme input: soft field, gold border + ring on focus
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, hint, suffix, aside, ...props }, ref) {
  const own = useRef<HTMLInputElement | null>(null)
  const setRefs = (el: HTMLInputElement | null) => {
    own.current = el
    if (typeof ref === 'function') ref(el); else if (ref) ref.current = el
  }
  const isNum  = props.type === 'number'
  const isDate = props.type === 'date'

  // Custom stepper: change the value the way the arrow keys do, then tell React about it
  const step = (dir: 1 | -1) => {
    const el = own.current
    if (!el) return
    if (el.value === '') el.value = String(el.min || 0)
    else if (dir > 0) el.stepUp(); else el.stepDown()
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.focus()
  }
  const pr = isNum ? (suffix ? 'pr-[68px]' : 'pr-11') : isDate ? 'pr-10' : suffix ? 'pr-9' : ''

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5 h-[22px]">
        <label className="block text-[13px]" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </label>
        {aside}
      </div>
      <div className="relative group/field">
        <input ref={setRefs} {...props}
          onClick={e => { if (isDate) { try { (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.() } catch {} } props.onClick?.(e) }}
          className={`w-full px-3 py-2.5 ${pr} text-sm rounded-xl outline-none tabular-nums transition-colors duration-150 border focus:border-[#986300] dark:focus:border-[#FEA500]
            [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none
            [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0
            [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:cursor-pointer
            ${isDate ? 'cursor-pointer' : ''}`}
          style={{ background: 'var(--bg-hover)', borderColor: 'var(--bg-border)', color: 'var(--text-primary)', colorScheme: 'light dark' }} />

        {suffix && (
          <span className={`absolute ${isNum ? 'right-11' : 'right-3'} top-1/2 -translate-y-1/2 text-[13px] pointer-events-none`} style={{ color: 'var(--text-secondary)' }}>{suffix}</span>
        )}

        {/* Number: up / down stepper */}
        {isNum && (
          <span className="absolute right-1.5 top-1/2 -translate-y-1/2 flex flex-col overflow-hidden rounded-md"
            style={{ border: '1px solid var(--bg-border)', background: 'var(--bg-card)' }}>
            {([1, -1] as const).map(d => (
              <button key={d} type="button" tabIndex={-1} aria-label={d > 0 ? 'Increase' : 'Decrease'}
                onMouseDown={e => e.preventDefault()} onClick={() => step(d)}
                className="flex items-center justify-center w-7 h-[15px] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                style={{ color: 'var(--text-secondary)', borderTop: d < 0 ? '1px solid var(--bg-border)' : undefined }}>
                {d > 0 ? <ChevronUp size={12} strokeWidth={1.5} /> : <ChevronDown size={12} strokeWidth={1.5} />}
              </button>
            ))}
          </span>
        )}

        {/* Date: gold calendar chip (the whole field opens the picker) */}
        {isDate && (
          <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center w-7 h-7 rounded-md text-[var(--text-secondary)] group-hover/field:text-[var(--text-primary)] transition-colors">
            <CalendarDays size={16} strokeWidth={1.5} />
          </span>
        )}
      </div>
      {hint && <p className="text-[12px] mt-1" style={{ color: 'var(--text-secondary)' }}>{hint}</p>}
    </div>
  )
})

// One line of a preview box
export function Row({ label, value, color, strong }: { label: React.ReactNode; value: React.ReactNode; color?: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'pt-1.5' : ''}`} style={strong ? { borderTop: '1px solid var(--bg-border)' } : undefined}>
      <span className={strong ? 'font-medium' : ''} style={{ color: strong ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{label}</span>
      <span className={`tabular-nums ${strong ? 'font-medium' : ''}`} style={{ color: color ?? 'var(--text-primary)' }}>{value}</span>
    </div>
  )
}

// Before → after value used in the split preview
export function Change({ from, to }: { from: string; to: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span style={{ color: 'var(--text-secondary)' }}>{from}</span>
      <ArrowRight size={12} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} />
      <span className="font-medium text-[var(--text-primary)]">{to}</span>
    </span>
  )
}

export function ChartCard({ title, sub, children }: {
  title: string; sub: string; icon?: React.ElementType; accent?: string; children: React.ReactNode
}) {
  return (
    <section className={`${PANEL} min-w-0 overflow-hidden flex flex-col`}>
      <header className="px-5 pt-5 pb-4 sm:px-6 border-b border-[var(--bg-border)]">
        <h2 className={`${serif.className} text-[22px] leading-tight font-normal truncate text-[var(--text-primary)]`}>{title}</h2>
        <p className="text-[13px] mt-1 truncate text-[var(--text-secondary)]">{sub}</p>
      </header>
      <div className="p-4 sm:p-5 flex-1">{children}</div>
    </section>
  )
}

export function Pill({ up, children }: { up: boolean; children: React.ReactNode }) {
  return (
    <span className="text-[12px] tabular-nums whitespace-nowrap" style={{ color: up ? '#16a34a' : '#dc2626' }}>
      {children}
    </span>
  )
}

// Short figure with the full amount in a small card on hover or keyboard focus
export function FullAmount({ label, full, children }: { label: string; full: string; children: React.ReactNode }) {
  return (
    <span tabIndex={0} aria-label={`${label}: ${full}`}
      className="relative inline-block max-w-full cursor-default rounded outline-none group/amt focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEA500]">
      {children}
      <span role="tooltip"
        className="pointer-events-none absolute left-0 top-full mt-2 z-30 whitespace-nowrap rounded-lg px-3 py-2
          border border-[var(--bg-border)] bg-[var(--bg-card)] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.25)]
          opacity-0 translate-y-[-4px] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]
          group-hover/amt:opacity-100 group-hover/amt:translate-y-0 group-focus-visible/amt:opacity-100 group-focus-visible/amt:translate-y-0">
        <span className="block text-[12px] font-normal text-[var(--text-secondary)]">{label}</span>
        <span className="block text-[14px] font-medium tabular-nums text-[var(--text-primary)] mt-0.5">{full}</span>
      </span>
    </span>
  )
}

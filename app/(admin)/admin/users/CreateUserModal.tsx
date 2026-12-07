'use client'

import { useEffect, useState } from 'react'
import { createPortal }        from 'react-dom'
import { useRouter }           from 'next/navigation'
import { X, UserPlus, Loader2, Eye, EyeOff } from 'lucide-react'
import { serif, FOCUS, PANEL, RAISED } from '@/lib/ui/editorial'

const ROLE_INFO: Record<string, { label: string; text: string }> = {
  user:       { label: 'User',       text: 'Standard access to the market portal' },
  admin:      { label: 'Admin',      text: 'Manage users and view API usage' },
  superadmin: { label: 'Superadmin', text: 'Full control, including other admins' },
}

const EMPTY = { email: '', password: '', full_name: '', role: 'user' }

// Random password with upper, lower, digits and a symbol (crypto-strength)
function generatePassword(len = 14) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%&*?']
  const all = sets.join('')
  const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n
  const chars = sets.map(s => s[rnd(s.length)])
  while (chars.length < len) chars.push(all[rnd(all.length)])
  for (let i = chars.length - 1; i > 0; i--) { const j = rnd(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]] }
  return chars.join('')
}

function strengthOf(pw: string) {
  if (!pw) return 0
  let s = pw.length >= 8 ? 1 : 0
  if (pw.length >= 12) s++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++
  return Math.max(1, s)
}
const STRENGTH = ['', 'Weak', 'Fair', 'Good', 'Strong']
const STRENGTH_COLOR = ['', '#dc2626', '#b7791f', '#16a34a', '#16a34a']

export default function CreateUserModal({ viewerRole }: { viewerRole: string }) {
  const [open, setOpen]       = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')
  const [showPw, setShowPw]   = useState(false)
  const [form, setForm]       = useState(EMPTY)
  const router                = useRouter()

  const roles = viewerRole === 'superadmin' ? ['user', 'admin', 'superadmin'] : ['user', 'admin']
  const strength = strengthOf(form.password)

  function close() {
    if (loading) return
    setOpen(false); setError(''); setShowPw(false); setForm(EMPTY)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loading])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res  = await fetch('/api/admin/users/create', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Failed to create user'); return }
      setOpen(false); setForm(EMPTY); setShowPw(false)
      router.refresh()
    } catch {
      setError('Network error, please try again')
    } finally {
      setLoading(false)
    }
  }

  const field = `w-full h-10 rounded-lg px-3 text-[14px] outline-none bg-[var(--bg-hover)] border border-[var(--bg-border)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#FEA500] transition-colors duration-150`
  const label = 'block text-[13px] mb-1.5 text-[var(--text-secondary)]'

  return (
    <>
      <button onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-2 h-10 px-4 rounded-lg text-[14px] font-medium bg-[#FEA500] text-[#1f1300] hover:bg-[#f09c00] transition-colors duration-150 ${FOCUS}`}>
        <UserPlus size={16} strokeWidth={1.5} /> Create user
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-start justify-center p-4 pt-[6vh] sm:pt-[8vh] bg-black/50"
          onClick={e => { if (e.target === e.currentTarget) close() }}
          role="dialog" aria-modal="true" aria-labelledby="create-user-title">
          <div className={`${PANEL} w-full max-w-[480px] overflow-hidden max-h-[86dvh] flex flex-col`}>

            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-[var(--bg-border)]">
              <div>
                <h2 id="create-user-title" className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Create user</h2>
                <p className="text-[13px] mt-0.5 text-[var(--text-secondary)]">The account can sign in straight away</p>
              </div>
              <button onClick={close} aria-label="Close"
                className={`w-8 h-8 -mr-1 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] ${FOCUS}`}>
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
              <div className="px-6 py-5 space-y-4 overflow-y-auto">
                {/* Name */}
                <div>
                  <label htmlFor="cu-name" className={label}>Full name</label>
                  <input id="cu-name" className={field} placeholder="Ali Khan" autoComplete="off"
                    value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
                </div>

                {/* Email */}
                <div>
                  <label htmlFor="cu-email" className={label}>Email address</label>
                  <input id="cu-email" className={field} type="email" required autoComplete="off"
                    placeholder="user@example.com"
                    value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                </div>

                {/* Password */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="cu-pw" className="text-[13px] text-[var(--text-secondary)]">Password</label>
                    <button type="button" onClick={() => { setForm(f => ({ ...f, password: generatePassword() })); setShowPw(true) }}
                      className={`text-[13px] rounded text-[#986300] dark:text-[#FEA500] hover:underline underline-offset-4 ${FOCUS}`}>
                      Generate
                    </button>
                  </div>
                  <div className="relative">
                    <input id="cu-pw" className={`${field} pr-11 font-mono`}
                      type={showPw ? 'text' : 'password'} required minLength={6} autoComplete="new-password"
                      placeholder="At least 6 characters"
                      value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
                    <button type="button" onClick={() => setShowPw(p => !p)} aria-label={showPw ? 'Hide password' : 'Show password'}
                      className={`absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] ${FOCUS}`}>
                      {showPw ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                    </button>
                  </div>
                  {form.password && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex gap-1 flex-1">
                        {[1, 2, 3, 4].map(i => (
                          <span key={i} className="h-1 flex-1 rounded-full"
                            style={{ background: i <= strength ? STRENGTH_COLOR[strength] : 'var(--bg-border)' }} />
                        ))}
                      </div>
                      <span className="text-[12px] w-12 text-right" style={{ color: STRENGTH_COLOR[strength] }}>{STRENGTH[strength]}</span>
                    </div>
                  )}
                  <p className="text-[12px] mt-1.5 text-[var(--text-muted)]">Share it with the user securely. They can change it after signing in</p>
                </div>

                {/* Role */}
                <div>
                  <p className={label}>Role</p>
                  <div className={`grid gap-2 ${roles.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`} role="radiogroup" aria-label="Role">
                    {roles.map(r => {
                      const info = ROLE_INFO[r]
                      const on = form.role === r
                      return (
                        <button key={r} type="button" role="radio" aria-checked={on}
                          onClick={() => setForm(f => ({ ...f, role: r }))}
                          className={`text-left rounded-xl p-3 border transition-colors duration-150 ${FOCUS} ${on
                            ? `bg-[var(--bg-card)] border-[#FEA500] ${RAISED}`
                            : 'bg-[var(--bg-hover)] border-[var(--bg-border)] hover:border-[var(--text-muted)]'}`}>
                          <p className="flex items-center gap-2 text-[14px] font-medium text-[var(--text-primary)]">
                            <span className={`w-2 h-2 rounded-full ${on ? 'bg-[#FEA500]' : 'bg-[var(--bg-border)]'}`} aria-hidden />
                            {info.label}
                          </p>
                          <p className="text-[12px] leading-snug mt-1 text-[var(--text-secondary)]">{info.text}</p>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-[13px] rounded-lg px-3 py-2 text-[#dc2626] bg-[#dc2626]/5 border border-[#dc2626]/25">
                    {error}
                  </p>
                )}
              </div>

              {/* Footer */}
              <div className="flex justify-end gap-2 px-6 py-4 border-t border-[var(--bg-border)]">
                <button type="button" onClick={close} disabled={loading}
                  className={`h-10 px-4 rounded-lg text-[14px] border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}>
                  Cancel
                </button>
                <button type="submit" disabled={loading}
                  className={`h-10 px-4 rounded-lg text-[14px] font-medium inline-flex items-center justify-center gap-2 bg-[#FEA500] text-[#1f1300] hover:bg-[#f09c00] transition-colors duration-150 disabled:opacity-70 disabled:cursor-wait ${FOCUS}`}>
                  {loading ? <><Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> Creating</> : 'Create user'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}

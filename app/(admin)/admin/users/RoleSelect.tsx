'use client'

import { useState, useTransition } from 'react'
import { useRouter }               from 'next/navigation'
import toast                       from 'react-hot-toast'

const ROLES = ['user', 'admin', 'superadmin'] as const

export default function RoleSelect({ userId, currentRole, viewerRole, viewerId }: {
  userId:      string
  currentRole: string
  viewerRole:  string
  viewerId?:   string
}) {
  const [role, setRole]  = useState(currentRole)
  const [pending, start] = useTransition()
  const router           = useRouter()

  const allowed = viewerRole === 'superadmin' ? ROLES : ROLES.filter(r => r !== 'superadmin')

  async function handleChange(newRole: string) {
    if (newRole === role) return
    start(async () => {
      const res = await fetch('/api/admin/users/role', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role: newRole }),
      })
      if (res.ok) { setRole(newRole); router.refresh(); toast.success(`Role changed to ${newRole}`) }
      else {
        const j = await res.json().catch(() => ({}))
        toast.error(j.error ?? 'Could not change role')
      }
    })
  }

  const tone = role === 'superadmin' ? 'text-[#986300] dark:text-[#FEA500]' : 'text-[var(--text-primary)]'

  // Locked: an admin looking at a superadmin, or anyone looking at their own row
  const locked = (currentRole === 'superadmin' && viewerRole !== 'superadmin') || userId === viewerId
  if (locked) {
    return (
      <span className={`inline-block capitalize text-[13px] px-1 ${tone}`}
        title={userId === viewerId ? 'You cannot change your own role' : 'Only a superadmin can change this role'}>
        {role}
      </span>
    )
  }

  return (
    <select
      value={role}
      onChange={e => handleChange(e.target.value)}
      disabled={pending}
      aria-label="User role"
      className={`capitalize h-8 pl-2.5 pr-7 rounded-lg text-[13px] bg-[var(--bg-card)] border border-[var(--bg-border)] hover:bg-[var(--bg-hover)] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEA500] transition-colors duration-150 ${tone} ${pending ? 'opacity-60 cursor-wait' : 'cursor-pointer'}`}
    >
      {allowed.map(r => (
        <option key={r} value={r} className="bg-[var(--bg-card)] text-[var(--text-primary)]">{r}</option>
      ))}
    </select>
  )
}

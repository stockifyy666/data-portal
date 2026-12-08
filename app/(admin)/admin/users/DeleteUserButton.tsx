'use client'

import { useState } from 'react'
import { Trash2, X } from 'lucide-react'
import { serif, FOCUS, PANEL } from '@/lib/ui/editorial'
import { useRouter } from 'next/navigation'

type Props = {
  userId:     string
  userEmail:  string
  viewerRole: string
  targetRole: string
  viewerId:   string
}

export default function DeleteUserButton({ userId, userEmail, viewerRole, targetRole, viewerId }: Props) {
  const [open,    setOpen]    = useState(false)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState('')
  const router = useRouter()

  // Can't delete yourself or a superadmin unless you are superadmin
  if (userId === viewerId) return null
  if (targetRole === 'superadmin' && viewerRole !== 'superadmin') return null

  async function handleDelete() {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/admin/users/delete', {
        method:  'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ userId }),
      })
      const json = await res.json()
      if (!res.ok) { setError(json.error ?? 'Failed to delete'); setLoading(false); return }
      setOpen(false)
      router.refresh()
    } catch {
      setError('Network error')
      setLoading(false)
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} title="Delete user" aria-label={`Delete ${userEmail}`}
        className={`w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[#dc2626] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}>
        <Trash2 size={16} strokeWidth={1.5} />
      </button>

      {/* Confirmation modal */}
      {open && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50"
          onClick={() => !loading && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby={`del-${userId}`}
            onClick={e => e.stopPropagation()}
            className={`${PANEL} w-full max-w-md p-6 flex flex-col gap-5 text-left`}>
            <div className="flex items-start justify-between gap-3">
              <h2 id={`del-${userId}`} className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Delete User</h2>
              <button onClick={() => setOpen(false)} aria-label="Close"
                className={`w-8 h-8 -mr-1 -mt-1 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] ${FOCUS}`}>
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <div className="text-[14px] leading-relaxed text-[var(--text-secondary)] whitespace-normal">
              <p>Permanently delete <span className="font-medium text-[var(--text-primary)]">{userEmail}</span>?</p>
              <p className="mt-3">Their data and watchlists are removed. <span className="text-[#dc2626]">This cannot be undone.</span></p>
            </div>

            {error && (
              <p className="text-[13px] text-[#dc2626] rounded-lg border border-[#dc2626]/25 bg-[#dc2626]/5 px-3 py-2">{error}</p>
            )}

            <div className="flex gap-2 justify-end">
              <button onClick={() => setOpen(false)} disabled={loading}
                className={`h-9 px-4 rounded-lg text-[14px] border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}>
                Cancel
              </button>
              <button onClick={handleDelete} disabled={loading}
                className={`h-9 px-4 rounded-lg text-[14px] font-medium bg-[#dc2626] text-white hover:bg-[#b91c1c] transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed ${FOCUS}`}>
                {loading ? 'Deleting' : 'Delete user'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

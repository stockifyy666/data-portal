'use client'

// Admin: "Reset portfolio" on a user's detail page. Wipes their holdings, records and cash.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { RotateCcw } from 'lucide-react'
import { FOCUS } from '@/lib/ui/editorial'
import ResetPortfolioDialog from '@/components/portfolio/ResetPortfolioDialog'

export default function ResetPortfolioButton({ userId, userEmail }: { userId: string; userEmail: string }) {
  const [open, setOpen] = useState(false)
  const router = useRouter()

  async function reset() {
    const res = await fetch('/api/admin/users/portfolio-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(json.error ?? 'Could not reset the portfolio')
    setOpen(false)
    router.refresh()
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className={`h-9 px-4 inline-flex items-center gap-2 rounded-lg text-[14px] border border-[var(--bg-border)] text-[var(--text-primary)] hover:text-[#dc2626] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}>
        <RotateCcw size={16} strokeWidth={1.5} /> Reset portfolio
      </button>
      <ResetPortfolioDialog open={open} onClose={() => setOpen(false)} onConfirm={reset} owner={userEmail} />
    </>
  )
}

'use client'

// Shared pager: "1–50 of 312"  ‹ Prev  1 … 4 5 6 … 7  Next ›
// Renders nothing when everything fits on one page.

export default function Pagination({ page, total, per, onPage, className = '' }: {
  page: number          // 0-based
  total: number
  per: number
  onPage: (p: number) => void
  className?: string
}) {
  const pages = Math.max(1, Math.ceil(total / per))
  if (total <= per) return null
  const cur = Math.min(page, pages - 1)
  const nums = Array.from({ length: pages }, (_, i) => i).filter(i => i === 0 || i === pages - 1 || Math.abs(i - cur) <= 1)
  const btn = 'px-2.5 py-1 rounded-md text-[12px] font-semibold border disabled:opacity-40'

  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-3 ${className}`} style={{ borderTop: '1px solid var(--bg-border)' }}>
      <p className="text-[12px] font-number" style={{ color: 'var(--text-secondary)' }}>
        {cur * per + 1}–{Math.min(total, cur * per + per)} of {total.toLocaleString('en-US')}
      </p>
      <div className="flex items-center gap-1">
        <button onClick={() => onPage(cur - 1)} disabled={cur === 0} className={btn}
          style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)' }}>‹ Prev</button>
        {nums.map((i, k) => (
          <span key={i} className="flex items-center gap-1">
            {k > 0 && i - nums[k - 1] > 1 && <span className="px-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>…</span>}
            <button onClick={() => onPage(i)} aria-current={i === cur}
              className="min-w-[30px] px-2 py-1 rounded-md text-[12px] font-bold font-number border"
              style={i === cur
                ? { background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff', borderColor: 'transparent' }
                : { borderColor: 'var(--bg-border)', color: 'var(--text-secondary)' }}>
              {i + 1}
            </button>
          </span>
        ))}
        <button onClick={() => onPage(cur + 1)} disabled={cur >= pages - 1} className={btn}
          style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)' }}>Next ›</button>
      </div>
    </div>
  )
}

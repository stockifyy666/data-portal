// Chips for stocks that need a warning: suspended (status 2) and/or PSX defaulters
// segment (type 5). A stock can be both — then both chips show. Nothing for normal stocks.
// short = single-letter chips (S / N) for dense lists; the page legend explains them.

const CHIPS = {
  S: { t: 'Suspended', c: '#64748b', tip: 'Trading in this stock is suspended by PSX.' },
  N: { t: 'Non-Compliant', c: '#dc2626', tip: 'Listed in the PSX non-compliant (defaulters) segment — the company has not met its listing obligations.' },
} as const

export default function StockStatusChip({ type, status, size = 'sm', short = false }: {
  type?: number; status?: number; size?: 'sm' | 'md'; short?: boolean
}) {
  const keys = ([status === 2 && 'S', type === 5 && 'N'].filter(Boolean)) as (keyof typeof CHIPS)[]
  if (!keys.length) return null
  return (
    <>
      {keys.map(k => {
        const chip = CHIPS[k]
        return (
          <span key={k} title={`${chip.t} — ${chip.tip}`} aria-label={chip.t}
            className={`inline-flex items-center shrink-0 rounded font-bold uppercase tracking-wide ${short ? 'w-4 h-4 justify-center text-[9.5px]' : size === 'md' ? 'px-2 py-0.5 text-[11px]' : 'px-1.5 py-px text-[9px]'}`}
            style={{ color: chip.c, background: `color-mix(in srgb, ${chip.c} 13%, transparent)`, border: `1px solid color-mix(in srgb, ${chip.c} 35%, transparent)` }}>
            {short ? k : chip.t}
          </span>
        )
      })}
    </>
  )
}

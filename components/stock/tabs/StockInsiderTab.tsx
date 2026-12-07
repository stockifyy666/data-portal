'use client'

// Insider transactions for one company. Data comes from /api/stock/[symbol]/insider,
// which reads the stored insider table (synced Mon–Fri 5 PM PKT) — no Capital Stake call.

import { useEffect, useMemo, useState } from 'react'
import { Inbox } from 'lucide-react'
import { SectionHeading, LoadingRows } from '../stock-detail-helpers'
import Pagination from '@/components/ui/Pagination'
import { FIG, PANEL, EASE, FOCUS } from '@/lib/ui/editorial'

const PER = 50

type Txn = {
  id: string; date: string; type: string; noticeDate: string
  name: string; role: string; price: number; shares: number; market: string
}
type Filter = 'all' | 'buy' | 'sell' | 'other'

const nf = new Intl.NumberFormat('en-US')
const pf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function fmtDate(s: string) {
  const d = new Date(s)
  return isNaN(d.getTime()) ? s : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
function fmtValue(v: number) {
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`
  return pf.format(v)
}
function typeLabel(t: string) {
  if (t === 'buy') return 'Buy'
  if (t === 'sell') return 'Sell'
  if (t === 'esos') return 'ESOS'
  return t.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || '—'
}

function TypeLabel({ type }: { type: string }) {
  const color = type === 'buy' ? '#16a34a' : type === 'sell' ? '#dc2626' : 'var(--text-secondary)'
  return <span className="text-[13px] whitespace-nowrap" style={{ color }}>{typeLabel(type)}</span>
}

export function StockInsiderTab({ symbol }: { symbol: string }) {
  const [rows,    setRows]    = useState<Txn[]>([])
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(false)
  const [filter,  setFilter]  = useState<Filter>('all')
  const [page,    setPage]    = useState(0)
  useEffect(() => { setPage(0) }, [filter, symbol])

  useEffect(() => {
    let alive = true
    setLoading(true)
    fetch(`/api/stock/${encodeURIComponent(symbol)}/insider`)
      .then(r => r.json())
      .then(j => { if (alive) { setRows(Array.isArray(j.data) ? j.data : []); setError(Boolean(j.error)) } })
      .catch(() => { if (alive) setError(true) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [symbol])

  const s = useMemo(() => {
    let buy = 0, sell = 0, nBuy = 0, nSell = 0, nOther = 0, otherSh = 0
    const people = new Set<string>()
    for (const r of rows) {
      people.add(r.name)
      const v = r.price * r.shares
      if (r.type === 'buy')       { buy += v;  nBuy++ }
      else if (r.type === 'sell') { sell += v; nSell++ }
      else                        { nOther++;  otherSh += r.shares }
    }
    return { buy, sell, nBuy, nSell, nOther, otherSh, people: people.size, net: buy - sell }
  }, [rows])

  const shown = useMemo(() => rows.filter(r =>
    filter === 'all'  ? true :
    filter === 'buy'  ? r.type === 'buy' :
    filter === 'sell' ? r.type === 'sell' :
    r.type !== 'buy' && r.type !== 'sell'), [rows, filter])

  const pageRows = shown.slice(page * PER, page * PER + PER)

  const signed = (v: number) => `${v >= 0 ? '+' : '−'}${fmtValue(Math.abs(v))}`

  const CARDS: { id: Filter; label: string; value: string; sub: string; tone?: string }[] = [
    { id: 'all',   label: 'All transactions', value: nf.format(rows.length),
      sub: `${s.people} insider${s.people === 1 ? '' : 's'} · net ${signed(s.net)} PKR` },
    { id: 'buy',   label: 'Bought', value: fmtValue(s.buy),  tone: s.buy  ? '#16a34a' : undefined,
      sub: `PKR · ${s.nBuy} buy${s.nBuy === 1 ? '' : 's'}` },
    { id: 'sell',  label: 'Sold',   value: fmtValue(s.sell), tone: s.sell ? '#dc2626' : undefined,
      sub: `PKR · ${s.nSell} sell${s.nSell === 1 ? '' : 's'}` },
    { id: 'other', label: 'Other',  value: nf.format(s.nOther),
      sub: `ESOS, gifts and transfers · ${fmtValue(s.otherSh)} shares` },
  ]

  const heading = (
    <>
      <SectionHeading>Insider transactions</SectionHeading>
      <p className="text-[13px] -mt-2 mb-6" style={{ color: 'var(--text-secondary)' }}>
        Filings by directors, executives and major holders. Updated every working day at 5 PM PKT
      </p>
    </>
  )

  if (loading) return <div className={`${PANEL} p-5 sm:p-6`}>{heading}<LoadingRows n={8} /></div>

  if (!rows.length) {
    return (
      <div className={`${PANEL} p-5 sm:p-6`}>
        {heading}
        <div className="py-10 text-center">
          <Inbox size={18} strokeWidth={1.5} className="mx-auto mb-3" style={{ color: 'var(--text-muted)' }} />
          <p className="text-[14px]" style={{ color: 'var(--text-primary)' }}>
            {error ? 'Insider data is not available right now' : `No insider transactions for ${symbol}`}
          </p>
          <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
            {error ? 'Try again in a moment' : 'No filings by directors or major holders on record'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      {heading}

      {/* Summary: each cell filters the table */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
        {CARDS.map(({ id, label, value, sub, tone }) => {
          const active = filter === id
          return (
            <button key={id} onClick={() => setFilter(active && id !== 'all' ? 'all' : id)} aria-pressed={active}
              className={`relative text-left p-4 min-w-0 transition-colors duration-150 ${EASE} ${FOCUS} focus-visible:-outline-offset-2 ${
                active ? 'bg-[var(--bg-hover)]' : 'bg-[var(--bg-card)] hover:bg-[var(--bg-hover)]'}`}>
              {active && <span className="absolute left-0 right-0 top-0 h-0.5 bg-[#FEA500]" aria-hidden />}
              <p className="text-[12px]" style={{ color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{label}</p>
              <p className={`${FIG} text-[28px] leading-tight mt-1 truncate`} style={{ color: tone ?? 'var(--text-primary)' }}>{value}</p>
              <p className="text-[12px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }} title={sub}>{sub}</p>
            </button>
          )
        })}
      </div>

      {/* Table */}
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="bg-[var(--bg-hover)] text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              <th className="pl-3 pr-1 py-2.5 font-normal text-right w-10 rounded-l-lg">#</th>
              {['Date', 'Insider', 'Type', 'Shares', 'Price', 'Value (PKR)', 'Market', 'Notice'].map((h, i) => (
                <th key={h} className={`px-3 py-2.5 font-normal whitespace-nowrap last:rounded-r-lg ${i >= 3 && i <= 5 ? 'text-right' : 'text-left'}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={9} className="px-3 py-12 text-center" style={{ color: 'var(--text-secondary)' }}>No transactions of this type</td></tr>
            ) : pageRows.map((r, i) => (
              <tr key={r.id} className="border-b border-[var(--bg-border)] transition-colors hover:bg-[var(--bg-hover)]">
                <td className="pl-3 pr-1 py-3 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>{page * PER + i + 1}</td>
                <td className="px-3 py-3 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtDate(r.date)}</td>
                <td className="px-3 py-3">
                  <div className="font-medium truncate max-w-[260px]" style={{ color: 'var(--text-primary)' }} title={r.name}>{r.name}</div>
                  <div className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{r.role}</div>
                </td>
                <td className="px-3 py-3"><TypeLabel type={r.type} /></td>
                <td className="px-3 py-3 text-right tabular-nums" style={{ color: 'var(--text-primary)' }}>{nf.format(r.shares)}</td>
                <td className="px-3 py-3 text-right tabular-nums" style={{ color: 'var(--text-primary)' }}>{r.price ? pf.format(r.price) : '—'}</td>
                <td className="px-3 py-3 text-right tabular-nums font-medium" style={{ color: 'var(--text-primary)' }}>{r.price ? fmtValue(r.price * r.shares) : '—'}</td>
                <td className="px-3 py-3 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>{r.market}</td>
                <td className="px-3 py-3 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtDate(r.noticeDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} total={shown.length} per={PER} onPage={setPage} />
    </div>
  )
}

'use client'

// The logged-in user's own feedback history, with the status of each item.

import { useEffect, useState } from 'react'
import { Loader2, Inbox, Clock, X, CheckCircle2, Eye, Send, MessageCircleReply } from 'lucide-react'
import { CATEGORY_META, STATUS_META, fmtFeedbackDate, type FeedbackCategory, type FeedbackStatus } from '@/lib/feedback/meta'

type Item = {
  id: string; category: FeedbackCategory; message: string
  status: FeedbackStatus; created_at: string; screenshotUrls: string[]
  admin_note: string | null; admin_note_at: string | null
}

const STEPS: { key: FeedbackStatus; icon: typeof Send }[] = [
  { key: 'new', icon: Send }, { key: 'read', icon: Eye }, { key: 'resolved', icon: CheckCircle2 },
]

export default function MyFeedbackList({ onNew, onCount }: { onNew: () => void; onCount?: (n: number) => void }) {
  const [items,   setItems]   = useState<Item[] | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/feedback', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : { feedback: [] })
      .then(j => { setItems(j.feedback ?? []); onCount?.((j.feedback ?? []).length) })
      .catch(() => setItems([]))
  }, [onCount])

  if (!items) {
    return <div className="card py-20 flex justify-center"><Loader2 size={20} className="animate-spin" style={{ color: '#FEA500' }} /></div>
  }

  if (items.length === 0) {
    return (
      <div className="card text-center py-16 px-6">
        <span className="mx-auto mb-4 w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{ background: 'rgba(254,165,0,0.12)', color: '#FEA500' }}>
          <Inbox size={26} strokeWidth={2.2} />
        </span>
        <p className="text-sm font-bold mb-1" style={{ color: 'var(--text-primary)' }}>No feedback yet</p>
        <p className="text-xs mb-5" style={{ color: 'var(--text-secondary)' }}>Messages you send will appear here with their status.</p>
        <button onClick={onNew} className="px-4 py-2 rounded-xl text-sm font-semibold hover:opacity-90"
          style={{ background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff' }}>
          Send your first feedback
        </button>
      </div>
    )
  }

  return (
    <>
      {/* Phones: one card per item */}
      <div className="md:hidden space-y-3">
        {items.map(it => {
          const cat = CATEGORY_META[it.category] ?? CATEGORY_META.other
          const st  = STATUS_META[it.status] ?? STATUS_META.new
          const stepIdx = STEPS.findIndex(s => s.key === it.status)
          return (
            <div key={it.id} className="card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold" style={{ background: `${cat.color}1f`, color: cat.color }}>
                  {cat.label}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                  style={{ background: `${st.color}1f`, color: st.color }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: st.color }} /> {st.client}
                </span>
              </div>
              <p className="text-sm whitespace-pre-wrap break-words leading-relaxed" style={{ color: 'var(--text-primary)' }}>{it.message}</p>
{it.admin_note && (
  <div className="rounded-lg px-3 py-2.5" style={{ background: 'rgba(254,165,0,0.08)', border: '1px solid rgba(254,165,0,0.28)' }}>
    <p className="flex items-center gap-1.5 text-[11px] font-bold mb-1" style={{ color: '#d97706' }}>
      <MessageCircleReply size={12} /> Reply from Stockifyy team
      {it.admin_note_at && <span className="font-medium" style={{ color: 'var(--text-muted)' }}>· {fmtFeedbackDate(it.admin_note_at)}</span>}
    </p>
    <p className="text-xs whitespace-pre-wrap break-words leading-relaxed" style={{ color: 'var(--text-primary)' }}>{it.admin_note}</p>
  </div>
)}
              {it.screenshotUrls.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {it.screenshotUrls.map((u, i) => (
                    <button key={u} onClick={() => setPreview(u)} className="w-14 h-14 rounded-lg overflow-hidden border"
                      style={{ borderColor: 'var(--bg-border)' }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt={`Screenshot ${i + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-3 pt-2.5 border-t" style={{ borderColor: 'var(--bg-border)' }}>
                <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <Clock size={11} /> {fmtFeedbackDate(it.created_at)}
                </span>
                <div className="flex items-center w-[110px] shrink-0">
                  {STEPS.map((s, i) => {
                    const done = i <= stepIdx
                    const c = STATUS_META[s.key].color
                    const Icon = s.icon
                    return (
                      <div key={s.key} className="flex items-center flex-1 last:flex-none">
                        <span className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                          style={{ background: done ? c : 'var(--bg-hover)', color: done ? '#fff' : 'var(--text-muted)' }}>
                          <Icon size={10} strokeWidth={2.6} />
                        </span>
                        {i < STEPS.length - 1 && (
                          <span className="flex-1 h-0.5 mx-0.5 rounded" style={{ background: i < stepIdx ? c : 'var(--bg-border)' }} />
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Tablet / desktop: table */}
      <div className="hidden md:block rounded-xl border overflow-hidden" style={{ borderColor: 'var(--bg-border)', background: 'var(--bg-card)' }}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)', background: 'var(--bg-hover)' }}>
                <th className="px-4 py-3 w-[11%]">Topic</th>
                <th className="px-4 py-3">Message</th>
                <th className="px-4 py-3 w-[13%]">Screenshots</th>
                <th className="px-4 py-3 w-[14%]">Sent</th>
                <th className="px-4 py-3 w-[230px]">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map(it => {
                const cat = CATEGORY_META[it.category] ?? CATEGORY_META.other
                const st  = STATUS_META[it.status] ?? STATUS_META.new
                const stepIdx = STEPS.findIndex(s => s.key === it.status)
                return (
                  <tr key={it.id} className="align-top border-t transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ borderColor: 'var(--bg-border)' }}>
                    <td className="px-4 py-3">
                      <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap"
                        style={{ background: `${cat.color}1f`, color: cat.color }}>
                        {cat.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="whitespace-pre-wrap break-words leading-relaxed" style={{ color: 'var(--text-primary)' }}>{it.message}</p>
{it.admin_note && (
  <div className="mt-2 rounded-lg px-3 py-2.5" style={{ background: 'rgba(254,165,0,0.08)', border: '1px solid rgba(254,165,0,0.28)' }}>
    <p className="flex items-center gap-1.5 text-[11px] font-bold mb-1" style={{ color: '#d97706' }}>
      <MessageCircleReply size={12} /> Reply from Stockifyy team
      {it.admin_note_at && <span className="font-medium" style={{ color: 'var(--text-muted)' }}>· {fmtFeedbackDate(it.admin_note_at)}</span>}
    </p>
    <p className="text-xs whitespace-pre-wrap break-words leading-relaxed" style={{ color: 'var(--text-primary)' }}>{it.admin_note}</p>
  </div>
)}
                    </td>
                    <td className="px-4 py-3">
                      {it.screenshotUrls.length > 0 ? (
                        <div className="flex gap-1.5 flex-wrap">
                          {it.screenshotUrls.map((u, i) => (
                            <button key={u} onClick={() => setPreview(u)}
                              className="w-10 h-10 rounded-md overflow-hidden border hover:opacity-90 transition-opacity"
                              style={{ borderColor: 'var(--bg-border)' }} title={`Screenshot ${i + 1}`}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={u} alt={`Screenshot ${i + 1}`} className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      ) : <span className="text-xs" style={{ color: 'var(--text-muted)' }}>—</span>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs" style={{ color: 'var(--text-secondary)' }}>
                      <span className="inline-flex items-center gap-1"><Clock size={12} /> {fmtFeedbackDate(it.created_at)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                        style={{ background: `${st.color}1f`, color: st.color }}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: st.color }} /> {st.client}
                      </span>
                      {/* Progress: Received → In review → Resolved */}
                      <div className="flex items-center mt-2 w-[180px]">
                        {STEPS.map((s, i) => {
                          const done = i <= stepIdx
                          const c = STATUS_META[s.key].color
                          const Icon = s.icon
                          return (
                            <div key={s.key} className="flex items-center flex-1 last:flex-none">
                              <span className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                                title={STATUS_META[s.key].client}
                                style={{ background: done ? c : 'var(--bg-hover)', color: done ? '#fff' : 'var(--text-muted)' }}>
                                <Icon size={10} strokeWidth={2.6} />
                              </span>
                              {i < STEPS.length - 1 && (
                                <span className="flex-1 h-0.5 mx-1 rounded" style={{ background: i < stepIdx ? c : 'var(--bg-border)' }} />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.75)' }}
          onClick={() => setPreview(null)}>
          <button className="absolute top-4 right-4 p-2 rounded-full" style={{ background: 'rgba(255,255,255,0.15)', color: '#fff' }}
            aria-label="Close"><X size={18} /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Screenshot" className="max-w-full max-h-full rounded-lg shadow-2xl" onClick={e => e.stopPropagation()} />
        </div>
      )}
    </>
  )
}

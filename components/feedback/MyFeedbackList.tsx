'use client'

// The logged-in user's own feedback history, with the status of each item.

import { useEffect, useState } from 'react'
import { Loader2, X, MessageCircleReply } from 'lucide-react'
import { serif, PANEL, EASE, FOCUS } from '@/lib/ui/editorial'
import FeedbackThread from './FeedbackThread'
import { CATEGORY_META, STATUS_META, fmtFeedbackDate, type FeedbackCategory, type FeedbackStatus } from '@/lib/feedback/meta'

type Item = {
  id: string; category: FeedbackCategory; message: string
  status: FeedbackStatus; created_at: string; screenshotUrls: string[]
  admin_note: string | null; admin_note_at: string | null
}

const STEPS: FeedbackStatus[] = ['new', 'read', 'resolved']

// Status as text with a dot, plus a three-step bar: Received, In review, Resolved
function Status({ status, wide }: { status: FeedbackStatus; wide?: boolean }) {
  const st = STATUS_META[status] ?? STATUS_META.new
  const idx = STEPS.indexOf(status)
  return (
    <div className={wide ? 'w-[180px]' : 'w-[120px]'}>
      <span className="inline-flex items-center gap-1.5 text-[13px]" style={{ color: 'var(--text-primary)' }}>
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: st.color }} /> {st.client}
      </span>
      <div className="flex gap-1 mt-2" aria-hidden="true">
        {STEPS.map((s, i) => (
          <span key={s} className="flex-1 h-1 rounded-full" title={STATUS_META[s].client}
            style={{ background: i <= idx ? st.color : 'var(--bg-border)' }} />
        ))}
      </div>
    </div>
  )
}

const THREAD_BTN = `mt-1.5 inline-flex items-center gap-1 text-[12px] text-[var(--text-secondary)] hover:text-[#986300] dark:hover:text-[#FEA500] transition-colors duration-150 ${FOCUS} rounded`

export default function MyFeedbackList({ onNew, onCount }: { onNew: () => void; onCount?: (n: number) => void }) {
  const [items,   setItems]   = useState<Item[] | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [thread,  setThread]  = useState<Item | null>(null)

  useEffect(() => {
    fetch('/api/feedback', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : { feedback: [] })
      .then(j => { setItems(j.feedback ?? []); onCount?.((j.feedback ?? []).length) })
      .catch(() => setItems([]))
  }, [onCount])

  if (!items) {
    return <div className={`${PANEL} py-20 flex justify-center`}><Loader2 size={18} strokeWidth={1.5} className="animate-spin" style={{ color: 'var(--text-secondary)' }} /></div>
  }

  if (items.length === 0) {
    return (
      <div className={`${PANEL} text-center py-16 px-6`}>
        <p className={`${serif.className} text-[24px] leading-tight font-normal mb-2`} style={{ color: 'var(--text-primary)' }}>No feedback yet</p>
        <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>Messages you send appear here with their status</p>
        <button onClick={onNew}
          className={`inline-flex items-center h-10 px-5 rounded-lg text-sm font-medium bg-[#FEA500] text-[#1f1300] hover:bg-[#f09c00] transition-colors duration-150 ${EASE} ${FOCUS}`}>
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
          return (
            <div key={it.id} className={`${PANEL} p-4 space-y-3`}>
              <div className="flex items-center justify-between gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                <span className="font-medium" style={{ color: 'var(--text-primary)' }}>{cat.label}</span>
                <span className="tabular-nums">{fmtFeedbackDate(it.created_at)}</span>
              </div>
              <div>
                <p dir="auto" className="text-sm break-words leading-relaxed [&:dir(rtl)]:leading-[2.2] line-clamp-2" style={{ color: 'var(--text-primary)' }}>{it.message}</p>
                <button onClick={() => setThread(it)} className={THREAD_BTN}>
                  <MessageCircleReply size={14} strokeWidth={1.5} /> View conversation
                </button>
              </div>
              {it.screenshotUrls.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {it.screenshotUrls.map((u, i) => (
                    <button key={u} onClick={() => setPreview(u)} className={`w-14 h-14 rounded-lg overflow-hidden border border-[var(--bg-border)] ${FOCUS}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt={`Screenshot ${i + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              <div className="pt-3 border-t border-[var(--bg-border)]">
                <Status status={it.status} />
              </div>
            </div>
          )
        })}
      </div>

      {/* Tablet / desktop: table */}
      <div className={`hidden md:block ${PANEL} p-4 sm:p-5`}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] min-w-[760px]">
            <thead>
              <tr className="text-left text-[12px] bg-[var(--bg-hover)]" style={{ color: 'var(--text-secondary)' }}>
                <th className="px-4 py-2.5 font-normal w-[12%] rounded-l-lg">Topic</th>
                <th className="px-4 py-2.5 font-normal">Message</th>
                <th className="px-4 py-2.5 font-normal w-[13%]">Screenshots</th>
                <th className="px-4 py-2.5 font-normal w-[16%]">Sent</th>
                <th className="px-4 py-2.5 font-normal w-[210px] rounded-r-lg">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map(it => {
                const cat = CATEGORY_META[it.category] ?? CATEGORY_META.other
                return (
                  <tr key={it.id} className={`align-top border-b border-[var(--bg-border)] last:border-b-0 transition-colors duration-150 ${EASE} hover:bg-[var(--bg-hover)]`}>
                    <td className="px-4 py-3.5 whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                      {cat.label}
                    </td>
                    <td className="px-4 py-3.5">
                      <p dir="auto" className="break-words leading-relaxed [&:dir(rtl)]:leading-[2.2] line-clamp-2" style={{ color: 'var(--text-primary)' }}>{it.message}</p>
                      <button onClick={() => setThread(it)} className={THREAD_BTN}>
                        <MessageCircleReply size={14} strokeWidth={1.5} /> View conversation
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      {it.screenshotUrls.length > 0 ? (
                        <div className="flex gap-1.5 flex-wrap">
                          {it.screenshotUrls.map((u, i) => (
                            <button key={u} onClick={() => setPreview(u)}
                              className={`w-10 h-10 rounded-md overflow-hidden border border-[var(--bg-border)] ${FOCUS}`} title={`Screenshot ${i + 1}`}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={u} alt={`Screenshot ${i + 1}`} className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {fmtFeedbackDate(it.created_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Status status={it.status} wide />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {thread && (
        <FeedbackThread id={thread.id} as="user" onClose={() => setThread(null)}
          title="Your feedback" subtitle={(CATEGORY_META[thread.category] ?? CATEGORY_META.other).label}
          message={thread.message} sentAt={thread.created_at} />
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.75)' }}
          onClick={() => setPreview(null)}>
          <button className={`absolute top-4 right-4 p-2 rounded-full ${FOCUS}`} style={{ background: 'rgba(255,255,255,0.15)', color: '#fff' }}
            aria-label="Close"><X size={18} strokeWidth={1.5} /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Screenshot" className="max-w-full max-h-full rounded-lg" onClick={e => e.stopPropagation()} />
        </div>
      )}
    </>
  )
}

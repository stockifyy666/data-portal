'use client'

// Popup conversation for one feedback item — used by the admin inbox and by the user's
// own feedback list. Shows the original message, every reply, and a box to add another.

import { useEffect, useRef, useState } from 'react'
import { X, Loader2, Send } from 'lucide-react'
import toast from 'react-hot-toast'
import { fmtFeedbackDate } from '@/lib/feedback/meta'

type Msg = { id: string; author: 'admin' | 'user'; author_email: string | null; body: string; created_at: string }

export default function FeedbackThread({ id, as, title, subtitle, message, sentAt, onClose }: {
  id: string; as: 'admin' | 'user'
  title: string; subtitle?: string
  message: string; sentAt: string
  onClose: () => void
}) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch(`/api/feedback/${id}/messages`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : { messages: [] })
      .then(j => setMsgs(j.messages ?? []))
      .catch(() => setMsgs([]))
  }, [id])
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [msgs])

  async function send() {
    const body = text.trim(); if (!body || busy) return
    setBusy(true)
    try {
      const r = await fetch(`/api/feedback/${id}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Could not send')
      setMsgs(m => [...(m ?? []), j.message]); setText('')
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not send') }
    finally { setBusy(false) }
  }

  const Bubble = ({ mine, label, body, at }: { mine: boolean; label: string; body: string; at: string }) => (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className="max-w-[85%] rounded-2xl px-3.5 py-2.5"
        style={mine
          ? { background: 'rgba(254,165,0,0.12)', border: '1px solid rgba(254,165,0,0.3)' }
          : { background: 'var(--bg-hover)', border: '1px solid var(--bg-border)' }}>
        <p className="text-[11px] font-bold mb-1" style={{ color: mine ? '#d97706' : 'var(--text-secondary)' }}>
          {label} <span className="font-medium" style={{ color: 'var(--text-muted)' }}>· {fmtFeedbackDate(at)}</span>
        </p>
        <p dir="auto" className="text-sm whitespace-pre-wrap break-words leading-relaxed [&:dir(rtl)]:leading-[2.3] [&:dir(rtl)]:text-[15px]" style={{ color: 'var(--text-primary)' }}>{body}</p>
      </div>
    </div>
  )
  const labelOf = (m: Msg) => m.author === 'admin'
    ? (as === 'admin' ? 'You (team)' : 'Stockifyy team')
    : (as === 'user' ? 'You' : 'User')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" style={{ background: 'rgba(0,0,0,0.5)' }} onClick={onClose}>
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl shadow-2xl"
        style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }} onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-4 border-b" style={{ borderColor: 'var(--bg-border)' }}>
          <div className="min-w-0">
            <p className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>{title}</p>
            {subtitle && <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-black/5" style={{ color: 'var(--text-secondary)' }}>
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3">
          <Bubble mine={as === 'user'} label={as === 'user' ? 'You' : title} body={message} at={sentAt} />
          {msgs === null
            ? <div className="flex justify-center py-6"><Loader2 size={18} className="animate-spin" style={{ color: '#FEA500' }} /></div>
            : msgs.map(m => <Bubble key={m.id} mine={m.author === as} label={labelOf(m)} body={m.body} at={m.created_at} />)}
          <div ref={endRef} />
        </div>

        <div className="border-t px-4 sm:px-5 py-3 flex items-end gap-2" style={{ borderColor: 'var(--bg-border)' }}>
          <textarea value={text} onChange={e => setText(e.target.value)} rows={2} maxLength={5000}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send() }}
            placeholder={as === 'admin' ? 'Write a reply to the user…' : 'Add a message…'}
            className="flex-1 resize-none rounded-xl border px-3 py-2 text-sm outline-none focus:border-[#FEA500]"
            style={{ background: 'var(--bg-base, transparent)', borderColor: 'var(--bg-border)', color: 'var(--text-primary)' }} />
          <button onClick={send} disabled={busy || !text.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg,#FEA500,#986300)' }}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send
          </button>
        </div>
      </div>
    </div>
  )
}

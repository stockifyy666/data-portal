'use client'

// Client feedback: pick a topic, write a message, attach up to 5 screenshots (pick, drop or paste), send.
// Submissions are private — only admins can see them.

import { useEffect, useRef, useState } from 'react'
import {
  MessageSquareText, ImagePlus, X, Send, Loader2, Lock, CheckCircle2,
  Bug, Lightbulb, Database, HelpCircle, ShieldCheck, Sparkles, PenLine, History, ListChecks, Eye, Wrench, ChevronDown, type LucideIcon,
} from 'lucide-react'
import toast from 'react-hot-toast'
import MyFeedbackList from '@/components/feedback/MyFeedbackList'

const MAX_FILES = 5
const MAX_BYTES = 5 * 1024 * 1024
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

type Shot = { file: File; url: string }
type Category = 'bug' | 'idea' | 'data' | 'other'

const CATEGORIES: { value: Category; label: string; hint: string; icon: LucideIcon; color: string }[] = [
  { value: 'bug',   label: 'Report a bug',  hint: 'Something is broken',      icon: Bug,        color: '#dc2626' },
  { value: 'data',  label: 'Data issue',    hint: 'A number looks wrong',     icon: Database,   color: '#2563eb' },
  { value: 'idea',  label: 'Suggestion',    hint: 'An idea or improvement',   icon: Lightbulb,  color: '#d97706' },
  { value: 'other', label: 'Other',         hint: 'Anything else',            icon: HelpCircle, color: '#7c3aed' },
]

const PLACEHOLDER: Record<Category, string> = {
  bug:   'What happened? What did you expect instead? Which page were you on?',
  data:  'Which stock or page, which number, and what you believe the correct value is…',
  idea:  'Tell us what you would like to see and how it would help you…',
  other: 'Write your message…',
}

// Uploads go through a Vercel function (4.5 MB request limit), so screenshots are
// resized to max 1920px and re-encoded as JPEG in the browser. GIFs are kept as-is.
const MAX_SIDE  = 1920
const MAX_TOTAL = 4 * 1024 * 1024
async function shrink(file: File): Promise<File> {
  if (file.type === 'image/gif') return file
  try {
    const bmp   = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width  = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close()
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], (file.name || 'screenshot').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch { return file }
}

const fmtSize = (b: number) => b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

export default function FeedbackPage() {
  const [category, setCategory] = useState<Category>('bug')
  const [message,  setMessage]  = useState('')
  const [shots,    setShots]    = useState<Shot[]>([])
  const [sending,  setSending]  = useState(false)
  const [sent,     setSent]     = useState(false)
  const [drag,     setDrag]     = useState(false)
  const [tab,      setTab]      = useState<'new' | 'mine'>('new')
  useEffect(() => { if (new URLSearchParams(location.search).get('tab') === 'mine') setTab('mine') }, [])
  const [myCount,  setMyCount]  = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Count for the "My feedback" tab badge
  useEffect(() => {
    fetch('/api/feedback', { cache: 'no-store' }).then(r => r.ok ? r.json() : null)
      .then(j => j && setMyCount((j.feedback ?? []).length)).catch(() => {})
  }, [sent])

  // Free preview URLs on unmount
  const shotsRef = useRef(shots)
  shotsRef.current = shots
  useEffect(() => () => shotsRef.current.forEach(s => URL.revokeObjectURL(s.url)), [])

  async function addFiles(list: FileList | File[]) {
    const next: Shot[] = []
    for (const raw of Array.from(list)) {
      if (!TYPES.includes(raw.type)) { toast.error(`${raw.name || 'File'}: only PNG, JPG, WEBP or GIF`); continue }
      const f = await shrink(raw)
      if (f.size > MAX_BYTES)        { toast.error(`${raw.name || 'Image'}: max 5 MB`); continue }
      next.push({ file: f, url: URL.createObjectURL(f) })
    }
    setShots(prev => {
      const room = MAX_FILES - prev.length
      if (next.length > room) {
        toast.error(`Up to ${MAX_FILES} screenshots`)
        next.slice(room).forEach(s => URL.revokeObjectURL(s.url))
      }
      return [...prev, ...next.slice(0, Math.max(room, 0))]
    })
  }

  function removeShot(i: number) {
    setShots(prev => { URL.revokeObjectURL(prev[i].url); return prev.filter((_, j) => j !== i) })
  }

  // Paste a screenshot straight from the clipboard (Ctrl+V)
  function onPaste(e: React.ClipboardEvent) {
    const imgs = Array.from(e.clipboardData.files).filter(f => f.type.startsWith('image/'))
    if (imgs.length) { e.preventDefault(); addFiles(imgs) }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!message.trim()) { toast.error('Please write a message'); return }
    if (shots.reduce((n, s) => n + s.file.size, 0) > MAX_TOTAL) {
      toast.error('Screenshots are too large in total (max 4 MB). Remove one and try again.'); return
    }
    setSending(true)
    try {
      const fd = new FormData()
      fd.append('category', category)
      fd.append('message', message.trim())
      fd.append('page', document.referrer ? new URL(document.referrer).pathname : '')
      shots.forEach(s => fd.append('screenshots', s.file))
      const res  = await fetch('/api/feedback', { method: 'POST', body: fd })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { toast.error(json.error ?? 'Could not send feedback'); return }
      shots.forEach(s => URL.revokeObjectURL(s.url))
      setMessage(''); setShots([]); setSent(true)
    } catch { toast.error('Something went wrong') }
    finally { setSending(false) }
  }

  const cat = CATEGORIES.find(c => c.value === category)!

  return (
    <div className="space-y-5 animate-data">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff', boxShadow: '0 6px 18px rgba(254,165,0,0.28)' }}>
            <MessageSquareText size={21} strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>Feedback</h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Report a problem or suggest an improvement — we read every message
            </p>
          </div>
        </div>
        <div className="flex gap-1 p-1 rounded-xl w-full sm:w-auto" style={{ background: 'var(--bg-hover)', border: '1px solid var(--bg-border)' }}>
          {([['new', 'Send feedback', PenLine], ['mine', 'My feedback', History]] as const).map(([v, label, Icon]) => (
            <button key={v} onClick={() => { setTab(v); if (v === 'new') setSent(false) }}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all"
              style={tab === v
                ? { background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff', boxShadow: '0 4px 12px rgba(254,165,0,0.25)' }
                : { color: 'var(--text-secondary)' }}>
              <Icon size={14} strokeWidth={2.3} /> {label}
              {v === 'mine' && myCount != null && myCount > 0 && (
                <span className="px-1.5 rounded-full text-[10px]"
                  style={{ background: tab === v ? 'rgba(255,255,255,0.25)' : 'var(--bg-border)' }}>{myCount}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {tab === 'mine' ? <MyFeedbackList onNew={() => setTab('new')} onCount={setMyCount} /> : (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start lg:items-stretch">
        {/* ── Form / success ── */}
        <div className="lg:col-span-2 flex flex-col">
          {sent ? (
            <div className="card text-center py-16 px-6 flex-1 flex flex-col items-center justify-center">
              <span className="mx-auto mb-4 w-16 h-16 rounded-2xl flex items-center justify-center"
                style={{ background: 'rgba(22,163,74,0.12)', color: '#16a34a' }}>
                <CheckCircle2 size={32} strokeWidth={2.2} />
              </span>
              <p className="text-lg font-bold mb-1" style={{ color: 'var(--text-primary)' }}>Thank you for your feedback!</p>
              <p className="text-sm mb-6 max-w-sm mx-auto" style={{ color: 'var(--text-secondary)' }}>
                Your message has reached the Stockifyy team. We'll review it shortly.
              </p>
              <button onClick={() => setSent(false)}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity"
                style={{ background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff' }}>
                Send more feedback
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="card p-4 sm:p-5 space-y-4 flex-1 flex flex-col">
              {/* Topic */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-secondary)' }}>
                  What is it about?
                </p>
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
                  {CATEGORIES.map(c => {
                    const on = c.value === category
                    const Icon = c.icon
                    return (
                      <button key={c.value} type="button" onClick={() => setCategory(c.value)} aria-pressed={on}
                        className="text-left rounded-xl border p-3 transition-all duration-150"
                        style={{
                          borderColor: on ? c.color : 'var(--bg-border)',
                          background:  on ? `${c.color}14` : 'var(--bg-card)',
                          boxShadow:   on ? `0 0 0 3px ${c.color}22` : 'none',
                        }}>
                        <span className="w-8 h-8 rounded-lg flex items-center justify-center mb-2"
                          style={{ background: `${c.color}1f`, color: c.color }}>
                          <Icon size={16} strokeWidth={2.3} />
                        </span>
                        <p className="text-[13px] font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>{c.label}</p>
                        <p className="text-[11px] mt-0.5 leading-tight" style={{ color: 'var(--text-secondary)' }}>{c.hint}</p>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Message */}
              <div className="flex-1 flex flex-col">
                <label htmlFor="fb-message" className="flex items-center justify-between text-xs font-bold uppercase tracking-wider mb-2.5"
                  style={{ color: 'var(--text-secondary)' }}>
                  <span>Your message</span>
                  <span className="normal-case tracking-normal font-medium" style={{ color: message.length > 4800 ? '#dc2626' : 'var(--text-muted)' }}>
                    {message.length} / 5000
                  </span>
                </label>
                <textarea id="fb-message" value={message} onChange={e => setMessage(e.target.value)} onPaste={onPaste}
                  rows={5} maxLength={5000} placeholder={PLACEHOLDER[category]}
                  className="w-full flex-1 rounded-xl border px-4 py-3 text-sm leading-relaxed resize-none focus:outline-none transition-shadow"
                  style={{ background: 'var(--bg-hover)', borderColor: 'var(--bg-border)', color: 'var(--text-primary)', minHeight: 120 }}
                  onFocus={e => { e.currentTarget.style.borderColor = cat.color; e.currentTarget.style.boxShadow = `0 0 0 3px ${cat.color}22` }}
                  onBlur={e => { e.currentTarget.style.borderColor = 'var(--bg-border)'; e.currentTarget.style.boxShadow = 'none' }} />
              </div>

              {/* Screenshots */}
              <div>
                <p className="flex items-center justify-between text-xs font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-secondary)' }}>
                  <span>Screenshots <span className="normal-case tracking-normal font-medium" style={{ color: 'var(--text-muted)' }}>· optional</span></span>
                  <span className="normal-case tracking-normal font-medium" style={{ color: 'var(--text-muted)' }}>{shots.length} / {MAX_FILES}</span>
                </p>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {shots.map((s, i) => (
                    <div key={s.url} className="group relative aspect-square rounded-xl overflow-hidden border" style={{ borderColor: 'var(--bg-border)' }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.url} alt={`Screenshot ${i + 1}`} className="w-full h-full object-cover" />
                      <span className="absolute bottom-0 inset-x-0 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                        style={{ background: 'linear-gradient(transparent, rgba(0,0,0,0.65))' }}>{fmtSize(s.file.size)}</span>
                      <button type="button" onClick={() => removeShot(i)} aria-label="Remove screenshot"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center opacity-90 group-hover:opacity-100"
                        style={{ background: 'rgba(0,0,0,0.65)', color: '#fff' }}>
                        <X size={13} />
                      </button>
                    </div>
                  ))}

                  {shots.length < MAX_FILES && (
                    <button type="button" onClick={() => fileRef.current?.click()}
                      onDragOver={e => { e.preventDefault(); setDrag(true) }}
                      onDragLeave={() => setDrag(false)}
                      onDrop={e => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}
                      className={`rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center transition-colors
                        ${shots.length === 0 ? 'col-span-3 sm:col-span-6 py-4 px-4' : 'aspect-square p-2'}`}
                      style={{ borderColor: drag ? '#FEA500' : 'var(--bg-border)', background: drag ? 'rgba(254,165,0,0.07)' : 'transparent' }}>
                      <span className="w-10 h-10 rounded-xl flex items-center justify-center mb-2"
                        style={{ background: 'rgba(254,165,0,0.12)', color: '#FEA500' }}>
                        <ImagePlus size={19} strokeWidth={2.2} />
                      </span>
                      {shots.length === 0 ? (
                        <>
                          <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
                            <span className="font-semibold" style={{ color: '#FEA500' }}>Click to upload</span> or drag & drop
                          </p>
                          <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                            PNG, JPG, WEBP or GIF · up to {MAX_FILES} images · tip: paste with Ctrl+V in the message box
                          </p>
                        </>
                      ) : (
                        <p className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Add more</p>
                      )}
                    </button>
                  )}
                </div>
                <input ref={fileRef} type="file" accept={TYPES.join(',')} multiple hidden
                  onChange={e => { if (e.target.files) addFiles(e.target.files); e.target.value = '' }} />
              </div>

              {/* Footer */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t"
                style={{ borderColor: 'var(--bg-border)' }}>
                <p className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <Lock size={13} /> Only the Stockifyy team can see your feedback
                </p>
                <button type="submit" disabled={sending || !message.trim()}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold transition-all
                             hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed w-full sm:w-auto"
                  style={{ background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff', boxShadow: '0 6px 18px rgba(254,165,0,0.25)' }}>
                  {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  {sending ? 'Sending…' : 'Send feedback'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* ── Side panel ── */}
        <aside className="space-y-3">
          <div className="card p-4">
            <p className="flex items-center gap-2 text-sm font-bold mb-3" style={{ color: 'var(--text-primary)' }}>
              <Sparkles size={16} style={{ color: '#FEA500' }} /> Tips for great feedback
            </p>
            <ul className="space-y-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {[
                'Mention the page and stock symbol you were looking at.',
                'Describe what you expected and what happened instead.',
                'A screenshot helps us find the problem much faster.',
                'For data issues, tell us the value you believe is correct.',
              ].map(t => (
                <li key={t} className="flex gap-2">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0" style={{ background: '#FEA500' }} />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-4 space-y-3">
            {[
              { icon: ShieldCheck, color: '#16a34a', title: 'Private by design',
                body: 'Your message and screenshots are visible only to the Stockifyy team — never to other users.' },
            ].map(({ icon: Icon, color, title, body }) => (
              <div key={title} className="flex gap-3">
                <span className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${color}1a`, color }}>
                  <Icon size={17} strokeWidth={2.2} />
                </span>
                <div>
                  <p className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>{title}</p>
                  <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{body}</p>
                </div>
              </div>
            ))}
          </div>

          {/* What happens next */}
          <div className="card p-4">
            <p className="flex items-center gap-2 text-sm font-bold mb-3" style={{ color: 'var(--text-primary)' }}>
              <ListChecks size={16} style={{ color: '#FEA500' }} /> What happens next
            </p>
            <ol className="relative space-y-2.5">
              {[
                { icon: Send,         title: 'You send it',     body: 'Your message and screenshots reach our team instantly.' },
                { icon: Eye,          title: 'We review it',    body: 'A team member reads it and checks the page or data you mention.' },
                { icon: Wrench,       title: 'We fix or plan it', body: 'Bugs and data issues are fixed; good ideas go on our roadmap.' },
                { icon: CheckCircle2, title: 'Resolved',        body: 'The item is closed once it has been handled.' },
              ].map(({ icon: Icon, title, body }, i, arr) => (
                <li key={title} className="relative flex gap-3">
                  {i < arr.length - 1 && (
                    <span className="absolute left-[15px] top-8 bottom-[-10px] w-px" style={{ background: 'var(--bg-border)' }} />
                  )}
                  <span className="relative z-[1] w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold"
                    style={{ background: 'rgba(254,165,0,0.12)', color: '#FEA500', border: '1px solid rgba(254,165,0,0.35)' }}>
                    <Icon size={14} strokeWidth={2.3} />
                  </span>
                  <div className="pt-1.5 min-w-0">
                    <p className="text-[13px] font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>{title}</p>
                    <p className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Quick help */}
          <div className="card p-4">
            <p className="flex items-center gap-2 text-sm font-bold mb-3" style={{ color: 'var(--text-primary)' }}>
              <HelpCircle size={16} style={{ color: '#FEA500' }} /> Quick help
            </p>
            <div className="space-y-1.5">
              {[
                { q: 'Prices look delayed?', a: 'Live prices update during market hours (Mon–Fri). After close, the last closing price is shown.' },
                { q: 'Financials missing?',  a: 'Statements refresh daily Mon–Sat. A newly listed company may take a little longer.' },
                { q: 'Shariah (mosque icon) badge?',  a: 'It marks stocks in the KMI All Share index — Shariah-compliant companies.' },
              ].map(({ q, a }) => (
                <details key={q} className="group rounded-lg border px-3 py-1.5" style={{ borderColor: 'var(--bg-border)' }}>
                  <summary className="flex items-center justify-between cursor-pointer list-none text-[13px] font-semibold"
                    style={{ color: 'var(--text-primary)' }}>
                    {q}
                    <ChevronDown size={14} className="transition-transform group-open:rotate-180" style={{ color: 'var(--text-muted)' }} />
                  </summary>
                  <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </aside>
      </div>
      )}
    </div>
  )
}

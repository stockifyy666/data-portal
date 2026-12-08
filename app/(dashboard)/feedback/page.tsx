'use client'

// Client feedback: pick a topic, write a message, attach up to 5 screenshots (pick, drop or paste), send.
// Submissions are private — only admins can see them.

import { useEffect, useRef, useState } from 'react'
import {
  ImagePlus, X, Send, Loader2, Lock, CheckCircle2,
  Bug, Lightbulb, Database, HelpCircle, ShieldCheck, ChevronDown, type LucideIcon,
} from 'lucide-react'
import toast from 'react-hot-toast'
import MyFeedbackList from '@/components/feedback/MyFeedbackList'
import { serif, FIG, PANEL, RAISED, EASE, FOCUS, ACCENT } from '@/lib/ui/editorial'

const MAX_FILES = 5
const MAX_BYTES = 5 * 1024 * 1024
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

type Shot = { file: File; url: string }
type Category = 'bug' | 'idea' | 'data' | 'other'

const CATEGORIES: { value: Category; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'bug',   label: 'Report a bug',  hint: 'Something is broken',      icon: Bug },
  { value: 'data',  label: 'Data issue',    hint: 'A number looks wrong',     icon: Database },
  { value: 'idea',  label: 'Suggestion',    hint: 'An idea or improvement',   icon: Lightbulb },
  { value: 'other', label: 'Other',         hint: 'Anything else',            icon: HelpCircle },
]

const PRIMARY = `inline-flex items-center justify-center gap-2 h-10 px-5 rounded-lg text-sm font-medium bg-[#FEA500] text-[#1f1300] hover:bg-[#f09c00] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-45 disabled:cursor-not-allowed`
const LABEL = 'text-[13px] font-medium'

const PLACEHOLDER: Record<Category, string> = {
  bug:   'What happened? What did you expect instead? Which page were you on?',
  data:  'Which stock or page, which number, and what you believe the correct value is',
  idea:  'Tell us what you would like to see and how it would help you',
  other: 'Write your message',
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

  return (
    <div className="space-y-6 animate-data">
      {/* Header */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.01em] font-normal`}
              style={{ color: 'var(--text-primary)' }}>Feedback</h1>
          <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
            Report a problem or suggest an improvement. We read every message
          </p>
        </div>
        <div role="tablist" className="flex gap-1 p-1 rounded-xl w-full sm:w-auto bg-[var(--bg-hover)]">
          {([['new', 'Send feedback'], ['mine', 'My feedback']] as const).map(([v, label]) => {
            const on = tab === v
            return (
              <button key={v} role="tab" aria-selected={on} onClick={() => { setTab(v); if (v === 'new') setSent(false) }}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors duration-200 ${EASE} ${FOCUS} ${
                  on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}`
                     : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                {label}
                {v === 'mine' && myCount != null && myCount > 0 && (
                  <span className="text-[12px] font-normal tabular-nums" style={{ color: 'var(--text-secondary)' }}>{myCount}</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {tab === 'mine' ? <MyFeedbackList onNew={() => setTab('new')} onCount={setMyCount} /> : (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start lg:items-stretch">
        {/* Form / success */}
        <div className="lg:col-span-2 flex flex-col">
          {sent ? (
            <div className={`${PANEL} text-center py-16 px-6 flex-1 flex flex-col items-center justify-center`}>
              <CheckCircle2 size={28} strokeWidth={1.5} className="mb-4" style={{ color: '#16a34a' }} />
              <p className={`${serif.className} text-[26px] leading-tight font-normal mb-2`} style={{ color: 'var(--text-primary)' }}>Thanks for Your Feedback</p>
              <p className="text-sm mb-6 max-w-sm mx-auto" style={{ color: 'var(--text-secondary)' }}>
                Your message has reached the Stockifyy team. We&apos;ll review it shortly.
              </p>
              <button onClick={() => setSent(false)} className={PRIMARY}>
                Send more feedback
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className={`${PANEL} p-5 sm:p-6 space-y-6 flex-1 flex flex-col`}>
              {/* Topic */}
              <fieldset>
                <legend className={`${LABEL} mb-3`} style={{ color: 'var(--text-primary)' }}>
                  What is it about?
                </legend>
                <div role="radiogroup" className="grid grid-cols-2 xl:grid-cols-4 gap-2">
                  {CATEGORIES.map(c => {
                    const on = c.value === category
                    const Icon = c.icon
                    return (
                      <button key={c.value} type="button" role="radio" aria-checked={on} onClick={() => setCategory(c.value)}
                        className={`text-left rounded-xl border p-3 transition-colors duration-150 ${EASE} ${FOCUS} ${
                          on ? 'border-[#FEA500] bg-[var(--bg-hover)]' : 'border-[var(--bg-border)] hover:bg-[var(--bg-hover)]'}`}>
                        <Icon size={18} strokeWidth={1.5} className={`mb-2.5 ${on ? ACCENT : ''}`}
                          style={on ? undefined : { color: 'var(--text-secondary)' }} />
                        <p className={`text-[13px] leading-tight ${on ? 'font-medium' : ''}`} style={{ color: 'var(--text-primary)' }}>{c.label}</p>
                        <p className="text-[12px] mt-1 leading-tight" style={{ color: 'var(--text-secondary)' }}>{c.hint}</p>
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              {/* Message */}
              <div className="flex-1 flex flex-col">
                <label htmlFor="fb-message" className="flex items-center justify-between mb-2">
                  <span className={LABEL} style={{ color: 'var(--text-primary)' }}>Your message</span>
                  <span className="text-[12px] tabular-nums" style={{ color: message.length > 4800 ? '#dc2626' : 'var(--text-muted)' }}>
                    {message.length} / 5000
                  </span>
                </label>
                <textarea id="fb-message" value={message} onChange={e => setMessage(e.target.value)} onPaste={onPaste}
                  rows={5} maxLength={5000} placeholder={PLACEHOLDER[category]}
                  className={`w-full flex-1 rounded-xl border border-[var(--bg-border)] bg-[var(--bg-card)] px-4 py-3 text-sm leading-relaxed resize-none outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 ${EASE} focus:border-[#FEA500]`}
                  style={{ minHeight: 140 }} />
              </div>

              {/* Screenshots */}
              <div>
                <p className="flex items-center justify-between mb-2">
                  <span className={LABEL} style={{ color: 'var(--text-primary)' }}>
                    Screenshots <span className="font-normal" style={{ color: 'var(--text-muted)' }}>· optional</span>
                  </span>
                  <span className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>{shots.length} / {MAX_FILES}</span>
                </p>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {shots.map((s, i) => (
                    <div key={s.url} className="group relative aspect-square rounded-xl overflow-hidden border border-[var(--bg-border)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.url} alt={`Screenshot ${i + 1}`} className="w-full h-full object-cover" />
                      <span className="absolute bottom-0 inset-x-0 px-1.5 py-0.5 text-[11px] tabular-nums text-white"
                        style={{ background: 'rgba(0,0,0,0.55)' }}>{fmtSize(s.file.size)}</span>
                      <button type="button" onClick={() => removeShot(i)} aria-label="Remove screenshot"
                        className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center ${FOCUS}`}
                        style={{ background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                        <X size={14} strokeWidth={1.5} />
                      </button>
                    </div>
                  ))}

                  {shots.length < MAX_FILES && (
                    <button type="button" onClick={() => fileRef.current?.click()}
                      onDragOver={e => { e.preventDefault(); setDrag(true) }}
                      onDragLeave={() => setDrag(false)}
                      onDrop={e => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}
                      className={`rounded-xl border border-dashed flex flex-col items-center justify-center text-center transition-colors duration-150 ${EASE} ${FOCUS}
                        ${drag ? 'border-[#FEA500] bg-[var(--bg-hover)]' : 'border-[var(--bg-border)] hover:bg-[var(--bg-hover)]'}
                        ${shots.length === 0 ? 'col-span-3 sm:col-span-6 py-6 px-4' : 'aspect-square p-2'}`}>
                      <ImagePlus size={18} strokeWidth={1.5} className="mb-2" style={{ color: 'var(--text-secondary)' }} />
                      {shots.length === 0 ? (
                        <>
                          <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
                            <span className={`font-medium ${ACCENT}`}>Click to upload</span> or drag and drop
                          </p>
                          <p className="text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>
                            PNG, JPG, WEBP or GIF · up to {MAX_FILES} images · or paste with <kbd className="px-1 rounded border border-[var(--bg-border)] text-[11px]">Ctrl</kbd> <kbd className="px-1 rounded border border-[var(--bg-border)] text-[11px]">V</kbd> in the message box
                          </p>
                        </>
                      ) : (
                        <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>Add more</p>
                      )}
                    </button>
                  )}
                </div>
                <input ref={fileRef} type="file" accept={TYPES.join(',')} multiple hidden
                  onChange={e => { if (e.target.files) addFiles(e.target.files); e.target.value = '' }} />
              </div>

              {/* Footer */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[var(--bg-border)]">
                <p className="flex items-center gap-1.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  <Lock size={14} strokeWidth={1.5} /> Only the Stockifyy team can see your feedback
                </p>
                <button type="submit" disabled={sending || !message.trim()} className={`${PRIMARY} w-full sm:w-auto`}>
                  {sending ? <Loader2 size={16} strokeWidth={1.5} className="animate-spin" /> : <Send size={16} strokeWidth={1.5} />}
                  {sending ? 'Sending' : 'Send feedback'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Side panel */}
        <aside className={`${PANEL} divide-y divide-[var(--bg-border)]`}>
          <section className="p-5">
            <h2 className={`${serif.className} text-[20px] leading-tight font-normal mb-3`} style={{ color: 'var(--text-primary)' }}>
              Tips for Useful Feedback
            </h2>
            <ul className="space-y-2 text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {[
                'Mention the page and stock symbol you were looking at',
                'Describe what you expected and what happened instead',
                'A screenshot helps us find the problem much faster',
                'For data issues, tell us the value you believe is correct',
              ].map(t => (
                <li key={t} className="flex gap-2.5">
                  <span className="mt-[9px] w-1 h-1 rounded-full shrink-0" style={{ background: 'var(--text-muted)' }} />
                  {t}
                </li>
              ))}
            </ul>
          </section>

          <section className="p-5 flex gap-3">
            <ShieldCheck size={18} strokeWidth={1.5} className="shrink-0 mt-0.5" style={{ color: 'var(--text-secondary)' }} />
            <div>
              <p className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>Private</p>
              <p className="text-[13px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Your message and screenshots are visible only to the Stockifyy team, never to other users.
              </p>
            </div>
          </section>

          {/* What happens next */}
          <section className="p-5">
            <h2 className={`${serif.className} text-[20px] leading-tight font-normal mb-4`} style={{ color: 'var(--text-primary)' }}>
              What Happens Next
            </h2>
            <ol className="space-y-3.5">
              {[
                { title: 'You send it',       body: 'Your message and screenshots reach our team instantly' },
                { title: 'We review it',      body: 'A team member reads it and checks the page or data you mention' },
                { title: 'We fix or plan it', body: 'Bugs and data issues are fixed; good ideas go on our roadmap' },
                { title: 'Resolved',          body: 'The item is closed once it has been handled' },
              ].map(({ title, body }, i) => (
                <li key={title} className="flex gap-3">
                  <span className={`${FIG} text-[20px] leading-none w-5 shrink-0 ${i === 0 ? ACCENT : ''}`}
                    style={i === 0 ? undefined : { color: 'var(--text-muted)' }}>{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium leading-tight" style={{ color: 'var(--text-primary)' }}>{title}</p>
                    <p className="text-[12px] mt-1 leading-snug" style={{ color: 'var(--text-secondary)' }}>{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Quick help */}
          <section className="p-5">
            <h2 className={`${serif.className} text-[20px] leading-tight font-normal mb-2`} style={{ color: 'var(--text-primary)' }}>
              Quick Help
            </h2>
            <div className="divide-y divide-[var(--bg-border)]">
              {[
                { q: 'Prices look delayed?', a: 'Live prices update during market hours (Mon–Fri). After close, the last closing price is shown.' },
                { q: 'Financials missing?',  a: 'Statements refresh daily Mon–Sat. A newly listed company may take a little longer.' },
                { q: 'What is the Shariah (mosque icon) badge?',  a: 'It marks stocks in the KMI All Share index, which lists Shariah-compliant companies.' },
              ].map(({ q, a }) => (
                <details key={q} className="group py-2.5">
                  <summary className={`flex items-center justify-between gap-3 cursor-pointer list-none text-[13px] rounded ${FOCUS}`}
                    style={{ color: 'var(--text-primary)' }}>
                    {q}
                    <ChevronDown size={16} strokeWidth={1.5} className={`shrink-0 transition-transform duration-200 ${EASE} group-open:rotate-180`} style={{ color: 'var(--text-secondary)' }} />
                  </summary>
                  <p className="text-[13px] mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{a}</p>
                </details>
              ))}
            </div>
          </section>
        </aside>
      </div>
      )}
    </div>
  )
}

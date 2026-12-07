'use client'

// Admin: every client's feedback, newest first — stats, search, filters by status and topic,
// screenshots, and a status for each item (new / read / resolved).

import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, Loader2, X, Search, MessageSquare, Trash2 } from 'lucide-react'
import { serif, FIG, PANEL, FOCUS, RAISED, EASE, ACCENT } from '@/lib/ui/editorial'
import toast from 'react-hot-toast'
import FeedbackThread from '@/components/feedback/FeedbackThread'
import { CATEGORY_META, STATUS_META, fmtFeedbackDate, type FeedbackCategory, type FeedbackStatus } from '@/lib/feedback/meta'

type Item = {
  id: string; user_email: string | null; category: FeedbackCategory; message: string; page: string | null
  status: FeedbackStatus; created_at: string; screenshotUrls: string[]
  admin_note: string | null; admin_note_at: string | null
}

function timeAgo(s: string) {
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  return d < 30 ? `${d}d ago` : fmtFeedbackDate(s)
}

export default function AdminFeedbackPage() {
  const [items,   setItems]   = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [status,  setStatus]  = useState<'' | FeedbackStatus>('new')   // open on New so unhandled feedback shows first
  const [cat,     setCat]     = useState<'' | FeedbackCategory>('')
  const [q,       setQ]       = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [noteFor,  setNoteFor]  = useState<Item | null>(null)
  const [noteText, setNoteText] = useState('')
  const [delFor,   setDelFor]   = useState<Item | null>(null)
  const [busy,     setBusy]     = useState(false)
  const [viewFor,  setViewFor]  = useState<Item | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res  = await fetch('/api/admin/feedback', { cache: 'no-store' })
      const json = await res.json()
      if (res.ok) setItems(json.feedback ?? [])
      else toast.error(json.error ?? 'Could not load feedback')
    } catch { toast.error('Could not load feedback') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  function openNote(it: Item) { setNoteFor(it); setNoteText(it.admin_note ?? '') }

  async function saveNote(text: string) {
    if (!noteFor) return
    setBusy(true)
    try {
      const res  = await fetch('/api/admin/feedback', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: noteFor.id, note: text }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { toast.error(json.error ?? 'Could not save note'); return }
      setItems(list => list.map(i => i.id === noteFor.id
        ? { ...i, admin_note: json.item?.admin_note ?? null, admin_note_at: json.item?.admin_note_at ?? null } : i))
      toast.success(text.trim() ? 'Note sent to the user' : 'Note removed')
      setNoteFor(null)
    } finally { setBusy(false) }
  }

  async function confirmDelete() {
    if (!delFor) return
    setBusy(true)
    try {
      const res = await fetch(`/api/admin/feedback?id=${encodeURIComponent(delFor.id)}`, { method: 'DELETE' })
      if (!res.ok) { toast.error('Could not delete feedback'); return }
      setItems(list => list.filter(i => i.id !== delFor.id))
      toast.success('Feedback deleted')
      setDelFor(null)
    } finally { setBusy(false) }
  }

  async function changeStatus(id: string, next: FeedbackStatus) {
    const prev = items
    setItems(list => list.map(i => i.id === id ? { ...i, status: next } : i))
    const res = await fetch('/api/admin/feedback', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status: next }),
    })
    if (!res.ok) { setItems(prev); toast.error('Could not update status') }
    else toast.success(`Marked as ${STATUS_META[next].admin.toLowerCase()}`)
  }

  const counts = useMemo(() => ({
    all: items.length,
    new: items.filter(i => i.status === 'new').length,
    read: items.filter(i => i.status === 'read').length,
    resolved: items.filter(i => i.status === 'resolved').length,
  }), [items])

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return items.filter(i =>
      (!status || i.status === status) &&
      (!cat || i.category === cat) &&
      (!s || i.message.toLowerCase().includes(s) || (i.user_email ?? '').toLowerCase().includes(s)))
  }, [items, status, cat, q])

  const STATS: { key: '' | FeedbackStatus; label: string; value: number; dot?: string }[] = [
    { key: '',         label: 'All feedback', value: counts.all },
    { key: 'new',      label: 'New',          value: counts.new,      dot: STATUS_META.new.color },
    { key: 'read',     label: 'Read',         value: counts.read,     dot: STATUS_META.read.color },
    { key: 'resolved', label: 'Resolved',     value: counts.resolved, dot: STATUS_META.resolved.color },
  ]

  const QUIET_ICON = `w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--bg-border)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`
  const seg = (on: boolean) =>
    `px-2.5 h-7 rounded-md text-[12px] whitespace-nowrap transition-colors duration-150 ${EASE} ${FOCUS} ${
      on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}` : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`

  const Topic = ({ c }: { c: { label: string; color: string } }) => (
    <span className="inline-flex items-center gap-2 text-[13px] whitespace-nowrap text-[var(--text-secondary)]">
      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c.color }} aria-hidden />{c.label}
    </span>
  )
  const Avatar = ({ who }: { who: string }) => (
    <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[12px] font-medium bg-[var(--bg-hover)] text-[var(--text-secondary)] border border-[var(--bg-border)]">
      {who[0]?.toUpperCase()}
    </span>
  )
  const StatusSeg = ({ it, full }: { it: Item; full?: boolean }) => (
    <div className={`${full ? 'flex flex-1' : 'inline-flex'} gap-0.5 p-0.5 rounded-lg bg-[var(--bg-hover)]`} role="group" aria-label="Status">
      {(Object.keys(STATUS_META) as FeedbackStatus[]).map(s => {
        const on = it.status === s
        return (
          <button key={s} onClick={() => !on && changeStatus(it.id, s)} aria-pressed={on} className={`${seg(on)} ${full ? 'flex-1' : ''}`}>
            {STATUS_META[s].admin}
          </button>
        )
      })}
    </div>
  )
  const Actions = ({ it }: { it: Item }) => (
    <div className="flex gap-1.5">
      <button onClick={() => setViewFor(it)} title="Conversation" aria-label="Open conversation"
        className={`${QUIET_ICON} ${it.admin_note ? ACCENT : 'text-[var(--text-secondary)]'}`}>
        <MessageSquare size={16} strokeWidth={1.5} />
      </button>
      <button onClick={() => setDelFor(it)} title="Delete" aria-label="Delete feedback"
        className={`${QUIET_ICON} text-[var(--text-secondary)] hover:text-[#dc2626]`}>
        <Trash2 size={16} strokeWidth={1.5} />
      </button>
    </div>
  )
  const ViewLink = ({ it }: { it: Item }) => (
    <button onClick={() => setViewFor(it)}
      className={`mt-1 text-[13px] rounded ${ACCENT} hover:underline underline-offset-4 ${FOCUS}`}>
      View conversation
    </button>
  )

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-tight font-normal text-[var(--text-primary)]`}>Feedback</h1>
          <p className="text-[14px] mt-1 text-[var(--text-secondary)]">Messages and screenshots from users, visible to admins only</p>
        </div>
        <button onClick={load}
          className={`inline-flex items-center gap-2 h-9 px-3 rounded-lg text-[14px] border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${FOCUS}`}>
          <RefreshCw size={16} strokeWidth={1.5} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </header>

      {/* Counts (click to filter) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-2xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
        {STATS.map(({ key, label, value, dot }) => {
          const on = status === key
          return (
            <button key={label} onClick={() => setStatus(key)} aria-pressed={on}
              className={`relative text-left p-4 sm:p-5 min-w-0 transition-colors duration-150 ${FOCUS} ${on ? 'bg-[var(--bg-card)]' : 'bg-[var(--bg-card)] hover:bg-[var(--bg-hover)]'}`}>
              {on && <span className="absolute inset-x-0 top-0 h-0.5 bg-[#FEA500]" aria-hidden />}
              <p className={`flex items-center gap-2 text-[13px] ${on ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
                {dot && <span className="w-2 h-2 rounded-full" style={{ background: dot }} aria-hidden />}
                {label}
              </p>
              <p className={`${FIG} text-[28px] leading-tight mt-1 text-[var(--text-primary)]`}>{value.toLocaleString()}</p>
            </button>
          )
        })}
      </div>

      {/* Toolbar: search + topic */}
      <div className="flex items-center gap-3 flex-wrap">
        <label className="relative flex-1 min-w-[220px]">
          <Search size={16} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-muted)]" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search message or email" aria-label="Search feedback"
            className="w-full h-9 rounded-lg border pl-9 pr-3 text-[14px] outline-none bg-[var(--bg-card)] border-[var(--bg-border)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#FEA500]" />
        </label>
        <div className="flex gap-1 p-1 rounded-xl overflow-x-auto max-w-full bg-[var(--bg-hover)]" role="group" aria-label="Topic">
          {([['', 'All topics', ''], ...Object.entries(CATEGORY_META).map(([k, v]) => [k, v.label, v.color])] as [string, string, string][])
            .map(([k, label, color]) => {
              const on = cat === k
              return (
                <button key={k || 'all'} onClick={() => setCat(k as '' | FeedbackCategory)} aria-pressed={on}
                  className={`inline-flex items-center gap-2 h-8 px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors duration-150 ${FOCUS} ${
                    on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}` : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                  {color && <span className="w-2 h-2 rounded-full" style={{ background: color }} aria-hidden />}
                  {label}
                </button>
              )
            })}
        </div>
      </div>

      {/* List */}
      {loading && items.length === 0 ? (
        <div className="py-20 flex justify-center"><Loader2 size={20} strokeWidth={1.5} className="animate-spin text-[var(--text-muted)]" /></div>
      ) : shown.length === 0 ? (
        <div className={`${PANEL} py-16 text-center`}>
          <p className={`${serif.className} text-[20px] text-[var(--text-primary)]`}>
            {items.length === 0 ? 'No feedback yet' : 'Nothing matches these filters'}
          </p>
          <p className="text-[13px] mt-1 text-[var(--text-muted)]">
            {items.length === 0 ? 'Messages from users will appear here' : 'Try another status, topic or search'}
          </p>
        </div>
      ) : (
        <>
        {/* Phones: one card per item */}
        <div className="md:hidden space-y-3">
          {shown.map(it => {
            const c   = CATEGORY_META[it.category] ?? CATEGORY_META.other
            const who = it.user_email ?? 'Unknown user'
            return (
              <div key={it.id} className={`${PANEL} p-4 space-y-3`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar who={who} />
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium truncate text-[var(--text-primary)]">{who}</p>
                      <p className="text-[12px] text-[var(--text-muted)]" title={fmtFeedbackDate(it.created_at)}>
                        {timeAgo(it.created_at)}{it.page ? `, ${it.page}` : ''}
                      </p>
                    </div>
                  </div>
                  <Topic c={c} />
                </div>
                <div>
                  <p dir="auto" className="text-[14px] break-words leading-relaxed [&:dir(rtl)]:leading-[2.2] line-clamp-1 text-[var(--text-primary)]">{it.message}</p>
                  <ViewLink it={it} />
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
                <div className="flex items-center gap-2">
                  <StatusSeg it={it} full />
                  <Actions it={it} />
                </div>
              </div>
            )
          })}
          <p className="text-center text-[12px] tabular-nums text-[var(--text-muted)]">Showing {shown.length} of {items.length}</p>
        </div>

        {/* Tablet / desktop: table */}
        <section className={`hidden md:block ${PANEL} overflow-hidden`}>
          <div className="overflow-x-auto p-4 sm:px-5 pb-0">
            <table className="w-full text-[14px] min-w-[980px] border-collapse">
              <thead>
                <tr className="text-left text-[12px] bg-[var(--bg-hover)] text-[var(--text-secondary)]">
                  <th className="px-3 py-2.5 font-normal w-[22%] rounded-l-lg">User</th>
                  <th className="px-3 py-2.5 font-normal w-[10%]">Topic</th>
                  <th className="px-3 py-2.5 font-normal">Message</th>
                  <th className="px-3 py-2.5 font-normal w-[12%]">Screenshots</th>
                  <th className="px-3 py-2.5 font-normal w-[11%]">Received</th>
                  <th className="px-3 py-2.5 font-normal w-[200px]">Status</th>
                  <th className="px-3 py-2.5 font-normal w-[90px] rounded-r-lg"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map(it => {
                  const c  = CATEGORY_META[it.category] ?? CATEGORY_META.other
                  const who = it.user_email ?? 'Unknown user'
                  return (
                    <tr key={it.id} className="align-top border-b border-[var(--bg-border)] last:border-b-0 transition-colors duration-150 hover:bg-[var(--bg-hover)]">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar who={who} />
                          <div className="min-w-0">
                            <p className="font-medium truncate text-[var(--text-primary)]">{who}</p>
                            {it.page && <p className="text-[12px] truncate text-[var(--text-muted)]">{it.page}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3"><Topic c={c} /></td>
                      <td className="px-3 py-3">
                        <p dir="auto" className="break-words leading-relaxed [&:dir(rtl)]:leading-[2.2] line-clamp-1 text-[var(--text-primary)]">{it.message}</p>
                        <ViewLink it={it} />
                      </td>
                      <td className="px-3 py-3">
                        {it.screenshotUrls.length > 0 ? (
                          <div className="flex gap-1.5 flex-wrap">
                            {it.screenshotUrls.map((u, i) => (
                              <button key={u} onClick={() => setPreview(u)}
                                className={`w-10 h-10 rounded-md overflow-hidden border border-[var(--bg-border)] hover:opacity-90 transition-opacity ${FOCUS}`}
                                title={`Screenshot ${i + 1}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={u} alt={`Screenshot ${i + 1}`} className="w-full h-full object-cover" />
                              </button>
                            ))}
                          </div>
                        ) : <span className="text-[13px] text-[var(--text-muted)]">None</span>}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <p className="text-[13px] text-[var(--text-primary)]">{timeAgo(it.created_at)}</p>
                        <p className="text-[12px] text-[var(--text-muted)]">{fmtFeedbackDate(it.created_at)}</p>
                      </td>
                      <td className="px-3 py-3"><StatusSeg it={it} /></td>
                      <td className="px-3 py-3"><Actions it={it} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="px-5 py-3 text-[12px] tabular-nums text-[var(--text-muted)]">
            Showing {shown.length} of {items.length}
          </p>
        </section>
        </>
      )}

      {/* Note editor */}
      {noteFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={() => !busy && setNoteFor(null)}>
          <div className={`${PANEL} w-full max-w-lg p-6 space-y-4`} role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Note to user</h2>
                <p className="text-[13px] mt-0.5 text-[var(--text-secondary)]">
                  {noteFor.user_email ?? 'The user'} will see this note on their feedback
                </p>
              </div>
              <button onClick={() => setNoteFor(null)} aria-label="Close"
                className={`w-8 h-8 -mr-1 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] ${FOCUS}`}>
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
            <div className="rounded-lg px-3 py-2 text-[13px] bg-[var(--bg-hover)] text-[var(--text-secondary)]">
              <span className="text-[var(--text-primary)]">Their message: </span>
              <span className="line-clamp-3">{noteFor.message}</span>
            </div>
            <textarea value={noteText} onChange={e => setNoteText(e.target.value)} rows={5} maxLength={2000} autoFocus
              placeholder="Thanks, this is fixed now. Please refresh the page"
              className="w-full rounded-lg border px-3 py-2.5 text-[14px] resize-none outline-none bg-[var(--bg-card)] border-[var(--bg-border)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#FEA500]" />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] tabular-nums text-[var(--text-muted)]">{noteText.length} / 2000</span>
              <div className="flex gap-2">
                {noteFor.admin_note && (
                  <button onClick={() => saveNote('')} disabled={busy}
                    className={`h-9 px-3 rounded-lg text-[14px] border border-[var(--bg-border)] text-[#dc2626] hover:bg-[var(--bg-hover)] disabled:opacity-50 ${FOCUS}`}>Remove note</button>
                )}
                <button onClick={() => saveNote(noteText)} disabled={busy || !noteText.trim()}
                  className={`inline-flex items-center gap-2 h-9 px-4 rounded-lg text-[14px] font-medium bg-[#FEA500] text-[#1f1300] hover:bg-[#f09c00] transition-colors duration-150 disabled:opacity-50 ${FOCUS}`}>
                  {busy && <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />} Send note
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {delFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={() => !busy && setDelFor(null)}>
          <div className={`${PANEL} w-full max-w-sm p-6`} role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <h2 className={`${serif.className} text-[22px] text-[var(--text-primary)]`}>Delete this feedback?</h2>
            <p className="text-[14px] leading-relaxed mt-2 mb-5 text-[var(--text-secondary)]">
              The message{delFor.screenshotUrls.length ? ' and its screenshots' : ''} will be removed for everyone, including the user. <span className="text-[#dc2626]">This cannot be undone.</span>
            </p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setDelFor(null)} disabled={busy}
                className={`h-9 px-4 rounded-lg text-[14px] border border-[var(--bg-border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] ${FOCUS}`}>
                Cancel
              </button>
              <button onClick={confirmDelete} disabled={busy}
                className={`inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg text-[14px] font-medium text-white bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 ${FOCUS}`}>
                {busy && <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />} Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conversation */}
      {viewFor && (
        <FeedbackThread id={viewFor.id} as="admin" onClose={() => setViewFor(null)}
          title={viewFor.user_email ?? 'Anonymous'}
          subtitle={`${CATEGORY_META[viewFor.category]?.label ?? viewFor.category}${viewFor.page ? `, ${viewFor.page}` : ''}`}
          message={viewFor.message} sentAt={viewFor.created_at} />
      )}

      {/* Full-size screenshot */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75" onClick={() => setPreview(null)}>
          <button className={`absolute top-4 right-4 w-10 h-10 inline-flex items-center justify-center rounded-full bg-white/15 text-white ${FOCUS}`}
            aria-label="Close"><X size={18} strokeWidth={1.5} /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Screenshot" className="max-w-full max-h-full rounded-lg" onClick={e => e.stopPropagation()} />
        </div>
      )}
    </div>
  )
}

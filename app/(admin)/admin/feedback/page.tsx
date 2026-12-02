'use client'

// Admin: every client's feedback, newest first — stats, search, filters by status and topic,
// screenshots, and a status for each item (new / read / resolved).

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  MessageSquareText, RefreshCw, Loader2, X, Search, Inbox,
  Mail, Eye, CheckCircle2, Layers, MapPin, StickyNote, Trash2, Reply, type LucideIcon,
} from 'lucide-react'
import toast from 'react-hot-toast'
import FeedbackThread from '@/components/feedback/FeedbackThread'
import { CATEGORY_META, STATUS_META, fmtFeedbackDate, type FeedbackCategory, type FeedbackStatus } from '@/lib/feedback/meta'

type Item = {
  id: string; user_email: string | null; category: FeedbackCategory; message: string; page: string | null
  status: FeedbackStatus; created_at: string; screenshotUrls: string[]
  admin_note: string | null; admin_note_at: string | null
}

const AVATAR_COLORS = ['#FEA500', '#2563eb', '#16a34a', '#7c3aed', '#db2777', '#0891b2']
const avatarColor = (s: string) => AVATAR_COLORS[[...s].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_COLORS.length]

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

  const STATS: { key: '' | FeedbackStatus; label: string; value: number; color: string; icon: LucideIcon }[] = [
    { key: '',         label: 'Total',     value: counts.all,      color: '#FEA500', icon: Layers },
    { key: 'new',      label: 'New',       value: counts.new,      color: STATUS_META.new.color,      icon: Mail },
    { key: 'read',     label: 'In review', value: counts.read,     color: STATUS_META.read.color,     icon: Eye },
    { key: 'resolved', label: 'Resolved',  value: counts.resolved, color: STATUS_META.resolved.color, icon: CheckCircle2 },
  ]

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff', boxShadow: '0 6px 18px rgba(254,165,0,0.28)' }}>
            <MessageSquareText size={21} strokeWidth={2.2} />
          </span>
          <div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>Client Feedback</h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Messages and screenshots from users · visible to admins only
            </p>
          </div>
        </div>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold"
          style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)', background: 'var(--bg-card)' }}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Stats (click to filter) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {STATS.map(({ key, label, value, color, icon: Icon }) => {
          const on = status === key
          return (
            <button key={label} onClick={() => setStatus(key)}
              className="text-left rounded-xl border p-3 sm:p-4 flex items-center gap-3 transition-all min-w-0"
              style={{
                background: 'var(--bg-card)',
                borderColor: on ? color : 'var(--bg-border)',
                boxShadow: on ? `0 0 0 3px ${color}22` : 'none',
              }}>
              <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${color}1c`, color }}>
                <Icon size={19} strokeWidth={2.2} />
              </span>
              <div>
                <p className="text-2xl font-bold leading-none font-number" style={{ color: 'var(--text-primary)' }}>{value}</p>
                <p className="text-xs mt-1 font-medium" style={{ color: 'var(--text-secondary)' }}>{label}</p>
              </div>
            </button>
          )
        })}
      </div>

      {/* Toolbar: search + topic */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search message or email…"
            className="w-full rounded-xl border pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#FEA500]"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--bg-border)', color: 'var(--text-primary)' }} />
        </div>
        <div className="flex gap-1 p-1 rounded-xl overflow-x-auto max-w-full" style={{ background: 'var(--bg-hover)', border: '1px solid var(--bg-border)' }}>
          {([['', 'All topics', '#FEA500'], ...Object.entries(CATEGORY_META).map(([k, v]) => [k, v.label, v.color])] as [string, string, string][])
            .map(([k, label, color]) => (
              <button key={k || 'all'} onClick={() => setCat(k as '' | FeedbackCategory)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors"
                style={cat === k ? { background: color, color: '#fff' } : { color: 'var(--text-secondary)' }}>
                {label}
              </button>
            ))}
        </div>
      </div>

      {/* List */}
      {loading && items.length === 0 ? (
        <div className="py-20 flex justify-center"><Loader2 size={22} className="animate-spin" style={{ color: '#FEA500' }} /></div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border py-16 text-center" style={{ borderColor: 'var(--bg-border)', background: 'var(--bg-card)' }}>
          <Inbox size={30} className="mx-auto mb-2" style={{ color: 'var(--text-muted)' }} />
          <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            {items.length === 0 ? 'No feedback yet' : 'Nothing matches these filters'}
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
              <div key={it.id} className="rounded-xl border p-4 space-y-3"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--bg-border)' }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold text-white"
                      style={{ background: avatarColor(who) }}>{who[0]?.toUpperCase()}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{who}</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }} title={fmtFeedbackDate(it.created_at)}>
                        {timeAgo(it.created_at)}{it.page ? ` · ${it.page}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0" style={{ background: `${c.color}1f`, color: c.color }}>
                    {c.label}
                  </span>
                </div>
                <p dir="auto" className="text-sm break-words leading-relaxed [&:dir(rtl)]:leading-[2.2] line-clamp-1" style={{ color: 'var(--text-primary)' }}>{it.message}</p>
                {(

                  <button onClick={() => setViewFor(it)}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold hover:underline" style={{ color: '#d97706' }}>
                    <Eye size={12} /> View conversation
                  </button>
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
                <div className="flex items-center gap-2">
                <div className="flex-1 flex gap-0.5 p-0.5 rounded-lg" style={{ background: 'var(--bg-hover)' }}>
                  {(Object.keys(STATUS_META) as FeedbackStatus[]).map(s => {
                    const on = it.status === s
                    return (
                      <button key={s} onClick={() => !on && changeStatus(it.id, s)}
                        className="flex-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors"
                        style={on ? { background: STATUS_META[s].color, color: '#fff' } : { color: 'var(--text-secondary)' }}>
                        {STATUS_META[s].admin}
                      </button>
                    )
                  })}
                </div>
                <div className="flex gap-1.5">
                          <button onClick={() => setViewFor(it)} title="Conversation"
                            className="p-1.5 rounded-lg border transition-colors hover:border-[#FEA500]"
                            style={{ borderColor: 'var(--bg-border)', color: it.admin_note ? '#d97706' : 'var(--text-secondary)' }}>
                            <StickyNote size={14} />
                          </button>
                          <button onClick={() => setDelFor(it)} title="Delete"
                            className="p-1.5 rounded-lg border transition-colors hover:border-red-500 hover:text-red-500"
                            style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)' }}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                </div>
              </div>
            )
          })}
          <p className="text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>Showing {shown.length} of {items.length}</p>
        </div>

        {/* Tablet / desktop: table */}
        <div className="hidden md:block rounded-xl border overflow-hidden" style={{ borderColor: 'var(--bg-border)', background: 'var(--bg-card)' }}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[980px]">
              <thead>
                <tr className="text-left text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)', background: 'var(--bg-hover)' }}>
                  <th className="px-4 py-3 w-[22%]">User</th>
                  <th className="px-4 py-3 w-[10%]">Topic</th>
                  <th className="px-4 py-3">Message</th>
                  <th className="px-4 py-3 w-[12%]">Screenshots</th>
                  <th className="px-4 py-3 w-[11%]">Received</th>
                  <th className="px-4 py-3 w-[190px]">Status</th>
                  <th className="px-4 py-3 w-[90px]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(it => {
                  const c  = CATEGORY_META[it.category] ?? CATEGORY_META.other
                  const who = it.user_email ?? 'Unknown user'
                  return (
                    <tr key={it.id} className="align-top border-t transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ borderColor: 'var(--bg-border)' }}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold text-white"
                            style={{ background: avatarColor(who) }}>
                            {who[0]?.toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{who}</p>
                            {it.page && (
                              <p className="flex items-center gap-1 text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                                <MapPin size={10} /> {it.page}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap"
                          style={{ background: `${c.color}1f`, color: c.color }}>
                          {c.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p dir="auto" className="break-words leading-relaxed [&:dir(rtl)]:leading-[2.2] line-clamp-1" style={{ color: 'var(--text-primary)' }}>{it.message}</p>
                        {(

                  <button onClick={() => setViewFor(it)}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold hover:underline" style={{ color: '#d97706' }}>
                    <Eye size={12} /> View conversation
                  </button>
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
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{timeAgo(it.created_at)}</p>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{fmtFeedbackDate(it.created_at)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="inline-flex gap-0.5 p-0.5 rounded-lg" style={{ background: 'var(--bg-hover)' }}>
                          {(Object.keys(STATUS_META) as FeedbackStatus[]).map(s => {
                            const on = it.status === s
                            return (
                              <button key={s} onClick={() => !on && changeStatus(it.id, s)}
                                className="px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors"
                                style={on ? { background: STATUS_META[s].color, color: '#fff' } : { color: 'var(--text-secondary)' }}>
                                {STATUS_META[s].admin}
                              </button>
                            )
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1.5">
                          <button onClick={() => setViewFor(it)} title="Conversation"
                            className="p-1.5 rounded-lg border transition-colors hover:border-[#FEA500]"
                            style={{ borderColor: 'var(--bg-border)', color: it.admin_note ? '#d97706' : 'var(--text-secondary)' }}>
                            <StickyNote size={14} />
                          </button>
                          <button onClick={() => setDelFor(it)} title="Delete"
                            className="p-1.5 rounded-lg border transition-colors hover:border-red-500 hover:text-red-500"
                            style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)' }}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-2.5 text-[11px] border-t" style={{ borderColor: 'var(--bg-border)', color: 'var(--text-muted)' }}>
            Showing {shown.length} of {items.length}
          </p>
        </div>
        </>
      )}

      {/* Note editor */}
      {noteFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }}
          onClick={() => !busy && setNoteFor(null)}>
          <div className="w-full max-w-lg rounded-2xl shadow-2xl p-5 space-y-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }}
            onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  <StickyNote size={17} style={{ color: '#FEA500' }} /> Note to user
                </p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {noteFor.user_email ?? 'The user'} will see this note on their feedback.
                </p>
              </div>
              <button onClick={() => setNoteFor(null)} className="p-1 rounded" style={{ color: 'var(--text-secondary)' }}><X size={16} /></button>
            </div>
            <div className="rounded-lg px-3 py-2 text-xs" style={{ background: 'var(--bg-hover)', color: 'var(--text-secondary)' }}>
              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>Their message: </span>
              <span className="line-clamp-3">{noteFor.message}</span>
            </div>
            <textarea value={noteText} onChange={e => setNoteText(e.target.value)} rows={5} maxLength={2000} autoFocus
              placeholder="e.g. Thanks! We have fixed this, please refresh the page."
              className="w-full rounded-xl border px-3 py-2.5 text-sm resize-none focus:outline-none focus:border-[#FEA500]"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--bg-border)', color: 'var(--text-primary)' }} />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{noteText.length} / 2000</span>
              <div className="flex gap-2">
                {noteFor.admin_note && (
                  <button onClick={() => saveNote('')} disabled={busy}
                    className="px-3 py-2 rounded-lg text-xs font-semibold border disabled:opacity-50"
                    style={{ borderColor: 'var(--bg-border)', color: '#dc2626' }}>Remove note</button>
                )}
                <button onClick={() => saveNote(noteText)} disabled={busy || !noteText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg,#FEA500,#986300)', color: '#fff' }}>
                  {busy ? <Loader2 size={13} className="animate-spin" /> : <Reply size={13} />} Send note
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {delFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }}
          onClick={() => !busy && setDelFor(null)}>
          <div className="w-full max-w-sm rounded-2xl shadow-2xl p-5 text-center" style={{ background: 'var(--bg-card)', border: '1px solid var(--bg-border)' }}
            onClick={e => e.stopPropagation()}>
            <span className="mx-auto mb-3 w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: 'rgba(220,38,38,0.12)', color: '#dc2626' }}>
              <Trash2 size={22} />
            </span>
            <p className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Delete this feedback?</p>
            <p className="text-xs mt-1 mb-5" style={{ color: 'var(--text-secondary)' }}>
              The message{delFor.screenshotUrls.length ? ' and its screenshots' : ''} will be permanently removed for everyone, including the user. This cannot be undone.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setDelFor(null)} disabled={busy}
                className="flex-1 py-2 rounded-lg text-sm font-semibold border" style={{ borderColor: 'var(--bg-border)', color: 'var(--text-secondary)' }}>
                Cancel
              </button>
              <button onClick={confirmDelete} disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
                style={{ background: '#dc2626' }}>
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conversation */}
      {viewFor && (
        <FeedbackThread id={viewFor.id} as="admin" onClose={() => setViewFor(null)}
          title={viewFor.user_email ?? 'Anonymous'}
          subtitle={`${CATEGORY_META[viewFor.category]?.label ?? viewFor.category}${viewFor.page ? ` · ${viewFor.page}` : ''}`}
          message={viewFor.message} sentAt={viewFor.created_at} />
      )}

      {/* Full-size screenshot */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.75)' }} onClick={() => setPreview(null)}>
          <button className="absolute top-4 right-4 p-2 rounded-full" style={{ background: 'rgba(255,255,255,0.15)', color: '#fff' }}
            aria-label="Close"><X size={18} /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Screenshot" className="max-w-full max-h-full rounded-lg shadow-2xl" onClick={e => e.stopPropagation()} />
        </div>
      )}
    </div>
  )
}

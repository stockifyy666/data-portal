// POST /api/feedback — a logged-in user sends feedback (message + up to 5 screenshots).
// GET returns only the caller's own feedback (with status); admins see everyone's
// (via /api/admin/feedback). Writes use the service role; the table has no RLS policies.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'

const MAX_FILES = 5
const MAX_BYTES = 5 * 1024 * 1024
const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }

// GET /api/feedback — the logged-in user's OWN feedback only (with status), newest first.
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const service = createServiceClient()
  const { data, error } = await service.from('feedback')
    .select('id, category, message, screenshots, status, created_at, admin_note, admin_note_at')
    .eq('user_id', user.id)                       // never another user's rows
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const rows = data ?? []
  const paths = rows.flatMap((r: any) => r.screenshots ?? [])
  const urlOf: Record<string, string> = {}
  if (paths.length) {
    const { data: signed } = await service.storage.from('feedback').createSignedUrls(paths, 3600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) urlOf[s.path] = s.signedUrl
  }
  return NextResponse.json({
    feedback: rows.map(({ screenshots, ...r }: any) => ({
      ...r, screenshotUrls: (screenshots ?? []).map((p: string) => urlOf[p]).filter(Boolean),
    })),
  })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let form: FormData
  try { form = await req.formData() } catch { return NextResponse.json({ error: 'Invalid form' }, { status: 400 }) }

  const message = String(form.get('message') ?? '').trim()
  const page    = String(form.get('page') ?? '').slice(0, 200) || null
  const rawCat  = String(form.get('category') ?? '')
  const category = ['bug', 'data', 'idea', 'other'].includes(rawCat) ? rawCat : 'other'
  if (!message)              return NextResponse.json({ error: 'Please write a message' }, { status: 400 })
  if (message.length > 5000) return NextResponse.json({ error: 'Message is too long (max 5000 characters)' }, { status: 400 })

  const files = form.getAll('screenshots').filter((f): f is File => f instanceof File && f.size > 0)
  if (files.length > MAX_FILES) return NextResponse.json({ error: `Up to ${MAX_FILES} screenshots` }, { status: 400 })
  for (const f of files) {
    if (!TYPES[f.type])     return NextResponse.json({ error: `${f.name}: only PNG, JPG, WEBP or GIF images` }, { status: 400 })
    if (f.size > MAX_BYTES) return NextResponse.json({ error: `${f.name}: max 5 MB per image` }, { status: 400 })
  }

  const service = createServiceClient()
  const id = crypto.randomUUID()
  const paths: string[] = []
  for (const [i, f] of files.entries()) {
    const path = `${user.id}/${id}/${i + 1}.${TYPES[f.type]}`
    const { error } = await service.storage.from('feedback')
      .upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type, upsert: false })
    if (error) {
      if (paths.length) await service.storage.from('feedback').remove(paths)
      console.error('[feedback] upload failed:', error.message)
      return NextResponse.json({ error: 'Could not upload screenshots' }, { status: 500 })
    }
    paths.push(path)
  }

  const { error } = await service.from('feedback').insert({
    id, user_id: user.id, user_email: user.email ?? null, category, message, screenshots: paths, page,
  })
  if (error) {
    if (paths.length) await service.storage.from('feedback').remove(paths)
    console.error('[feedback] insert failed:', error.message)
    return NextResponse.json({ error: 'Could not save feedback' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}

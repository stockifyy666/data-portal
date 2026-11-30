// Admin only: list all feedback (with 1-hour signed screenshot URLs) and update status.
//   GET   /api/admin/feedback?status=new|read|resolved
//   PATCH /api/admin/feedback   { id, status }

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'

const STATUSES = ['new', 'read', 'resolved']

async function isAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = user?.app_metadata?.role as string | undefined
  return !!user && (role === 'admin' || role === 'superadmin')
}

export async function GET(req: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const status = req.nextUrl.searchParams.get('status')

  const service = createServiceClient()
  let q = service.from('feedback').select('*').order('created_at', { ascending: false }).limit(200)
  if (status && STATUSES.includes(status)) q = q.eq('status', status)
  const { data, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const rows = data ?? []
  const allPaths = rows.flatMap((r: any) => r.screenshots ?? [])
  const urlOf: Record<string, string> = {}
  if (allPaths.length) {
    const { data: signed } = await service.storage.from('feedback').createSignedUrls(allPaths, 3600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) urlOf[s.path] = s.signedUrl
  }

  return NextResponse.json({
    feedback: rows.map((r: any) => ({
      ...r,
      screenshotUrls: (r.screenshots ?? []).map((p: string) => urlOf[p]).filter(Boolean),
    })),
  })
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id, status } = await req.json().catch(() => ({}))
  if (!id || !STATUSES.includes(status)) return NextResponse.json({ error: 'Invalid input' }, { status: 400 })

  const { error } = await createServiceClient().from('feedback').update({ status }).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}

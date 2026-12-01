// Conversation on one feedback item (migration 013).
//   GET  /api/feedback/:id/messages            → { messages }
//   POST /api/feedback/:id/messages  { body }  → { message }
// Allowed: the user who sent the feedback, or an admin. Admin posts are marked 'admin'.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'

async function access(id: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const role = user.app_metadata?.role as string | undefined
  const admin = role === 'admin' || role === 'superadmin'
  const service = createServiceClient()
  const { data: fb } = await service.from('feedback').select('id, user_id').eq('id', id).single()
  if (!fb || (!admin && fb.user_id !== user.id)) return null
  return { user, admin, service }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const a = await access(id)
  if (!a) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { data, error } = await a.service.from('feedback_messages')
    .select('id, author, author_email, body, created_at')
    .eq('feedback_id', id).order('created_at', { ascending: true }).limit(500)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  // Emails are never sent to the browser in a conversation
  const messages = (data ?? []).map(m => ({ ...m, author_email: null }))
  return NextResponse.json({ messages })
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const a = await access(id)
  if (!a) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { body } = await req.json().catch(() => ({}))
  const text = String(body ?? '').trim()
  if (!text)              return NextResponse.json({ error: 'Write a message' }, { status: 400 })
  if (text.length > 5000) return NextResponse.json({ error: 'Message is too long (max 5000 characters)' }, { status: 400 })

  const { data, error } = await a.service.from('feedback_messages')
    .insert({ feedback_id: id, author: a.admin ? 'admin' : 'user', author_email: a.user.email ?? null, body: text })
    .select('id, author, body, created_at').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // A user follow-up re-opens the item for the team; an admin reply marks it read
  if (a.admin) await a.service.from('feedback').update({ status: 'read' }).eq('id', id).eq('status', 'new')
  else         await a.service.from('feedback').update({ status: 'new' }).eq('id', id).neq('status', 'new')
  return NextResponse.json({ message: data })
}

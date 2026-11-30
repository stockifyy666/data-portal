// Presence heartbeat: logged-in pages POST here every ~60 s while visible.
//   POST /api/presence  → records "last active" for the current user in Redis
// Stored as one Redis hash  presence:users  { userId: epoch-ms }.

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { redis } from '@/lib/redis/client'

export const dynamic = 'force-dynamic'
const PRESENCE_KEY = 'presence:users'

export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    await redis.hset(PRESENCE_KEY, { [user.id]: Date.now() })
  } catch { /* presence is best-effort */ }
  return NextResponse.json({ ok: true })
}

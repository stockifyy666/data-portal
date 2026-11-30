// Admin only: last-active times for all users.
//   GET /api/admin/presence → { now, seen: { userId: epoch-ms } }
// Entries older than 30 days are pruned on read.

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { redis } from '@/lib/redis/client'

export const dynamic = 'force-dynamic'
const KEY = 'presence:users'
const PRUNE_MS = 30 * 86_400_000

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = user?.app_metadata?.role as string | undefined
  if (!user || (role !== 'admin' && role !== 'superadmin')) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const now = Date.now()
  const seen: Record<string, number> = {}
  try {
    const raw = (await redis.hgetall<Record<string, number | string>>(KEY)) ?? {}
    const stale: string[] = []
    for (const [id, v] of Object.entries(raw)) {
      const t = Number(v)
      if (!t || now - t > PRUNE_MS) stale.push(id)
      else seen[id] = t
    }
    if (stale.length) await redis.hdel(KEY, ...stale)
  } catch { /* Redis down: report nobody online */ }

  return NextResponse.json({ now, seen }, { headers: { 'Cache-Control': 'no-store' } })
}

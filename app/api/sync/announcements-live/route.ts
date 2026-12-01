// Every 15 min during the PSX working day (Mon–Fri 09:00–18:59 PKT):
// market-wide announcements feed → `announcements` table (per company).
// Usually 1 CS call per run (2–4 only on very busy minutes) ≈ 40 calls/day.
// The hourly /api/sync/live-content still runs (news + announcements) outside these hours.
// Auth: Authorization: Bearer <CRON_SECRET>  or  ?secret=<CRON_SECRET>

import { NextRequest, NextResponse } from 'next/server'
import { cronUnauthorized }          from '@/lib/utils/cronAuth'
import { syncAllAnnouncements }      from '@/lib/announcements/sync'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const denied = cronUnauthorized(req)
  if (denied) return denied
  try {
    const announcements = await syncAllAnnouncements()
    console.log('[Sync] announcements-live', announcements)
    return NextResponse.json({ ok: true, announcements })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[Sync] announcements-live', msg)
    return NextResponse.json({ ok: false, error: msg }, { status: 500 })
  }
}

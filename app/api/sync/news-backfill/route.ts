// MANUAL, one-time (run it yourself): pull older news from Capital Stake into our archive
// (Supabase news_items), so "All time" on the News page reaches further back.
// The hourly /api/sync/live-content keeps new stories coming after that.
//
//   /api/sync/news-backfill?secret=<CRON_SECRET>
//     &scope=both|market|general   which feed (default both)
//     &pages=20                    pages per feed per run, 50 stories each (max 40)
//     &offset=0                    where to start; use "next" from the last run to continue
//
// Each page is 1 Capital Stake call (counted under News on /admin/api-usage).
// Stops early when a feed runs out, and stops everything on 401/403.
// Auth: Authorization: Bearer <CRON_SECRET>  or  ?secret=<CRON_SECRET>

import { NextRequest, NextResponse } from 'next/server'
import { csUatGet, CapitalStakeError } from '@/lib/capitalstake/client'
import { CS_ENDPOINTS }              from '@/lib/capitalstake/endpoints'
import { trackChartAPICall }         from '@/lib/utils/rateLimit'
import { cronUnauthorized }          from '@/lib/utils/cronAuth'
import { archiveNews, type NewsScope } from '@/lib/news/archive'

export const dynamic     = 'force-dynamic'
export const maxDuration = 300

const COUNT = 50
const GAP_MS = 260   // stay well under 5 requests/second

type Raw = Record<string, any>

// Same field mapping the News page uses for the market feed
function normalise(item: Raw) {
  let image = item.image ?? item.thumbnail ?? item.image_url ?? item.imageUrl ?? item.img ?? ''
  if (!image && typeof item.description === 'string') {
    const m = item.description.match(/<img[^>]+src="([^"]+)"/i)
    if (m) image = m[1]
  }
  return {
    title:       item.title ?? item.heading ?? '',
    date:        item.date ?? item.created_at ?? '',
    description: item.description ?? item.summary ?? '',
    link:        item.link ?? item.url ?? '',
    image,
    source:      item.source ?? item.publisher ?? 'PSX News',
  }
}

async function runFeed(scope: NewsScope, offset: number, pages: number) {
  const r = { scope, pages: 0, fetched: 0, oldest: '' as string, next: offset as number | null, error: '' }
  for (let p = 0; p < pages; p++) {
    const url = scope === 'market'
      ? CS_ENDPOINTS.COMPANY_NEWS('GENERIC', r.next!, COUNT)
      : CS_ENDPOINTS.NEWS_GENERAL(r.next!, COUNT)
    await trackChartAPICall(`GET /3.0/news/${scope === 'market' ? 'company?symbol=GENERIC' : 'general'} [backfill]`)
    const res  = await csUatGet<{ data: Raw[] }>(url)
    const list = (res?.data ?? []).map(normalise).filter(n => n.title && n.link)
    r.pages++
    if (list.length === 0) { r.next = null; break }          // feed has no more history
    await archiveNews(scope, list)
    r.fetched += list.length
    const dates = list.map(n => n.date).filter(Boolean).sort()
    if (dates[0] && (!r.oldest || dates[0] < r.oldest)) r.oldest = dates[0]
    r.next = r.next! + COUNT
    if ((res?.data ?? []).length < COUNT) { r.next = null; break }
    await new Promise(res => setTimeout(res, GAP_MS))
  }
  return r
}

export async function GET(req: NextRequest) {
  const denied = cronUnauthorized(req)
  if (denied) return denied

  const sp     = req.nextUrl.searchParams
  const which  = sp.get('scope') ?? 'both'
  const pages  = Math.min(Math.max(Number(sp.get('pages')) || 20, 1), 40)
  const offset = Math.max(Number(sp.get('offset')) || 0, 0)
  const scopes: NewsScope[] = which === 'market' ? ['market'] : which === 'general' ? ['general'] : ['market', 'general']

  const results = []
  for (const scope of scopes) {
    try {
      results.push(await runFeed(scope, offset, pages))
    } catch (err) {
      const status = err instanceof CapitalStakeError ? err.status : 0
      results.push({ scope, error: err instanceof Error ? err.message : String(err), status })
      if (status === 401 || status === 403) break             // credentials problem: stop, don't burn calls
    }
  }
  return NextResponse.json({ ok: results.every(r => !('status' in r)), pages, offset, results })
}

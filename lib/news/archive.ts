// Rolling news archive (Supabase `news_items`, migration 006).
//   archiveNews()  — store articles once (keyed by link)
//   getArchived()       — read stored articles for "today" (PKT), the last 7 days, or the newest "all"
//   getArchivedBefore() — older pages for "All time" (Load older stories)
// Stories are kept indefinitely (no automatic deletion). If the Capital Stake licence ever
// ends, all stored news must be purged within 14 days: truncate public.news_items.

import { createServiceClient } from '@/lib/supabase/service'

export type NewsScope = 'market' | 'general'
export type ArchivedNews = {
  title: string; description: string; link: string; image: string; source: string; date: string
}

export const NEWS_PAGE = 200   // stories per "All time" page
const PKT_MS    = 5 * 3600e3

type RawNews = { title?: string; description?: string; link?: string; image?: string; source?: string; date?: string }

export async function archiveNews(scope: NewsScope, items: RawNews[]): Promise<void> {
  const rows = items
    .map(i => ({
      link:         (i.link ?? '').trim(),
      scope,
      title:        (i.title ?? '').trim(),
      description:  (i.description ?? '').replace(/<[^>]*>/g, '').slice(0, 400),
      image:        i.image ?? '',
      source:       i.source ?? '',
      published_at: i.date ? new Date(i.date).toISOString() : '',
    }))
    // valid link + title + date
    .filter(r => r.link && r.title && r.published_at && !Number.isNaN(Date.parse(r.published_at)))
  if (!rows.length) return
  try {
    // Keyed by (link, scope): the same article can live in both the market and general feeds (migration 009)
    await createServiceClient().from('news_items').upsert(rows, { onConflict: 'link,scope', ignoreDuplicates: true })
  } catch (err) {
    console.error('[news archive] store failed:', err instanceof Error ? err.message : err)
  }
}

/** Start of today in Pakistan time, as a UTC ISO string. */
function startOfTodayPKT(): string {
  const pkt = new Date(Date.now() + PKT_MS)
  pkt.setUTCHours(0, 0, 0, 0)
  return new Date(pkt.getTime() - PKT_MS).toISOString()
}

export async function getArchived(scope: NewsScope, range: 'today' | 'week' | 'all'): Promise<ArchivedNews[]> {
  let q = createServiceClient()
    .from('news_items')
    .select('title, description, link, image, source, published_at')
    .eq('scope', scope)
  if (range === 'today') q = q.gte('published_at', startOfTodayPKT())
  if (range === 'week')  q = q.gte('published_at', new Date(Date.now() - 7 * 86_400e3).toISOString())
  // "all" = the newest page; older pages come from getArchivedBefore()
  const { data, error } = await q.order('published_at', { ascending: false }).limit(range === 'all' ? NEWS_PAGE : 300)
  if (error) throw new Error(error.message)
  return (data ?? []).map(r => ({
    title: r.title, description: r.description, link: r.link, image: r.image, source: r.source, date: r.published_at,
  }))
}

/** One page of stored stories published before `before` (ISO), newest first. */
export async function getArchivedBefore(scope: NewsScope, before: string, limit = NEWS_PAGE): Promise<ArchivedNews[]> {
  const { data, error } = await createServiceClient()
    .from('news_items')
    .select('title, description, link, image, source, published_at')
    .eq('scope', scope)
    // lte, not lt: stories sharing the boundary timestamp aren't skipped (the page drops repeats by link)
    .lte('published_at', before)
    .order('published_at', { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 500))
  if (error) throw new Error(error.message)
  return (data ?? []).map(r => ({
    title: r.title, description: r.description, link: r.link, image: r.image, source: r.source, date: r.published_at,
  }))
}

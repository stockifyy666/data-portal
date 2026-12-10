import { NextResponse, type NextRequest } from 'next/server'
import { getArchivedBefore, NEWS_PAGE } from '@/lib/news/archive'
import { dedupeNews }                   from '@/lib/news/dedupe'

// "All time" → Load older stories. Reads only our stored archive (Supabase news_items),
// never Capital Stake, so paging back costs no API calls.
//   ?scope=market|general&before=<ISO date of the oldest story shown>
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const scope  = req.nextUrl.searchParams.get('scope') === 'general' ? 'general' : 'market'
  const before = req.nextUrl.searchParams.get('before') ?? ''
  if (!before || Number.isNaN(Date.parse(before))) {
    return NextResponse.json({ error: 'before (ISO date) is required' }, { status: 400 })
  }
  try {
    const page = await getArchivedBefore(scope, new Date(before).toISOString(), NEWS_PAGE)
    // A full page means there may be more behind it
    return NextResponse.json({ data: dedupeNews(page), more: page.length === NEWS_PAGE })
  } catch (err) {
    console.error('[API /market/news/older]', err instanceof Error ? err.message : err)
    return NextResponse.json({ data: [], more: false })
  }
}

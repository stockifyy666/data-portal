import { NextRequest, NextResponse } from 'next/server'
import { createServerClient }        from '@supabase/ssr'
import { createServiceClient }       from '@/lib/supabase/service'
import { cookies }                   from 'next/headers'

// Admin: wipe one user's whole portfolio (holdings, sales, splits, dividends, cash).
// Deleting their portfolio rows removes everything under them (on delete cascade);
// the app makes a fresh empty portfolio the next time they use it.
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
    )
    const { data: { user } } = await supabase.auth.getUser()
    const role = user?.app_metadata?.role as string | undefined
    if (!user || (role !== 'admin' && role !== 'superadmin')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { userId } = await req.json()
    if (!userId || typeof userId !== 'string') {
      return NextResponse.json({ error: 'userId required' }, { status: 400 })
    }

    const service = createServiceClient()

    // Admins cannot touch a superadmin's data
    const { data: targetAuth } = await service.auth.admin.getUserById(userId)
    if (!targetAuth?.user) return NextResponse.json({ error: 'User not found' }, { status: 404 })
    const { data: prof } = await service.from('profiles').select('role').eq('id', userId).maybeSingle()
    const targetIsSuper = targetAuth.user.app_metadata?.role === 'superadmin' || prof?.role === 'superadmin'
    if (targetIsSuper && role !== 'superadmin' && userId !== user.id) {
      return NextResponse.json({ error: 'Only superadmins can reset a superadmin portfolio' }, { status: 403 })
    }

    const { count, error } = await service.from('portfolios').delete({ count: 'exact' }).eq('user_id', userId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    console.info(`[admin] portfolio reset for ${userId} by ${user.id} (${count ?? 0} portfolio rows)`)
    return NextResponse.json({ success: true, portfolios: count ?? 0 })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

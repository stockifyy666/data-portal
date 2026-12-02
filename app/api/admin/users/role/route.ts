import { createServerClient } from '@supabase/ssr'
import { createServiceClient } from '@/lib/supabase/service'
import { cookies }             from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'

// Live / per-user data: always run on request, never prerender at build time
export const dynamic = 'force-dynamic'

const VALID_ROLES = ['user', 'admin', 'superadmin']

export async function PATCH(request: NextRequest) {
  const cookieStore = await cookies()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await supabase.auth.getUser()
  const callerRole = user?.app_metadata?.role as string | undefined

  if (!user || (callerRole !== 'admin' && callerRole !== 'superadmin')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { userId, role } = await request.json()

  if (!userId || !VALID_ROLES.includes(role)) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  if (callerRole === 'admin' && role === 'superadmin') {
    return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
  }
  // Nobody changes their own role here (prevents accidental self-lockout / self-promotion)
  if (userId === user.id) {
    return NextResponse.json({ error: 'You cannot change your own role' }, { status: 400 })
  }

  const service = createServiceClient()

  // Check the target's CURRENT role — admins cannot change a superadmin's role
  const { data: target, error: targetErr } = await service.auth.admin.getUserById(userId)
  if (targetErr || !target?.user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }
  const { data: prof } = await service.from('profiles').select('role').eq('id', userId).maybeSingle()
  const targetIsSuper = target.user.app_metadata?.role === 'superadmin' || prof?.role === 'superadmin'
  if (targetIsSuper && callerRole !== 'superadmin') {
    return NextResponse.json({ error: 'Only superadmins can change a superadmin\'s role' }, { status: 403 })
  }

  // Update app_metadata in auth.users — this is what the JWT reads
  const { error: authError } = await service.auth.admin.updateUserById(userId, {
    app_metadata: { role },
  })
  if (authError) {
    return NextResponse.json({ error: authError.message }, { status: 500 })
  }

  // Also upsert profiles row so it stays in sync
  await service.from('profiles').upsert({ id: userId, role })

  return NextResponse.json({ success: true })
}

import { cookies }            from 'next/headers'
import { redirect }           from 'next/navigation'
import { createServerClient } from '@supabase/ssr'
import { createServiceClient } from '@/lib/supabase/service'
import { listAllAuthUsers }    from '@/lib/supabase/allUsers'
import CreateUserModal         from './CreateUserModal'
import UsersTable              from './UsersTable'
import { serif }               from '@/lib/ui/editorial'

// Reads the login cookies on every request — never prerender
export const dynamic = 'force-dynamic'

export default async function UsersPage() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } }
  )
  const { data: { user } } = await supabase.auth.getUser()
  const currentRole = user?.app_metadata?.role as string | undefined
  const currentId   = user?.id ?? ''
  if (!user || (currentRole !== 'admin' && currentRole !== 'superadmin')) redirect('/dashboard')

  const service = createServiceClient()
  // Both sources return at most 1000 rows per call, so read every page
  // (a single call froze every count at 1000 once sign-ups passed that).
  type Profile = { id: string; full_name: string | null; username: string | null; role: string | null; is_active: boolean | null; created_at: string }
  const loadProfiles = async () => {
    const out: Profile[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await service.from('profiles')
        .select('id, full_name, username, role, is_active, created_at').order('id').range(from, from + 999)
      if (error || !data?.length) break
      out.push(...(data as Profile[]))
      if (data.length < 1000) break
    }
    return out
  }
  const [profiles, authUsers] = await Promise.all([loadProfiles(), listAllAuthUsers(service)])

  const profileMap = new Map(profiles.map(p => [p.id, p]))

  // Use auth.users as source of truth, enrich with profiles data
  const users = authUsers
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map(u => {
      const p = profileMap.get(u.id)
      return {
        id:           u.id,
        email:        u.email ?? '—',
        full_name:    p?.full_name || u.user_metadata?.full_name || u.user_metadata?.name || '—',
        role:         (u.app_metadata?.role as string) || p?.role || 'user',
        is_active:    p?.is_active ?? true,
        last_sign_in: u.last_sign_in_at ?? null,
        created_at:   u.created_at,
        provider:     u.app_metadata?.provider ?? 'email',
      }
    })

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-tight font-normal text-[var(--text-primary)]`}>Users</h1>
          <p className="text-[14px] mt-1 text-[var(--text-secondary)]">Accounts, roles and access</p>
        </div>
        <CreateUserModal viewerRole={currentRole!} />
      </header>

      <UsersTable users={users} viewerRole={currentRole!} viewerId={currentId} />

    </div>
  )
}

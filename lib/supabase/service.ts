import { createClient } from '@supabase/supabase-js'

// Next.js 14 caches server-side fetch() calls in its Data Cache by default, and
// supabase-js reads the database through fetch(). Without `cache: 'no-store'` an
// old database response can be served long after the rows changed (e.g. payouts
// still showing after they were deleted). Always read fresh rows.
const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' })

export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth:   { autoRefreshToken: false, persistSession: false },
      global: { fetch: noStoreFetch },
    }
  )
}

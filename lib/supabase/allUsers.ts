// Every auth user, all pages. Supabase's listUsers returns at most 1000 per call, so a
// single call silently froze the admin counts at 1000 once sign-ups passed that.
// Server only (service role).

import type { User } from '@supabase/supabase-js'
import { createServiceClient } from './service'

const PER_PAGE = 1000
const MAX_PAGES = 100            // safety stop: 100k users

export async function listAllAuthUsers(service = createServiceClient()): Promise<User[]> {
  const out: User[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: PER_PAGE })
    if (error) throw new Error(`listUsers page ${page}: ${error.message}`)
    const users = data?.users ?? []
    out.push(...users)
    if (users.length < PER_PAGE) break
  }
  return out
}

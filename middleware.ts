// =============================================================================
// FILE: middleware.ts
// PURPOSE: Runs on every request before pages or API routes.
//          1. Rate limiting via Upstash Redis — blocks abuse.
//             Auth routes: 100 req/min per IP. API routes: 600 req/min per IP.
//          2. Auth guard — redirects unauthenticated users to /login.
//             Logged-in users are redirected away from /login and /register.
// =============================================================================

import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient }             from '@supabase/ssr'
import { Ratelimit }                      from '@upstash/ratelimit'
import { Redis }                          from '@upstash/redis/cloudflare'
import { SHOW_USER_SETTINGS }             from '@/lib/features'

const PUBLIC_ROUTES = ['/login', '/register', '/forgot-password', '/privacy', '/terms']

// API routes that do NOT require a logged-in session
const PUBLIC_API_ROUTES = ['/api/auth', '/api/public/']   // /api/public/*: login-page data, no secrets

function isPublic(pathname: string) {
  if (pathname.startsWith('/api/')) {
    return PUBLIC_API_ROUTES.some(r => pathname.startsWith(r))
  }
  return PUBLIC_ROUTES.some(r => pathname.startsWith(r))
}

// ─── Upstash Redis Rate Limiters ──────────────────────────────────────────────
// Two separate limiters: strict for auth routes (IP-only), generous for API (per user)
const redis = new Redis({
  url:   process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
})

const authLimiter = new Ratelimit({
  redis,
  // 100 / min per IP: many colleagues can sign in at once from one shared office IP
  limiter: Ratelimit.slidingWindow(100, '1 m'),
  prefix:  'rl:auth',
  // Remembers blocked IPs in memory, so a flood from one IP stops costing Redis calls
  ephemeralCache: new Map(),
})

// Keyed by client IP only (set by Vercel's edge, can't be forged by the browser).
// It used to trust the user id inside the login cookie *without verifying it*, so a
// client could fake a new id per request and get unlimited calls. 600/min leaves room
// for an office of users behind one shared IP (each tab polls a few calls a minute).
const apiLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(600, '1 m'),
  prefix:  'rl:api:ip',
  ephemeralCache: new Map(),
})

// Not rate-limited (saves a Redis call each): the once-a-minute presence ping, which
// needs a signed-in user anyway, and local development.
const SKIP_LIMIT = (pathname: string) =>
  process.env.NODE_ENV === 'development' || pathname === '/api/presence'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Cron sync jobs: no user session — each route checks CRON_SECRET itself
  if (pathname.startsWith('/api/sync/')) return NextResponse.next()

  // User Settings page is hidden for now (lib/features.ts)
  if (!SHOW_USER_SETTINGS && (pathname === '/settings' || pathname.startsWith('/settings/'))) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // Rate limit all /api/* routes
  if (pathname.startsWith('/api/') && !SKIP_LIMIT(pathname)) {
    // On Vercel, x-real-ip / the first x-forwarded-for entry is the real client IP
    const ip         = request.headers.get('x-real-ip')?.trim()
                    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
                    || '127.0.0.1'
    const isAuthRoute = pathname.startsWith('/api/auth')
    const identifier = `ip:${ip}`

    // Fail open: if Redis is unreachable, don't break the request
    let success = true
    try {
      ({ success } = await (isAuthRoute ? authLimiter : apiLimiter).limit(identifier))
    } catch (e) {
      console.warn('[middleware] rate limiter unavailable:', e instanceof Error ? e.message : e)
    }

    if (!success) {
      return new NextResponse(JSON.stringify({ error: 'Too many requests. Please slow down.' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '60' },
      })
    }
  }

  let response = NextResponse.next({ request })

  // Cookie writes from a token refresh are held back and applied only when the refresh
  // worked. When a page fires several requests at once with an expired access token, each
  // one tries to refresh with the same refresh token; Supabase lets one win and answers
  // the rest 409 "conflict". The losers used to clear the auth cookies in their responses,
  // which signed the user out (then refresh_token_not_found on the next request).
  let pendingCookies: { name: string; value: string; options?: Parameters<typeof response.cookies.set>[2] }[] = []

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          // Pages and route handlers further down read the refreshed tokens from the request
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          pendingCookies = cookiesToSet
        },
      },
    }
  )

  // getUser() contacts Supabase Auth server to verify the JWT — no warning, fully secure.
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (user && pendingCookies.length) {
    // Refresh succeeded: send the new tokens to the browser
    response = NextResponse.next({ request })
    pendingCookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
  }

  // Lost the refresh race (409) or Supabase was briefly unreachable: the session itself is
  // fine, another request is renewing it right now. Retry instead of signing the user out.
  const refreshClash = !user && !!authError && (
    authError.status === 409 || (authError as { code?: string }).code === 'conflict' ||
    authError.name === 'AuthRetryableFetchError')
  if (refreshClash && !isPublic(pathname)) {
    if (pathname.startsWith('/api/')) {
      return new NextResponse(JSON.stringify({ error: 'Session is refreshing, try again' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '1' },
      })
    }
    // Pages: reload once (by then the winning request has set the new cookies);
    // the short-lived flag stops a redirect loop if it keeps failing.
    if (!request.cookies.get('sb-refresh-retry')) {
      const retry = NextResponse.redirect(request.url, 307)
      retry.cookies.set('sb-refresh-retry', '1', { maxAge: 10, path: '/', httpOnly: true, sameSite: 'lax' })
      return retry
    }
  }

  const role = user?.app_metadata?.role as string | undefined
  const isAdminRole = role === 'admin' || role === 'superadmin'

  if (!user && !isPublic(pathname)) {
    // API routes get a 401 JSON — page routes get redirected to /login
    if (pathname.startsWith('/api/')) {
      return new NextResponse(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    const loginUrl = new URL('/login', request.url)
    if (pathname !== '/') loginUrl.searchParams.set('next', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Redirect logged-in users away from auth pages based on role
  if (user && (pathname === '/login' || pathname === '/register')) {
    return NextResponse.redirect(new URL(isAdminRole ? '/admin' : '/dashboard', request.url))
  }

  // Protect /admin — only admin and superadmin
  if (user && pathname.startsWith('/admin') && !isAdminRole) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}

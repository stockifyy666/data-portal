// Feature switches for user-facing pages.
// Settings is hidden for now: no sidebar link, and /settings redirects to /dashboard
// (see middleware.ts). Flip to true to bring it back. Admin settings are unaffected.
export const SHOW_USER_SETTINGS = false

// Facebook sign-in button on login/register. Hidden until the Facebook app is
// configured in Supabase (Authentication > Providers). Flip to true to show it.
export const SHOW_FACEBOOK_LOGIN = false

// Table / Chart switch on the Financials tab (StockStatementChart). Built but hidden
// for now; everyone sees the table. Flip to true to show the switch.
export const SHOW_STATEMENT_CHART = true

// Portfolio tracker: on for local development (`next dev`) only, so it can be tested
// before launch. Production still shows 404 for /portfolio and its API.
// Set to true to launch it everywhere.
export const SHOW_PORTFOLIO = process.env.NODE_ENV === 'development'

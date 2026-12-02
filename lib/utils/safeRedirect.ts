// Only allow same-site paths after sign-in. Browsers treat "//host" AND "/\\host"
// as another website, so both are rejected, as are control characters.
export function safeNextPath(raw: string | null | undefined, fallback = '/dashboard'): string {
  const next = (raw ?? '').trim()
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\') || /[\u0000-\u001f]/.test(next)) return fallback
  return next
}

// Merge a live news feed with archived items: one entry per link, newest first.
type N = { link?: string; title?: string; date?: string }

export function mergeNews<T extends N>(live: T[], archived: N[]): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const n of [...live, ...archived] as T[]) {
    const key = (n.link || n.title || '').trim()
    if (!key || seen.has(key)) continue
    seen.add(key); out.push(n)
  }
  return out.sort((a, b) => (Date.parse(b.date ?? '') || 0) - (Date.parse(a.date ?? '') || 0))
}

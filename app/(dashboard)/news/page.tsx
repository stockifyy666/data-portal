'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Newspaper, ExternalLink, RefreshCw, Search, X } from 'lucide-react'
import { serif, PANEL, RAISED, EASE, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'

type NewsItem = {
  title:       string
  date:        string
  description: string
  link:        string
  image:       string
  source:      string
}

// Keywords that classify a news item as "market / business"
const MARKET_KEYWORDS = [
  'psx', 'kse', 'stock', 'share', 'equity', 'market', 'trading', 'index',
  'rupee', 'dollar', 'sbp', 'inflation', 'gdp', 'profit', 'revenue', 'earnings',
  'dividend', 'ipo', 'listed', 'company', 'corporate', 'sector', 'fiscal',
  'budget', 'export', 'import', 'trade', 'economy', 'economic', 'finance',
  'bank', 'secp', 'textile', 'cement', 'oil', 'gas', 'fertilizer', 'fund',
  'investment', 'investor', 'quarter', 'annual', 'interest rate', 'monetary',
  'tsx', 'nasdaq', 'crypto', 'bitcoin', 'imf', 'world bank', 'sensex', 'nifty',
  'forex', 'currency', 'petroleum', 'energy', 'power', 'generation', 'agm',
]

function isMarketNews(item: NewsItem): boolean {
  const text = (item.title + ' ' + item.description + ' ' + item.source).toLowerCase()
  return MARKET_KEYWORDS.some(kw => text.includes(kw))
}

function timeAgo(dateStr: string): string {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return dateStr
  const diff = Date.now() - d.getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 2)  return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24)  return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

const QUIET = `inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--bg-border)] text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS} disabled:opacity-50`
const PRIMARY = `inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-[13px] font-medium bg-[#FEA500] text-[#1f1300] hover:bg-[#f09c00] transition-colors duration-150 ${EASE} ${FOCUS}`

// Hairline between cells of the two-column list (right border on the left column from xl)
const cell = (i: number) => `border-b border-[var(--bg-border)] ${i % 2 === 0 ? 'xl:border-r' : ''}`

function Segmented<T extends string>({ items, value, onChange, label }: {
  items: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex gap-1 p-1 rounded-xl bg-[var(--bg-hover)]">
      {items.map(t => {
        const on = value === t.id
        return (
          <button key={t.id} role="tab" aria-selected={on} onClick={() => onChange(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors duration-200 ${EASE} ${FOCUS} ${
              on ? `bg-[var(--bg-card)] text-[var(--text-primary)] font-medium ${RAISED}`
                 : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
            {t.label}
          </button>
        )
      })}
    </div>
  )
}

function SkeletonRow({ i }: { i: number }) {
  return (
    <div className={`${cell(i)} p-4 sm:p-5 flex gap-4`}>
      <div className="flex-1 space-y-2.5 py-1">
        <div className="h-4 rounded w-11/12" style={{ backgroundColor: 'var(--bg-hover)' }} />
        <div className="h-4 rounded w-3/4" style={{ backgroundColor: 'var(--bg-hover)' }} />
        <div className="h-3 rounded w-1/3 mt-4" style={{ backgroundColor: 'var(--bg-hover)' }} />
      </div>
      <div className="w-24 sm:w-32 h-20 sm:h-[88px] rounded-lg shrink-0" style={{ backgroundColor: 'var(--bg-hover)' }} />
    </div>
  )
}

function Thumb({ src, lead }: { src?: string; lead?: boolean }) {
  const [failed, setFailed] = useState(false)
  const cls = lead
    ? 'w-full sm:w-[44%] aspect-[16/9] sm:aspect-auto sm:self-stretch sm:min-h-[200px] rounded-xl shrink-0'
    : 'w-24 sm:w-32 h-20 sm:h-[88px] rounded-lg shrink-0'
  if (!src || failed) {
    return (
      <div className={`${cls} flex items-center justify-center`} style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
        <Newspaper size={lead ? 24 : 18} strokeWidth={1.5} />
      </div>
    )
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" className={`${cls} object-cover`} onError={() => setFailed(true)} />
}

function Meta({ item }: { item: NewsItem }) {
  return (
    <div className="flex items-center gap-2 text-[12px] min-w-0">
      <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>{item.source}</span>
      <span style={{ color: 'var(--text-muted)' }}>·</span>
      <span className="shrink-0" style={{ color: 'var(--text-secondary)' }}>{timeAgo(item.date)}</span>
      <ExternalLink size={14} strokeWidth={1.5} aria-hidden="true"
        className="ml-auto shrink-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150" style={{ color: 'var(--text-secondary)' }} />
    </div>
  )
}

// First story of the list, set larger
function LeadStory({ item }: { item: NewsItem }) {
  return (
    <a href={item.link || '#'} target="_blank" rel="noopener noreferrer"
      className={`group xl:col-span-2 border-b border-[var(--bg-border)] p-4 sm:p-6 flex flex-col sm:flex-row gap-5 hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
      <Thumb src={item.image} lead />
      <div className="min-w-0 flex-1 flex flex-col gap-3 sm:py-1">
        <h2 className={`${serif.className} text-[24px] sm:text-[30px] leading-[1.15] tracking-[-0.01em] font-normal text-[var(--text-primary)] transition-colors duration-150 ${ACCENT_HOVER}`}>
          {item.title}
        </h2>
        {item.description && (
          <p className="text-[14px] leading-relaxed line-clamp-3 max-w-[62ch]" style={{ color: 'var(--text-secondary)' }}>
            {item.description}
          </p>
        )}
        <div className="mt-auto pt-1"><Meta item={item} /></div>
      </div>
    </a>
  )
}

function NewsRow({ item, i }: { item: NewsItem; i: number }) {
  return (
    <a href={item.link || '#'} target="_blank" rel="noopener noreferrer"
      className={`group ${cell(i)} p-4 sm:p-5 flex gap-4 items-start hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
      <div className="min-w-0 flex-1 flex flex-col gap-1.5 self-stretch">
        <h3 className={`${serif.className} text-[17px] sm:text-[18px] leading-snug font-normal line-clamp-3 text-[var(--text-primary)] transition-colors duration-150 ${ACCENT_HOVER}`}>
          {item.title}
        </h3>
        {item.description && (
          <p className="hidden sm:block text-[13px] leading-snug line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
            {item.description}
          </p>
        )}
        <div className="mt-auto pt-2"><Meta item={item} /></div>
      </div>
      <Thumb src={item.image} />
    </a>
  )
}

type TabId = 'market' | 'general'

export default function NewsPage() {
  const [marketNews,  setMarketNews]  = useState<NewsItem[]>([])
  const [generalNews, setGeneralNews] = useState<NewsItem[]>([])
  const [tab,         setTab]         = useState<TabId>('market')
  const [loading,     setLoading]     = useState(true)
  const [genLoading,  setGenLoading]  = useState(false)
  const [query,       setQuery]       = useState('')
  const [filter,      setFilter]      = useState<'all' | 'today' | 'week'>('today')
  // "All time" paging: older stories come from our stored archive, a page at a time
  const [hasOlder,    setHasOlder]    = useState(true)
  const [olderBusy,   setOlderBusy]   = useState(false)
  // Set when "Today" came back empty and we switched to "This week" for the user
  const [quietToday,  setQuietToday]  = useState(false)

  // Each range is fetched from the server:
  //   today / week → stored archive (Supabase news_items, kept indefinitely)
  //   all          → live feed + newest stored stories; "Load older stories" pages further back
  const loadMarket = useCallback((range: string) => {
    setLoading(true)
    fetch(`/api/market/news?range=${range}`, { signal: AbortSignal.timeout(20_000) })
      .then(r => r.json())
      .then(j => {
        // All PSX API news is market news, but filter out anything clearly non-market
        setMarketNews(Array.isArray(j.data) ? j.data.filter(isMarketNews) : [])
      })
      .catch(() => setMarketNews([]))
      .finally(() => setLoading(false))
  }, [])

  const loadGeneral = useCallback((range: string) => {
    setGenLoading(true)
    fetch(`/api/market/news-general?range=${range}`, { signal: AbortSignal.timeout(20_000) })
      .then(r => r.json())
      .then(j => setGeneralNews(Array.isArray(j.data) ? j.data : []))
      .catch(() => setGeneralNews([]))
      .finally(() => setGenLoading(false))
  }, [])

  // (Re)load whenever the tab or the time range changes
  useEffect(() => {
    setHasOlder(true)
    if (tab === 'market') loadMarket(filter)
    else loadGeneral(filter)
  }, [tab, filter, loadMarket, loadGeneral])

  function refresh() {
    setHasOlder(true)
    if (tab === 'market') loadMarket(filter)
    else loadGeneral(filter)
  }

  // Append the next page of stories older than the oldest one shown
  async function loadOlder() {
    const list = tab === 'market' ? marketNews : generalNews
    const times = list.map(n => Date.parse(n.date)).filter(t => !Number.isNaN(t))
    if (!times.length) { setHasOlder(false); return }
    setOlderBusy(true)
    try {
      const before = new Date(Math.min(...times)).toISOString()
      const r = await fetch(`/api/market/news/older?scope=${tab}&before=${encodeURIComponent(before)}`, { signal: AbortSignal.timeout(20_000) })
      const j = await r.json()
      let page: NewsItem[] = Array.isArray(j.data) ? j.data : []
      if (tab === 'market') page = page.filter(isMarketNews)
      const seen  = new Set(list.map(n => n.link))
      const fresh = page.filter(n => !seen.has(n.link))
      const add = (prev: NewsItem[]) => {
        const have = new Set(prev.map(n => n.link))
        return [...prev, ...fresh.filter(n => !have.has(n.link))]
      }
      if (tab === 'market') setMarketNews(add); else setGeneralNews(add)
      // Stop when the archive runs out (or a page brought nothing new)
      setHasOlder(Boolean(j.more) && fresh.length > 0)
    } catch { /* keep the button so the user can try again */ }
    finally { setOlderBusy(false) }
  }

  const source = tab === 'market' ? marketNews : generalNews
  const isLoading = tab === 'market' ? loading : genLoading

  // No stories today (the provider's feed can go quiet for a day or two): show this week instead
  // of an empty page, with a note saying so. Only on the automatic path, not when the user picks Today.
  const autoSwitched = useRef(false)
  useEffect(() => {
    if (isLoading || filter !== 'today' || source.length > 0 || autoSwitched.current) return
    autoSwitched.current = true
    setQuietToday(true)
    setFilter('week')
  }, [isLoading, filter, source.length])
  const latestDate = source.reduce((m, n) => (n.date > m ? n.date : m), '')

  const filtered = source.filter(item => {
    const q = query.trim().toLowerCase()
    return !q || item.title.toLowerCase().includes(q) || item.source.toLowerCase().includes(q)
  })

  const TABS: { id: TabId; label: string }[] = [
    { id: 'market',  label: 'Markets' },
    { id: 'general', label: 'Pakistan' },
  ]
  const RANGES: { id: 'today' | 'week' | 'all'; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'week',  label: 'This week' },
    { id: 'all',   label: 'All time' },
  ]
  const [lead, ...rest] = filtered

  return (
    <div className="space-y-6 animate-data">
      {/* Page header */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className={`${serif.className} text-[32px] sm:text-[40px] leading-[1.1] tracking-[-0.01em] font-normal`}
              style={{ color: 'var(--text-primary)' }}>News</h1>
          <p className="text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
            {tab === 'market' ? 'Business, markets and the economy' : 'Pakistan, politics and society'}
          </p>
        </div>
        <button onClick={refresh} disabled={isLoading} className={QUIET}>
          <RefreshCw size={16} strokeWidth={1.5} className={isLoading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Section" items={TABS} value={tab} onChange={setTab} />
        <Segmented label="Time range" items={RANGES} value={filter} onChange={f => { setQuietToday(false); setFilter(f) }} />
        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px] sm:max-w-xs sm:ml-auto">
          <Search size={16} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-secondary)' }} />
          <input
            type="text"
            placeholder="Search"
            aria-label="Search headlines and sources"
            value={query}
            onChange={e => setQuery(e.target.value)}
            className={`w-full pl-9 pr-9 py-2 rounded-xl text-sm border border-[var(--bg-border)] bg-[var(--bg-card)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors duration-150 ${EASE} focus:border-[#FEA500]`}
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Clear search"
              className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors ${FOCUS}`}>
              <X size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* Stories */}
      <section className={`${PANEL} overflow-hidden`}>
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[var(--bg-border)] text-[12px] tabular-nums"
             style={{ color: 'var(--text-secondary)' }}>
          <span>
            {RANGES.find(r => r.id === filter)?.label}
            {quietToday && filter === 'week' && !isLoading && latestDate && (
              <> · No new stories today. Latest {new Date(latestDate).toLocaleString('en-PK', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</>
            )}
          </span>
          <span>{isLoading ? 'Loading' : `${filtered.length} ${filtered.length === 1 ? 'story' : 'stories'}`}</span>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 -mb-px">
            {Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} i={i} />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-20 px-6 gap-4">
            <p className={`${serif.className} text-[22px] font-normal`} style={{ color: 'var(--text-primary)' }}>
              {query ? 'Nothing matches that search'
                : filter === 'today' ? 'No stories published today yet'
                : filter === 'week' ? 'No stories this week'
                : 'No news available right now'}
            </p>
            {!query && filter !== 'all' && (
              <div className="flex gap-2">
                {filter === 'today' && (
                  <button onClick={() => setFilter('week')} className={PRIMARY}>Show this week</button>
                )}
                <button onClick={() => setFilter('all')} className={QUIET}>Show all</button>
              </div>
            )}
            {query && (
              <button onClick={() => setQuery('')} className={QUIET}>Clear search</button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 -mb-px">
            <LeadStory item={lead} />
            {rest.map((item, i) => <NewsRow key={item.link + i} item={item} i={i} />)}
          </div>
        )}

        {/* All time: page back through the stored archive */}
        {!isLoading && filter === 'all' && filtered.length > 0 && hasOlder && (
          <div className="flex justify-center px-4 py-5 border-t border-[var(--bg-border)]">
            <button onClick={loadOlder} disabled={olderBusy} className={QUIET}>
              {olderBusy ? 'Loading' : 'Load older stories'}
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

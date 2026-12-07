'use client'

// Stock news: the latest story leads with a wide image, the rest follow as a two-column
// list of rows (thumbnail, headline, summary, source · date), like the main News page.

import { useState } from 'react'
import { ArrowUpRight, Newspaper } from 'lucide-react'
import type { NewsItem } from '../stock-detail-types'
import { LoadingRows, SectionHeading } from '../stock-detail-helpers'
import { serif, PANEL, EASE, FOCUS, ACCENT_HOVER } from '@/lib/ui/editorial'

function Thumb({ src, className }: { src?: string; className: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div className={`${className} flex items-center justify-center`} style={{ background: 'var(--bg-hover)', color: 'var(--text-muted)' }}>
        <Newspaper size={18} strokeWidth={1.5} />
      </div>
    )
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" className={`${className} object-cover`} onError={() => setFailed(true)} />
}

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })

function Meta({ item }: { item: NewsItem }) {
  return (
    <p className="flex items-center gap-1.5 text-[12px] mt-2" style={{ color: 'var(--text-secondary)' }}>
      <span style={{ color: 'var(--text-primary)' }}>{item.source}</span>
      <span aria-hidden style={{ color: 'var(--text-muted)' }}>·</span>
      <span className="tabular-nums">{fmtDate(item.date)}</span>
      <ArrowUpRight size={14} strokeWidth={1.5} className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
    </p>
  )
}

export function StockNewsTab({ news, newsLoad }: { news: NewsItem[]; newsLoad: boolean }) {
  const heading = <SectionHeading>News</SectionHeading>

  if (newsLoad) return <div className={`${PANEL} p-5 sm:p-6`}>{heading}<LoadingRows n={5} /></div>

  if (!news.length) {
    return (
      <div className={`${PANEL} p-5 sm:p-6`}>
        {heading}
        <p className="py-10 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>No recent stories about this company</p>
      </div>
    )
  }

  const [lead, ...rest] = news

  return (
    <div className={`${PANEL} p-5 sm:p-6`}>
      {heading}

      {/* Lead story */}
      <a href={lead.link} target="_blank" rel="noopener noreferrer"
        className={`group grid sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4 sm:gap-6 items-start rounded-xl -m-2 p-2 hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
        <Thumb src={lead.image} className="w-full aspect-[16/9] rounded-lg" />
        <div className="min-w-0">
          <h3 className={`${serif.className} text-[22px] sm:text-[24px] leading-[1.2] font-normal line-clamp-3 transition-colors ${ACCENT_HOVER}`}
            style={{ color: 'var(--text-primary)' }}>
            {lead.title}
          </h3>
          {lead.description && (
            <p className="text-[14px] leading-relaxed line-clamp-3 mt-2" style={{ color: 'var(--text-secondary)' }}>{lead.description}</p>
          )}
          <Meta item={lead} />
        </div>
      </a>

      {/* The rest */}
      {rest.length > 0 && (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 mt-6 border-t border-[var(--bg-border)]">
          {rest.map((item, i) => (
            <li key={item.link + i} className="border-b border-[var(--bg-border)]">
              <a href={item.link} target="_blank" rel="noopener noreferrer"
                className={`group flex gap-4 items-start py-4 -mx-2 px-2 rounded-lg hover:bg-[var(--bg-hover)] transition-colors duration-150 ${EASE} ${FOCUS}`}>
                <Thumb src={item.image} className="w-24 h-16 sm:w-28 sm:h-[72px] rounded-lg shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className={`${serif.className} text-[17px] leading-snug line-clamp-2 transition-colors ${ACCENT_HOVER}`}
                    style={{ color: 'var(--text-primary)' }}>
                    {item.title}
                  </p>
                  {item.description && (
                    <p className="text-[13px] leading-relaxed line-clamp-1 mt-1" style={{ color: 'var(--text-secondary)' }}>{item.description}</p>
                  )}
                  <Meta item={item} />
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

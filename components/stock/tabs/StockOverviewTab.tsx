'use client'

import { Building2, Users, CalendarDays, BadgeDollarSign, Layers,
  ShieldCheck, FileText, MapPin, Globe, Package, Gauge, Factory } from 'lucide-react'
import { SectionHeading } from '../stock-detail-helpers'
import { StockVsIndex } from '../StockVsIndex'
import { formatPrice, formatChange, formatPercent, formatVolume } from '@/lib/utils/format'
import { headlineDps } from '@/lib/fundamentals/derived'
import type { Overview, StatementData, ProfileData } from '../stock-detail-types'
import { FIG, PANEL, FOCUS } from '@/lib/ui/editorial'

/* ── Props ── */
interface Props {
  symbol:       string
  overview:     Overview | null
  overviewLoad: boolean
  snapFunds:    StatementData | null
  snapLoad:     boolean
  profile:      ProfileData | null
  profLoad:     boolean
}

export function StockOverviewTab({ symbol, overview, overviewLoad, snapFunds, snapLoad, profile, profLoad }: Props) {
  if (overviewLoad) {
    return (
      <div className={`${PANEL} p-5 sm:p-6 space-y-5`}>
        <div className="h-12 w-48 rounded" style={{ backgroundColor: 'var(--bg-hover)' }} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-[var(--bg-border)]">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="h-3 w-12 rounded" style={{ backgroundColor: 'var(--bg-hover)' }} />
              <div className="h-5 w-20 rounded" style={{ backgroundColor: 'var(--bg-hover)' }} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (!overview) {
    return <div className={`${PANEL} p-6`}><p className="text-sm" style={{ color: 'var(--text-secondary)' }}>No overview data available</p></div>
  }

  const isUp = Number(overview.changePct ?? 0) >= 0

  /* ── Snapshot formatters ── */
  function pick(pattern: RegExp): number | null {
    if (!snapFunds) return null
    return snapFunds.fields.find(f => !f.is_heading && pattern.test(f.label.trim()))?.values[0] ?? null
  }
  function fmtSnap(key: string, raw: number | null): string {
    if (raw == null || isNaN(raw)) return '-'
    switch (key) {
      case 'divYield': case 'netMargin': case 'roe': return `${raw.toFixed(2)}%`
      case 'freeFloatPct': return `${raw.toFixed(2)}%`
      case 'eps': case 'pe': case 'pb': case 'peg': return raw.toFixed(2)
      case 'mktCap': case 'sharesOut': case 'freeFloat': {
        const abs = Math.abs(raw)
        if (abs >= 1_000_000_000) return `${(raw / 1_000_000_000).toFixed(2)}B`
        if (abs >= 1_000_000)     return `${(raw / 1_000_000).toFixed(2)}M`
        if (abs >= 1_000)         return `${(raw / 1_000).toFixed(2)}K`
        return raw.toFixed(2)
      }
      case 'lastDayVol': {
        const abs = Math.abs(raw)
        if (abs >= 1_000_000) return `${(raw / 1_000_000).toFixed(2)}M`
        if (abs >= 1_000)     return `${(raw / 1_000).toFixed(1)}K`
        return raw.toFixed(0)
      }
      default: return raw.toFixed(2)
    }
  }

  const snap = {
    mktCap:       overview.marketCap   ?? null,
    sharesOut:    overview.sharesOut    ?? null,
    freeFloat:    overview.freeFloat    ?? null,
    lastDayVol:   overview.lastDayVol   ?? null,
    freeFloatPct: overview.freeFloatPct ?? null,
    // DPS ÷ today's price, DPS = larger of TTM and the latest full year (as PSX / Google quote it)
    divYield:     (() => {
      const dps = headlineDps(snapFunds?.fields.find(f => !f.is_heading && /dividend per share/i.test(f.label.trim()))?.values)
      const px  = Number(overview.price) || 0
      return dps != null && px > 0 ? (dps / px) * 100 : pick(/dividend yield/i)
    })(),
    eps:          pick(/\beps\b|latest eps|earnings per share/i),
    netMargin:    pick(/net.*income.*margin|net.*profit.*margin/i),
    roe:          pick(/return on equity|roe/i),
    pb:           pick(/price.?book|price.*to.*book|p\/b\b/i),
    pe:           pick(/price.?to.?earn|price.?earning|p\/e\b/i),
    peg:          pick(/peg/i),
  }

  // PEG = P/E ÷ EPS growth (%). Growth = yearly compound EPS growth over the last
  // full years available (up to 3 years; TTM excluded). Only meaningful when both P/E and
  // growth are positive — otherwise PEG is left blank.
  if (snap.peg == null && snapFunds && snap.pe != null && snap.pe > 0) {
    const epsRow = snapFunds.fields.find(f => !f.is_heading && /^(eps|earnings per share)$/i.test(f.label.trim()))
    if (epsRow) {
      const full = snapFunds.periods
        .map((p, i) => ({ year: Number(p.year), eps: epsRow.values[i] }))
        .filter(x => Number.isFinite(x.year) && x.year > 1900 && x.eps != null)
        .sort((a, b) => b.year - a.year)
        .slice(0, 4)                                            // latest year + up to 3 years back
      if (full.length >= 2) {
        const last = full[0], first = full[full.length - 1]
        const years = last.year - first.year
        if (years > 0 && (first.eps as number) > 0 && (last.eps as number) > 0) {
          const g = (Math.pow((last.eps as number) / (first.eps as number), 1 / years) - 1) * 100
          if (g > 0) snap.peg = snap.pe / g
        }
      }
    }
  }

  const fundRows = [
    { label: 'Market cap',         key: 'mktCap',       value: fmtSnap('mktCap',       snap.mktCap)       },
    { label: 'Shares outstanding', key: 'sharesOut',    value: fmtSnap('sharesOut',    snap.sharesOut)    },
    { label: 'Free float shares',  key: 'freeFloat',    value: fmtSnap('freeFloat',    snap.freeFloat)    },
    { label: "Last day's volume",  key: 'lastDayVol',   value: fmtSnap('lastDayVol',   snap.lastDayVol)   },
    { label: 'Free float %',       key: 'freeFloatPct', value: fmtSnap('freeFloatPct', snap.freeFloatPct) },
    { label: 'Dividend yield',     key: 'divYield',     value: fmtSnap('divYield',     snap.divYield)     },
    { label: 'Earnings per share', key: 'eps',          value: fmtSnap('eps',          snap.eps)          },
    { label: 'Net income margin',  key: 'netMargin',    value: fmtSnap('netMargin',    snap.netMargin)    },
    { label: 'Return on equity',   key: 'roe',          value: fmtSnap('roe',          snap.roe)          },
    { label: 'Price to book',      key: 'pb',           value: fmtSnap('pb',           snap.pb)           },
    { label: 'Price to earnings',  key: 'pe',           value: fmtSnap('pe',           snap.pe)           },
    { label: 'PEG ratio',          key: 'peg',          value: fmtSnap('peg',          snap.peg)          },
  ]

  /* ── About the company ── */
  const ov         = profile?.overview
  const leg        = profile?.profile?.data
  const description  = ov?.description  || leg?.description
  const auditor      = ov?.auditors     || leg?.auditors
  const registrar    = ov?.registrar?.[0]
  const address      = ov?.offices?.[0] || leg?.offices?.[0]
  const rawWebsite   = ov?.website ?? ''
  const mdMatch      = rawWebsite.match(/\(([^)]+)\)$/)
  const website      = mdMatch ? mdMatch[1] : rawWebsite || undefined
  const sectorName   = ov?.sector_name  || leg?.sector_name
  const employees    = ov?.employees    ?? null
  const factories    = ov?.factories    ?? []
  const associated   = ov?.associated   ?? []
  const capacity     = ov?.capacity     ?? []
  const capacityUtil = ov?.capacity_util ?? []
  const yearEnd      = ov?.year_end     ?? null
  // Capital Stake sends 0 / null when face value is unknown → show the standard PSX Rs 10 with a note
  const parIsDefault = !ov?.par_value
  const parValue     = parIsDefault ? 10 : ov!.par_value
  const people: Array<{ name: string; position: string }> =
    ov?.people?.length
      ? ov.people
      : (profile?.org?.data?.per ?? []).map((p: { nm: string; des: string }) => ({ name: p.nm, position: p.des }))

  return (
    <div className="space-y-6">
      {/* Price card */}
      {(() => {
        const price = Number(overview.price), lo = Number(overview.low), hi = Number(overview.high)
        const lo52 = Number(overview.low52), hi52 = Number(overview.high52)
        const pos = (v: number, a: number, b: number) => (b > a ? Math.min(100, Math.max(0, ((v - a) / (b - a)) * 100)) : 50)
        const dir = isUp ? '#16a34a' : '#dc2626'
        const bid = Number(overview.bidPrice), ask = Number(overview.askPrice)
        const spread = bid > 0 && ask > 0 ? ask - bid : null
        const Range = ({ label, a, b, v }: { label: string; a: number; b: number; v: number }) => (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>{label}</span>
              <span className="text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>{pos(v, a, b).toFixed(0)}% of range</span>
            </div>
            <div className="relative h-1.5 rounded-full" style={{ background: 'var(--bg-hover)' }}>
              <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pos(v, a, b)}%`, background: 'color-mix(in srgb, var(--text-secondary) 35%, transparent)' }} />
              <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full"
                style={{ left: `${pos(v, a, b)}%`, background: '#FEA500', border: '2px solid var(--bg-card)' }} />
            </div>
            <div className="flex justify-between mt-2 text-[13px] tabular-nums" style={{ color: 'var(--text-primary)' }}>
              <span>{formatPrice(a)}</span><span>{formatPrice(b)}</span>
            </div>
          </div>
        )
        // Status flags: defaulter segment + ex-entitlement
        const chips: { t: string; tip: string; c: string }[] = []
        if (overview.stockStatus === 2) chips.push({ t: 'Suspended', c: 'var(--text-secondary)', tip: 'Trading in this stock is suspended by PSX.' })
        if (overview.stockType === 5) chips.push({ t: 'Non-compliant', c: '#dc2626', tip: 'Listed in the PSX non-compliant (defaulters) segment: the company has not met its listing obligations. Trade with extra caution.' })
        if (overview.xd) chips.push({ t: 'Ex-dividend (XD)', c: '#FEA500', tip: 'Trading ex-dividend: buyers from now on do not get the announced dividend.' })
        if (overview.xb) chips.push({ t: 'Ex-bonus (XB)', c: '#FEA500', tip: 'Trading ex-bonus: buyers from now on do not get the announced bonus shares.' })
        if (overview.xr) chips.push({ t: 'Ex-rights (XR)', c: '#FEA500', tip: 'Trading ex-rights: buyers from now on do not get the announced right shares.' })
        if (overview.sd) chips.push({ t: 'Ex-specie (SD)', c: '#FEA500', tip: 'Trading ex-specie dividend.' })
        return (
          <section className={`${PANEL} grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] overflow-hidden`}>
            {/* Price + change */}
            <div className="p-5 sm:p-6 flex flex-col justify-between gap-6">
              <div>
                <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>Current price</p>
                <p className={`${FIG} text-[44px] sm:text-[56px] leading-none mt-2 tracking-[-0.01em]`} style={{ color: 'var(--text-primary)' }}>
                  {formatPrice(price)}
                </p>
                <p className="mt-3 text-[15px] tabular-nums" style={{ color: dir }}>
                  {formatChange(Number(overview.change))} ({formatPercent(Number(overview.changePct))})
                  <span className="text-[13px] ml-1.5" style={{ color: 'var(--text-secondary)' }}>today</span>
                </p>
                {chips.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-4">
                    {chips.map(ch => (
                      <span key={ch.t} title={ch.tip}
                        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[12px] border border-[var(--bg-border)]"
                        style={{ color: 'var(--text-primary)' }}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: ch.c }} /> {ch.t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px rounded-xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
                {/* 8 boxes: 4 per row on wide screens, 2 per row on phones */}
                {[
                  { l: 'Prev. close', v: Number(overview.lastClose) > 0 ? formatPrice(Number(overview.lastClose)) : '—', tip: 'Last day closing price' },
                  { l: 'Open',   v: formatPrice(Number(overview.open)) },
                  { l: 'High',   v: hi > 0 ? formatPrice(hi) : '—' },
                  { l: 'Low',    v: lo > 0 ? formatPrice(lo) : '—' },
                  { l: 'Volume', v: formatVolume(Number(overview.volume)) },
                  { l: 'Prev. volume', v: Number(overview.lastDayVol) > 0 ? formatVolume(Number(overview.lastDayVol)) : '—', tip: 'Shares traded on the last trading day' },
                  { l: 'Bid',    v: bid > 0 ? formatPrice(bid) : '—' },
                  { l: 'Ask',    v: ask > 0 ? formatPrice(ask) : '—' },
                ].map(x => (
                  <div key={x.l} title={x.tip} className="px-3.5 py-3 bg-[var(--bg-card)]">
                    <dt className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{x.l}</dt>
                    <dd className={`${FIG} text-[20px] leading-tight mt-1`} style={{ color: 'var(--text-primary)' }}>{x.v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            {/* Ranges */}
            <div className="p-5 sm:p-6 flex flex-col justify-center gap-6 border-t lg:border-t-0 lg:border-l border-[var(--bg-border)]">
              <Range label="Today's range" a={lo} b={hi} v={price} />
              <Range label="52-week range" a={lo52} b={hi52} v={price} />
              {spread != null && (
                <p className="text-[13px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  Bid–ask spread <span style={{ color: 'var(--text-primary)' }}>{formatPrice(spread)}</span>
                  {price > 0 && <> · {((spread / price) * 100).toFixed(2)}% of price</>}
                </p>
              )}
            </div>
          </section>
        )
      })()}

      {/* Company snapshot, grouped */}
      <section className={PANEL}>
        <div className="px-5 sm:px-6 pt-5">
          <SectionHeading>Company Snapshot</SectionHeading>
        </div>
        <div className="grid md:grid-cols-3 border-t border-[var(--bg-border)] md:divide-x divide-[var(--bg-border)]">
          {[
            { title: 'Size and float',      keys: ['mktCap', 'sharesOut', 'freeFloat', 'freeFloatPct'] },
            { title: 'Valuation',           keys: ['pe', 'pb', 'peg', 'divYield'] },
            { title: 'Earnings and activity', keys: ['eps', 'netMargin', 'roe', 'lastDayVol'] },
          ].map((g, gi) => (
            <div key={g.title} className={`px-5 sm:px-6 py-4 ${gi ? 'border-t md:border-t-0 border-[var(--bg-border)]' : ''}`}>
              <p className="text-[13px] font-medium mb-1" style={{ color: 'var(--text-primary)' }}>{g.title}</p>
              <dl>
                {g.keys.map((k, i) => {
                  const r = fundRows.find(f => f.key === k)!
                  return (
                    <div key={k} className={`flex items-baseline justify-between gap-3 py-2.5 ${i ? 'border-t border-[var(--bg-border)]' : ''}`}>
                      <dt className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>{r.label}</dt>
                      {snapLoad
                        ? <div className="h-4 w-16 rounded" style={{ backgroundColor: 'var(--bg-hover)' }} />
                        : <dd className={`${FIG} text-[18px] leading-none`} style={{ color: r.value === '-' ? 'var(--text-muted)' : 'var(--text-primary)' }}>{r.value === '-' ? '—' : r.value}</dd>}
                    </div>
                  )
                })}
              </dl>
            </div>
          ))}
        </div>
      </section>

      {/* Stock vs benchmark index, both rebased to 0% */}
      <StockVsIndex symbol={symbol} />

      {/* About the company */}
      <section className={`${PANEL} p-5 sm:p-6`}>
        <SectionHeading>About the Company</SectionHeading>
        {profLoad ? (
          <div className="h-20 rounded" style={{ backgroundColor: 'var(--bg-hover)' }} />
        ) : !description && !auditor && !people.length ? (
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Company profile not available</p>
        ) : (() => {
          const details = [
            sectorName       && { icon: Layers,    label: 'Sector',     value: <span className="capitalize">{String(sectorName).toLowerCase()}</span> },
            employees !== null && { icon: Users,   label: 'Employees',  value: <span className="tabular-nums">{employees.toLocaleString()}</span> },
            yearEnd          && { icon: CalendarDays, label: 'Financial year end', value: yearEnd },
            { icon: BadgeDollarSign, label: 'Face value', value: parIsDefault
                ? <span title="Face value not provided by the data source; Rs 10 is the standard face value for PSX-listed shares.">
                    Rs. {parValue}<span className="block sm:inline sm:ml-1 text-[12px] leading-snug" style={{ color: 'var(--text-secondary)' }}>(standard PSX face value)</span>
                  </span>
                : `Rs. ${parValue}` },
            auditor          && { icon: ShieldCheck, label: 'Auditor',  value: auditor },
            registrar        && { icon: FileText,  label: 'Registrar',  value: registrar },
            address          && { icon: MapPin,    label: 'Head office', value: address },
            website          && { icon: Globe,     label: 'Website', value: (
              <a href={website.startsWith('http') ? website : `https://${website}`} target="_blank" rel="noopener noreferrer"
                className={`text-[#986300] dark:text-[#FEA500] hover:underline underline-offset-2 ${FOCUS} rounded`}>{website.replace(/^https?:\/\//, '')}</a>) },
          ].filter(Boolean) as { icon: typeof Users; label: string; value: React.ReactNode }[]

          const LEAD = /(chief executive|\bceo\b|managing director|chief financial|\bcfo\b|chair|company secretary|secretary)/i
          const leaders   = people.filter(p => LEAD.test(p.position))
          const directors = people.filter(p => !LEAD.test(p.position))
          const initials  = (n: string) => n.replace(/\b(Lt\.?|Gen\.?|Brig\.?|Maj\.?|Capt\.?|Mr\.?|Mrs\.?|Ms\.?|Dr\.?|Syed|\(.*?\))\s*/gi, '')
            .split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || n[0]
          const Label = ({ children }: { children: React.ReactNode }) => (
            <p className="text-[13px] font-medium mb-3" style={{ color: 'var(--text-primary)' }}>{children}</p>
          )
          const Avatar = ({ n, big }: { n: string; big?: boolean }) => (
            <span className={`${big ? 'w-10 h-10 text-[13px]' : 'w-8 h-8 text-[11px]'} rounded-full flex items-center justify-center shrink-0 font-medium border border-[var(--bg-border)]`}
              style={{ background: 'var(--bg-hover)', color: 'var(--text-primary)' }}>
              {initials(n)}
            </span>
          )

          return (
            <div className="space-y-7">
              {description && (
                <p className="text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{description}</p>
              )}

              {/* Company details */}
              {details.length > 0 && (
                <dl className="grid md:grid-cols-2 gap-px rounded-xl overflow-hidden border border-[var(--bg-border)] bg-[var(--bg-border)]">
                  {details.map(d => (
                    <div key={d.label} className="flex items-start gap-3 px-4 py-3 bg-[var(--bg-card)]">
                      <d.icon size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" style={{ color: 'var(--text-secondary)' }} />
                      <div className="min-w-0">
                        <dt className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{d.label}</dt>
                        <dd className="text-sm mt-0.5 break-words" style={{ color: 'var(--text-primary)' }}>{d.value}</dd>
                      </div>
                    </div>
                  ))}
                  {details.length % 2 === 1 && <div className="hidden md:block bg-[var(--bg-card)]" />}
                </dl>
              )}

              {/* Production capacity */}
              {(capacity.length > 0 || capacityUtil.length > 0) && (
                <div>
                  <Label>Production capacity</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[...capacity.map((c: string) => ({ c, k: 'Installed capacity', Icon: Package })),
                      ...capacityUtil.map((c: string) => ({ c, k: 'Capacity utilization', Icon: Gauge }))].map((x, i) => (
                      <div key={i} className="flex items-center gap-3 rounded-xl px-4 py-3 border border-[var(--bg-border)]">
                        <x.Icon size={18} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-secondary)' }} />
                        <div>
                          <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{x.k}</p>
                          <p className={`${FIG} text-[18px] leading-tight mt-0.5`} style={{ color: 'var(--text-primary)' }}>{x.c}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Leadership */}
              {leaders.length > 0 && (
                <div>
                  <Label>Leadership</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                    {leaders.map((p, i) => (
                      <div key={i} className="flex items-center gap-3 rounded-xl p-3.5 border border-[var(--bg-border)]">
                        <Avatar n={p.name} big />
                        <div className="min-w-0">
                          <p className="text-sm font-medium leading-snug" style={{ color: 'var(--text-primary)' }}>{p.name}</p>
                          <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>{p.position}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Board of directors */}
              {directors.length > 0 && (
                <div>
                  <Label>Board of directors <span className="font-normal tabular-nums" style={{ color: 'var(--text-secondary)' }}>· {directors.length}</span></Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {directors.map((p, i) => (
                      <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-2.5 bg-[var(--bg-hover)]">
                        <Avatar n={p.name} />
                        <div className="min-w-0">
                          <p className="text-[13px] truncate" style={{ color: 'var(--text-primary)' }} title={p.name}>{p.name}</p>
                          <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>{p.position}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Factories */}
              {factories.length > 0 && (
                <div>
                  <Label>Factories and plants</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {factories.map((f: string, i: number) => (
                      <div key={i} className="flex items-start gap-3 rounded-lg px-3 py-2.5 bg-[var(--bg-hover)]">
                        <Factory size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" style={{ color: 'var(--text-secondary)' }} />
                        <span className="text-[13px]" style={{ color: 'var(--text-primary)' }}>{f}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Associated companies */}
              {associated.length > 0 && (
                <div>
                  <Label>Associated companies</Label>
                  <div className="flex flex-wrap gap-2">
                    {associated.map((x: string, i: number) => (
                      <span key={i} className="inline-flex items-center gap-1.5 text-[13px] px-3 py-1.5 rounded-lg border border-[var(--bg-border)]"
                        style={{ color: 'var(--text-primary)' }}>
                        <Building2 size={14} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} /> {x}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })()}
      </section>
    </div>
  )
}

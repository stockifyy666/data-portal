// Company snapshot for the login page card, built LIVE from Supabase (stored statements +
// fundamentals) and the live price from the quotes cache — no Capital Stake call.
// Same 6 metrics the card always showed:
//   P/E (TTM)      = live price ÷ EPS (TTM)            · sub: last full year's P/E (as reported)
//   P/B (TTM)      = live price ÷ Book value per share  · sub: last full year's P/B (as reported)
//   EPS (TTM)      = TTM EPS                            · sub: growth vs last full year
//   Net Margin     = Profit after tax ÷ Sales (TTM)     · sub: last full year
//   Div Yield      = DPS (TTM) ÷ live price             · sub: DPS
//   LT Debt / Eq   = Capital Stake's long-term D/E      · sub: last full year
// plus a Revenue / Net Profit table for the last two full years.

import { getStatement } from '@/lib/supabase/financials'

export type SnapRatio = { k: string; v: string; s: string; good: boolean }
export type SnapRow   = { k: string; a: string; b: string; g: string; up: boolean }
export type Snapshot  = { sym: string; fyPrev: string; fyCur: string; ratios: SnapRatio[]; rows: SnapRow[] }

type Stmt = {
  periods: Array<{ year: string | number }>
  fields:  Array<{ label: string; values: (number | null)[]; is_heading?: boolean }>
} | null

const line = (s: Stmt, pats: RegExp[]) => {
  if (!s) return null
  for (const re of pats) {
    const f = s.fields.find(x => !x.is_heading && re.test(x.label.trim()))
    if (f) return f.values
  }
  return null
}
const colOf = (s: Stmt, year: string) => s ? s.periods.findIndex(p => String(p.year).toUpperCase() === year.toUpperCase()) : -1

const n2   = (v: number | null | undefined, suffix = '') => v == null || !Number.isFinite(v) ? '—' : `${v.toFixed(2)}${suffix}`
const pct1 = (v: number | null | undefined) => v == null || !Number.isFinite(v) ? '—' : `${v.toFixed(1)}%`
const num  = (v: number | null | undefined) => v == null ? '—' : Math.round(v / 1000).toLocaleString('en-US')   // Rs '000 → Rs Mn
const div  = (a?: number | null, b?: number | null, scale = 1) =>
  a == null || b == null || b === 0 ? null : (a / Math.abs(b)) * scale
const growth = (now?: number | null, prev?: number | null) =>
  now == null || prev == null || prev === 0 ? null : ((now - prev) / Math.abs(prev)) * 100
const signed = (v: number | null) => v == null ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`

/** @param price live share price (0/undefined → fall back to Capital Stake's TTM ratios) */
export async function buildSnapshot(symbol: string, price?: number): Promise<Snapshot | null> {
  const [inc, fund] = await Promise.all([
    getStatement(symbol, 'income',       'annual').catch(() => null) as Promise<Stmt>,
    getStatement(symbol, 'fundamentals', 'annual').catch(() => null) as Promise<Stmt>,
  ])
  if (!inc || inc.periods.length < 3) return null

  // Income columns: 0 = TTM, 1 = latest full year, 2 = year before
  const yCur = String(inc.periods[1].year), yPrev = String(inc.periods[2].year)
  const fy = `FY${yCur}`
  const fCur = colOf(fund, yCur) >= 0 ? colOf(fund, yCur) : 1     // fundamentals' column for that year

  const sales = line(inc, [/^(net )?sales$/i, /^(net )?revenue/i, /^turnover/i, /mark-?up.*earned/i, /^total income$/i])
  const pat   = line(inc, [/^profit.*after tax/i, /^net profit/i])
  const eps   = line(inc, [/^eps$/i, /earnings per share/i]) ?? line(fund, [/earnings per share/i])
  const bvps  = line(fund, [/book value per share/i])
  const dps   = line(fund, [/dividend per share/i])
  const pe    = line(fund, [/price.?earnings/i])
  const pb    = line(fund, [/price.?\/?.?book/i])
  const dy    = line(fund, [/dividend yield/i])
  const ltde  = line(fund, [/long term debt to equity/i])

  const live = price != null && price > 0
  const peNow = live && eps?.[0] != null && eps[0] > 0 ? price / eps[0] : pe?.[0] ?? null
  const pbNow = live && bvps?.[0] != null && bvps[0] > 0 ? price / bvps[0] : pb?.[0] ?? null
  const dyNow = live && dps?.[0] != null && dps[0] > 0 ? (dps[0] / price) * 100 : dy?.[0] ?? null
  const peCur = pe?.[fCur] ?? null, pbCur = pb?.[fCur] ?? null
  const npmNow = div(pat?.[0], sales?.[0], 100), npmCur = div(pat?.[1], sales?.[1], 100)
  const epsG  = growth(eps?.[0], eps?.[1])
  // Capital Stake reports long-term D/E as a percentage (46.66 = 0.47x)
  const deNow = ltde?.[0] != null ? ltde[0] / 100 : null
  const deCur = ltde?.[fCur] != null ? ltde[fCur]! / 100 : null
  // Banks: no gross profit line, mark-up based income
  const isBank = !line(inc, [/^gross profit/i]) && /mark-?up|interest/i.test(inc.fields.map(f => f.label).join(' '))

  const ratios: SnapRatio[] = [
    { k: 'P/E (TTM)',    v: n2(peNow, 'x'), s: `${fy} ${n2(peCur, 'x')}`, good: peNow != null && peCur != null ? peNow <= peCur : true },
    { k: 'P/B (TTM)',    v: n2(pbNow, 'x'), s: `${fy} ${n2(pbCur, 'x')}`, good: pbNow != null && pbCur != null ? pbNow <= pbCur : true },
    { k: 'EPS (TTM)',    v: n2(eps?.[0]),   s: `${signed(epsG)} vs ${fy}`, good: (epsG ?? 0) >= 0 },
    { k: 'Net Margin',   v: pct1(npmNow),   s: `${fy} ${pct1(npmCur)}`,    good: (npmNow ?? 0) >= (npmCur ?? 0) },
    { k: 'Div Yield',    v: dyNow == null ? '—' : `${dyNow.toFixed(2)}%`, s: dps?.[0] != null ? `DPS Rs ${dps[0].toFixed(1)}` : 'No dividend', good: (dyNow ?? 0) >= 3 },
    deNow == null
      ? { k: 'LT Debt / Eq', v: '—', s: isBank ? 'N/A for banks' : 'n/a', good: false }
      : { k: 'LT Debt / Eq', v: n2(deNow, 'x'), s: deNow < 0.01 ? 'Debt-free' : `${fy} ${n2(deCur, 'x')}`, good: deNow <= (deCur ?? deNow) },
  ]

  const row = (k: string, vals: (number | null)[] | null): SnapRow => {
    const g = growth(vals?.[1], vals?.[2])
    return { k, a: num(vals?.[2]), b: num(vals?.[1]), g: signed(g), up: (g ?? 0) >= 0 }
  }
  return { sym: symbol, fyPrev: `FY${yPrev}`, fyCur: fy, ratios, rows: [row('Revenue', sales), row('Net Profit', pat)] }
}

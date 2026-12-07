// Ratios we calculate ourselves from stored statements (Capital Stake's fundamentals
// don't include them). Shared by the peers API and the Peers tab so numbers match the
// Fundamentals tab.

type Stmt = {
  periods: Array<{ year: string | number }>
  fields:  Array<{ label: string; values: (number | null)[]; is_heading?: boolean }>
} | null | undefined

function line(stmt: Stmt, pats: RegExp[]): (number | null)[] | null {
  if (!stmt) return null
  for (const re of pats) {
    const f = stmt.fields.find(x => !x.is_heading && re.test(x.label.trim()))
    if (f) return f.values
  }
  return null
}

/** Index of the latest column: TTM for the income statement, MRQ for the balance sheet. */
const latestIdx = (stmt: Stmt) => {
  if (!stmt) return -1
  const i = stmt.periods.findIndex(p => /^(TTM|MRQ)$/i.test(String(p.year)))
  return i >= 0 ? i : 0
}

/** Profit after tax (TTM) and Total equity (latest balance sheet), in Rs '000. */
export function patAndEquity(inc: Stmt, bal: Stmt): { pat: number | null; equity: number | null } {
  const pat = line(inc, [/^profit.*after tax/i, /^net profit/i])?.[latestIdx(inc)] ?? null
  const eq  = line(bal, [/^total equity$/i, /^total shareholders'? equity/i])?.[latestIdx(bal)] ?? null
  return { pat, equity: eq }
}

/** ROE % = Profit after tax (TTM) ÷ Total equity (latest balance sheet) × 100. */
export function roeFromStatements(inc: Stmt, bal: Stmt): number | null {
  const { pat, equity } = patAndEquity(inc, bal)
  if (pat == null || equity == null || equity <= 0) return null
  return (pat / equity) * 100
}

/**
 * Sector ROE (aggregate) = Σ profit ÷ Σ equity of the given companies × 100.
 * Bigger companies weigh more and one loss-maker can't swing it. Pass the peers only
 * (exclude the stock itself) so it isn't compared with itself.
 */
export function aggregateRoe(rows: { pat?: number | null; equity?: number | null }[]): { roe: number | null; n: number } {
  let p = 0, e = 0, n = 0
  for (const r of rows) {
    if (r.pat == null || r.equity == null || !(r.equity > 0)) continue
    p += r.pat; e += r.equity; n++
  }
  return { roe: n && e > 0 ? (p / e) * 100 : null, n }
}

/** Dividend yield % at the CURRENT price = DPS (TTM) ÷ price × 100. */
export function liveDividendYield(dps: number | null | undefined, price: number | null | undefined): number | null {
  if (dps == null || !(dps > 0) || !price || !(price > 0)) return null
  return (dps / price) * 100
}

/**
 * Dividend per share behind the headline yield, from the annual fundamentals row
 * [TTM, latest full year, …]: the larger of the two. The TTM column alone drops an interim
 * that went ex just over 12 months ago (FATIMA: TTM Rs 2.50 vs FY2025 Rs 6.00 = 3.50 + 2.50),
 * which is why our yield read lower than PSX / Google. Same rule as the Knowledge Base.
 */
export function headlineDps(values?: (number | string | null)[] | null): number | null {
  if (!values) return null
  const n = (v: unknown) => { const x = Number(v); return v != null && Number.isFinite(x) ? x : 0 }
  const best = Math.max(n(values[0]), n(values[1]))
  return best > 0 ? best : null
}

type PayoutLike = { date?: string; quarter?: string; period_ended?: string; payouts?: { dividend?: number; ex_date?: string } | null }

/**
 * Annual dividend per share from the payout history: interims + final of the financial year of
 * the latest annual result (year-end month taken from it), or the last 12 months by ex-date if
 * that is higher. A stale annual result (over ~18 months old) falls back to the last 12 months.
 */
export function annualDpsFromPayouts(list: PayoutLike[] | null | undefined, now = Date.now()): { annual: number; ttm: number; fy: string } {
  const all = Array.isArray(list) ? list : []
  const yearAgo = new Date(now - 365 * 864e5).toISOString().slice(0, 10)
  let ttm = 0
  for (const p of all) {
    const d = (p.payouts?.ex_date || p.date || '').slice(0, 10)
    if (d >= yearAgo) ttm += Number(p.payouts?.dividend) || 0
  }
  ttm = +ttm.toFixed(4)
  const items = all.filter(p => /^\d{4}-\d{2}-\d{2}/.test(p.period_ended ?? ''))
  const finals = items.filter(p => (p.quarter ?? '').toUpperCase() === 'YEAR').sort((a, b) => b.period_ended!.localeCompare(a.period_ended!))
  if (!finals.length) return { annual: ttm, ttm, fy: '' }
  const fyEnd = finals[0].period_ended!.slice(0, 10), mmdd = fyEnd.slice(5)
  if (fyEnd < new Date(now - 548 * 864e5).toISOString().slice(0, 10)) return { annual: ttm, ttm, fy: '' }
  const fyOf = (pe: string) => `${pe.slice(5, 10) <= mmdd ? +pe.slice(0, 4) : +pe.slice(0, 4) + 1}-${mmdd}`
  const fySum = items.filter(p => fyOf(p.period_ended!) === fyEnd).reduce((a, p) => a + (Number(p.payouts?.dividend) || 0), 0)
  return { annual: +Math.max(fySum, ttm).toFixed(4), ttm, fy: fyEnd }
}

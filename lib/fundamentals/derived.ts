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

import type { EnrichedHolding } from '../types'

// ─── Sector helpers ───────────────────────────────────────────────────────────

const SECTOR_MAP: Record<string,string> = {
  '0801':'Automobiles','0802':'Auto Parts','0803':'Cable & Elec.','0804':'Cement',
  '0805':'Chemical','0806':'Closed-End MF','0807':'Commercial Banks','0808':'Engineering',
  '0809':'Fertilizers','0810':'Food & Personal Care','0811':'Glass & Ceramics',
  '0812':'Insurance','0813':'Inv. Companies','0818':'Miscellaneous','0819':'Modarbas',
  '0820':'Oil & Gas Expl.','0821':'Oil & Gas Mktg.','0822':'Paper & Board',
  '0823':'Pharmaceuticals','0824':'Power Generation','0825':'Refinery',
  '0826':'Sugar & Allied','0827':'Synthetic & Rayon','0828':'Technology',
  '0829':'Textile Composite','0830':'Textile Spinning','0831':'Textile Weaving',
  '0832':'Tobacco','0833':'Transport','0836':'REIT','0837':'ETFs','0838':'Real Estate',
}
export function getSectorName(code?: string) { return code ? (SECTOR_MAP[code] ?? `Sector ${code}`) : 'Other' }

export function buildSectors(holdings: EnrichedHolding[]) {
  const map: Record<string,{ name:string; holdings:EnrichedHolding[]; value:number; pnl:number }> = {}
  for (const h of holdings) {
    const key = getSectorName(h.sector)
    if (!map[key]) map[key] = { name: key, holdings: [], value: 0, pnl: 0 }
    const val = h.ltp > 0 ? h.quantity * h.ltp : h.quantity * h.average_price
    const pnl = val - h.quantity * h.average_price
    map[key].holdings.push(h)
    map[key].value += val
    map[key].pnl   += pnl
  }
  return Object.values(map).filter(s => s.value > 0).sort((a,b) => b.value - a.value)
}

export const ALLOC_COLORS = ['#FEA500', '#3b82f6', '#10b981', '#a855f7', '#ef4444', '#06b6d4', '#f59e0b', '#ec4899', '#84cc16', '#64748b']

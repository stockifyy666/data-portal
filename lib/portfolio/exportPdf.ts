'use client'

// Portfolio history (sales) and cash activity → PDF, with the Stockifyy logo as a faint watermark on every page.
// jsPDF is loaded only when the user clicks Export, so it never weighs on the page itself.

export interface SaleRow {
  symbol:     string
  name:       string
  quantity:   number
  buy_price:  number
  sell_price: number
  commission: number
  sold_at:    string
}

export interface CashPdfRow {
  date:    string
  type:    string        // Deposit, Withdrawal, Buy, Sale, Dividend
  symbol?: string
  amount:  number        // + in, - out
  balance: number        // balance after this line
}

const GOLD: [number, number, number]  = [254, 165, 0]
const DARK: [number, number, number]  = [17, 24, 39]
const MUTED: [number, number, number] = [100, 116, 139]
const GREEN: [number, number, number] = [22, 163, 74]
const RED: [number, number, number]   = [220, 38, 38]

const rs  = (n: number) => `Rs ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

// The SVG logo drawn onto a canvas, so jsPDF can embed it as a PNG
async function logoPng(scale = 6): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const svg = await (await fetch('/images/logo.svg')).text()
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const img = new Image()
    await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(); img.src = url })
    const w = img.naturalWidth || 181, h = img.naturalHeight || 51
    const c = document.createElement('canvas')
    c.width = w * scale; c.height = h * scale
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    URL.revokeObjectURL(url)
    return { data: c.toDataURL('image/png'), w, h }
  } catch { return null }
}

type RGB = [number, number, number]
type Doc = import('jspdf').jsPDF
type Logo = Awaited<ReturnType<typeof logoPng>>

const stamp = () => new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

async function newDoc() {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const logo = await logoPng()
  const doc  = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  return { doc, autoTable, logo, W: doc.internal.pageSize.getWidth(), H: doc.internal.pageSize.getHeight(), M: 14 }
}

// Logo left, title and timestamp right, gold rule underneath
function drawHeader(doc: Doc, logo: Logo, title: string, W: number, M: number) {
  if (logo) doc.addImage(logo.data, 'PNG', M, 10, 42, 42 * logo.h / logo.w)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(...DARK)
  doc.text(title, W - M, 16, { align: 'right' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED)
  doc.text(`Portfolio report · generated ${stamp()}`, W - M, 22, { align: 'right' })
  doc.setDrawColor(...GOLD); doc.setLineWidth(0.6); doc.line(M, 28, W - M, 28)
}

// A row of summary boxes under the header
function drawStats(doc: Doc, stats: [string, string, RGB][], W: number, M: number) {
  const n = stats.length, boxW = (W - M * 2 - (n - 1) * 4) / n
  stats.forEach(([label, value, color], i) => {
    const x = M + i * (boxW + 4)
    doc.setFillColor(248, 250, 252); doc.setDrawColor(226, 232, 240); doc.setLineWidth(0.2)
    doc.roundedRect(x, 33, boxW, 16, 2, 2, 'FD')
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...MUTED)
    doc.text(label.toUpperCase(), x + 3, 38.5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...color)
    doc.text(value, x + 3, 45)
  })
}

const TABLE_STYLE = {
  theme: 'grid' as const,
  styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.6, textColor: DARK, lineColor: [226, 232, 240] as RGB, lineWidth: 0.15 },
  headStyles: { fillColor: DARK, textColor: [255, 255, 255] as RGB, fontStyle: 'bold' as const, fontSize: 8 },
  alternateRowStyles: { fillColor: [250, 250, 251] as RGB },
}

// Every page: logo watermark in the middle + footer, then download
function finish(doc: Doc, logo: Logo, footer: string, file: string, W: number, H: number, M: number) {
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    if (logo) {
      const ww = W * 0.62, wh = ww * logo.h / logo.w
      doc.saveGraphicsState()
      doc.setGState(new (doc as unknown as { GState: new (o: { opacity: number }) => unknown }).GState({ opacity: 0.07 }) as never)
      doc.addImage(logo.data, 'PNG', (W - ww) / 2, (H - wh) / 2, ww, wh)
      doc.restoreGraphicsState()
    }
    doc.setDrawColor(226, 232, 240); doc.setLineWidth(0.2); doc.line(M, H - 11, W - M, H - 11)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...MUTED)
    doc.text(`Stockifyy · ${footer} · Figures are as you entered them. Not investment advice.`, M, H - 6.5)
    doc.text(`Page ${p} of ${pages}`, W - M, H - 6.5, { align: 'right' })
  }
  doc.save(`${file}_${new Date().toLocaleDateString('en-CA')}.pdf`)
}

export async function exportSalesPdf(rows: SaleRow[]) {
  const { doc, autoTable, logo, W, H, M } = await newDoc()

  const cost     = rows.reduce((a, t) => a + t.quantity * t.buy_price, 0)
  const proceeds = rows.reduce((a, t) => a + t.quantity * t.sell_price - t.commission, 0)
  const comm     = rows.reduce((a, t) => a + t.commission, 0)
  const pnl      = proceeds - cost
  const wins     = rows.filter(t => t.quantity * t.sell_price - t.commission > t.quantity * t.buy_price).length

  drawHeader(doc, logo, 'Portfolio History', W, M)
  drawStats(doc, [
    ['Trades',              String(rows.length),                DARK],
    ['Total sold for',      rs(proceeds),                       DARK],
    ['Invested in sold shares', rs(cost),                           DARK],
    ['Commission paid',     rs(comm),                           RED],
    ['Realized P&L',        `${pnl >= 0 ? '+' : ''}${rs(pnl)}`, pnl >= 0 ? GREEN : RED],
    ['Win rate',            rows.length ? `${Math.round((wins / rows.length) * 100)}%  (${wins}/${rows.length})` : '-', DARK],
  ], W, M)

  autoTable(doc, {
    ...TABLE_STYLE,
    startY: 55,
    margin: { left: M, right: M, top: 18, bottom: 16 },
    head: [['#', 'Symbol', 'Company', 'Qty sold', 'Buy price', 'Sell price', 'Commission', 'Realized P&L', 'Return', 'Sold on']],
    body: rows.map((t, i) => {
      const c = t.quantity * t.buy_price
      const r = t.quantity * t.sell_price - t.commission - c
      return [
        String(i + 1), t.symbol, t.name, t.quantity.toLocaleString('en-US'),
        rs(t.buy_price), rs(t.sell_price), t.commission ? rs(t.commission) : '-',
        `${r >= 0 ? '+' : ''}${rs(r)}`, `${r >= 0 ? '+' : ''}${(c > 0 ? (r / c) * 100 : 0).toFixed(2)}%`, day(t.sold_at),
      ]
    }),
    columnStyles: {
      0: { halign: 'center', cellWidth: 9, textColor: MUTED },
      1: { fontStyle: 'bold', textColor: [184, 119, 0] },
      2: { cellWidth: 62 },
      3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' },
      7: { halign: 'right', fontStyle: 'bold' }, 8: { halign: 'right' },
    },
    didParseCell: d => {
      if (d.section === 'body' && (d.column.index === 7 || d.column.index === 8)) {
        d.cell.styles.textColor = String(d.cell.raw).startsWith('-') ? RED : GREEN
      }
    },
  })

  finish(doc, logo, 'Portfolio history', 'stockifyy_portfolio_history', W, H, M)
}

export async function exportCashPdf(rows: CashPdfRow[]) {
  const { doc, autoTable, logo, W, H, M } = await newDoc()

  const sum = (...types: string[]) => Math.abs(rows.filter(r => types.includes(r.type)).reduce((a, r) => a + r.amount, 0))
  const balance = rows[0]?.balance ?? 0   // rows are newest first

  drawHeader(doc, logo, 'Cash Activity', W, M)
  drawStats(doc, [
    ['Records',             String(rows.length),        DARK],
    ['Deposited',           rs(sum('Deposit')),         DARK],
    ['Withdrawn',           rs(sum('Withdrawal')),      DARK],
    ['Spent on buys',       rs(sum('Buy', 'Holding edit')),             RED],
    ['Sales and dividends', rs(sum('Sale', 'Dividend')), GREEN],
    ['Cash balance',        rs(balance),                DARK],
  ], W, M)

  autoTable(doc, {
    ...TABLE_STYLE,
    startY: 55,
    margin: { left: M, right: M, top: 18, bottom: 16 },
    head: [['#', 'Date', 'Type', 'Stock', 'Amount', 'Balance after']],
    body: rows.map((r, i) => [
      String(i + 1), day(r.date), r.type, r.symbol ?? '-',
      `${r.amount >= 0 ? '+' : '-'}${rs(Math.abs(r.amount))}`, rs(r.balance),
    ]),
    columnStyles: {
      0: { halign: 'center', cellWidth: 9, textColor: MUTED },
      3: { fontStyle: 'bold', textColor: [184, 119, 0] },
      4: { halign: 'right', fontStyle: 'bold' }, 5: { halign: 'right' },
    },
    didParseCell: d => {
      if (d.section === 'body' && d.column.index === 4) d.cell.styles.textColor = String(d.cell.raw).startsWith('-') ? RED : GREEN
    },
  })

  finish(doc, logo, 'Cash activity', 'stockifyy_cash_activity', W, H, M)
}

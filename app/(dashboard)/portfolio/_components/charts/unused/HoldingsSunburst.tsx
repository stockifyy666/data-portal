'use client'

// NOT USED on the page right now. Kept here in case you want it back.
import { useState, useEffect, useRef, useMemo } from 'react'
import type { EnrichedHolding } from '../../types'
import { fmtPKR } from '../../format'
import { buildSectors } from '../sectors'

interface HitSlice {
  kind: 'sector'|'company'
  sectorName: string
  symbol?: string
  a0: number; a1: number; r0: number; r1: number
}

export default function HoldingsSunburst({ holdings }: { holdings: EnrichedHolding[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hitsRef   = useRef<HitSlice[]>([])
  const [drill,   setDrill]   = useState<string|null>(null)
  const [tip,     setTip]     = useState<{x:number;y:number;lines:string[]}|null>(null)

  const sectors = useMemo(() => buildSectors(holdings), [holdings])
  const total   = sectors.reduce((s,d)=>s+d.value,0)
  const maxPnl  = Math.max(...sectors.map(s=>Math.abs(s.pnl)), 1)
  const active  = drill ? sectors.find(s=>s.name===drill) : null

  const GREEN = '#4abe7c'
  const RED   = '#e05252'

  function compColor(pnl:number, idx:number, count:number): string {
    const shade = count>1 ? 0.85 + 0.15*(idx/(count-1)) : 1
    if (pnl>=0) return `rgba(74,190,124,${shade})`
    return `rgba(224,82,82,${shade})`
  }
  function secColor(pnl:number): string { return pnl>=0 ? GREEN : RED }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || sectors.length===0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const gc = ctx

    const dpr = window.devicePixelRatio||1
    const W = canvas.offsetWidth, H = canvas.offsetHeight
    canvas.width=W*dpr; canvas.height=H*dpr; gc.scale(dpr,dpr)
    gc.clearRect(0,0,W,H)

    const css     = getComputedStyle(document.documentElement)
    const textPri = css.getPropertyValue('--text-primary').trim()  || '#1a1a2e'
    const textMut = css.getPropertyValue('--text-muted').trim()    || '#6b7280'
    const bgCard  = css.getPropertyValue('--bg-card').trim()       || '#ffffff'

    // PSX layout: center at left-center so labels can spread right
    const cx = W * 0.42, cy = H / 2
    const Rout  = Math.min(cx, cy) - 32   // outer edge (company thin ring)
    const Rsec  = Rout * 0.82             // inner edge of company ring / outer of sector ring
    const Rhole = Rout * 0.38             // hole radius

    hitsRef.current = []

    function drawArc(r0:number,r1:number,a0:number,a1:number,fill:string) {
      gc.beginPath()
      gc.arc(cx,cy,r1,a0,a1)
      gc.arc(cx,cy,r0,a1,a0,true)
      gc.closePath()
      gc.fillStyle=fill; gc.fill()
      gc.strokeStyle='rgba(255,255,255,0.55)'; gc.lineWidth=1.2; gc.stroke()
    }

    // Leader-line label outside the chart
    function drawLabel(text:string, midA:number, pnl:number) {
      const LABEL_R = Rout + 10
      const LINE_R  = Rout + 4
      const ix = cx + Math.cos(midA)*LINE_R
      const iy = cy + Math.sin(midA)*LINE_R
      const ox = cx + Math.cos(midA)*LABEL_R
      const oy = cy + Math.sin(midA)*LABEL_R
      const right = ox > cx
      const tx = right ? ox + 4 : ox - 4

      gc.strokeStyle = pnl>=0 ? GREEN : RED
      gc.lineWidth = 0.8
      gc.beginPath(); gc.moveTo(ix,iy); gc.lineTo(ox,oy); gc.stroke()

      gc.fillStyle  = textMut
      gc.font       = '9px system-ui'
      gc.textAlign  = right ? 'left' : 'right'
      gc.textBaseline = 'middle'
      const short = text.length>13 ? text.slice(0,12)+'…' : text
      gc.fillText(short, tx, oy)
    }

    if (drill && active) {
      // ── DRILL: fill full donut with sector's companies ──
      const comps = active.holdings
        .map(h=>({ h, val:h.ltp>0?h.quantity*h.ltp:h.quantity*h.average_price,
                      pnl:(h.ltp>0?h.quantity*h.ltp:h.quantity*h.average_price)-h.quantity*h.average_price }))
        .filter(c=>c.val>0).sort((a,b)=>b.val-a.val)
      const sTotal = comps.reduce((s,c)=>s+c.val,0)||1
      let a = -Math.PI/2
      comps.forEach((c,i) => {
        const sw = (c.val/sTotal)*Math.PI*2
        drawArc(Rhole, Rout, a, a+sw, compColor(c.pnl,i,comps.length))
        if (sw > 0.18) drawLabel(c.h.name, a+sw/2, c.pnl)
        hitsRef.current.push({ kind:'company', sectorName:drill, symbol:c.h.symbol,
          a0:a, a1:a+sw, r0:Rhole, r1:Rout })
        a += sw
      })
      // hole + center text
      gc.beginPath(); gc.arc(cx,cy,Rhole,0,Math.PI*2); gc.fillStyle=bgCard; gc.fill()
      gc.textAlign='center'; gc.textBaseline='middle'
      gc.fillStyle=textMut; gc.font='600 10px system-ui'
      gc.fillText(drill.length>16?drill.slice(0,15)+'…':drill, cx, cy-10)
      gc.fillStyle=textPri; gc.font='bold 14px system-ui'
      gc.fillText(fmtPKR(active.value), cx, cy+10)

    } else {
      // ── FULL VIEW: inner thick ring = sectors, outer thin ring = companies ──
      let a = -Math.PI/2
      sectors.forEach(sec => {
        const sw = (sec.value/total)*Math.PI*2

        // outer thin ring: individual companies
        const comps = sec.holdings
          .map(h=>({ h, val:h.ltp>0?h.quantity*h.ltp:h.quantity*h.average_price,
                        pnl:(h.ltp>0?h.quantity*h.ltp:h.quantity*h.average_price)-h.quantity*h.average_price }))
          .filter(c=>c.val>0)
        const cTotal = comps.reduce((s,c)=>s+c.val,0)||1
        let ca = a
        comps.forEach((c,i) => {
          const csw = (c.val/cTotal)*sw
          drawArc(Rsec+1, Rout, ca, ca+csw, compColor(c.pnl,i,comps.length))
          hitsRef.current.push({ kind:'company', sectorName:sec.name, symbol:c.h.symbol,
            a0:ca, a1:ca+csw, r0:Rsec+1, r1:Rout })
          ca += csw
        })

        // inner thick ring: sector
        drawArc(Rhole, Rsec, a, a+sw, secColor(sec.pnl))
        hitsRef.current.push({ kind:'sector', sectorName:sec.name, a0:a, a1:a+sw, r0:Rhole, r1:Rsec })

        // leader label for sectors with enough arc
        if (sw > 0.25) drawLabel(sec.name, a+sw/2, sec.pnl)
        a += sw
      })

      // hole + center text
      gc.beginPath(); gc.arc(cx,cy,Rhole,0,Math.PI*2); gc.fillStyle=bgCard; gc.fill()
      gc.textAlign='center'; gc.textBaseline='middle'
      gc.fillStyle=textMut; gc.font='600 10px system-ui'; gc.fillText('Portfolio', cx, cy-10)
      gc.fillStyle=textPri; gc.font='bold 14px system-ui'; gc.fillText(fmtPKR(total), cx, cy+10)
    }
    gc.textBaseline='alphabetic'
  }, [sectors, total, drill, active])

  function hit(e: React.MouseEvent<HTMLCanvasElement>): HitSlice|null {
    const c  = canvasRef.current!
    const r  = c.getBoundingClientRect()
    const sx = c.offsetWidth / c.getBoundingClientRect().width
    const sy = c.offsetHeight / c.getBoundingClientRect().height
    const px = (e.clientX - r.left) * sx
    const py = (e.clientY - r.top)  * sy
    const cx2 = c.offsetWidth * 0.42
    const cy2 = c.offsetHeight / 2
    const dx = px - cx2, dy = py - cy2
    const d  = Math.sqrt(dx*dx+dy*dy)
    let a = Math.atan2(dy,dx); if(a < -Math.PI/2) a += Math.PI*2
    return hitsRef.current.find(s=>d>=s.r0&&d<=s.r1+8&&a>=s.a0&&a<s.a1) ?? null
  }

  function onClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const h = hit(e)
    if (!h) { setDrill(null); return }
    if (h.kind==='sector') setDrill(prev=>prev===h.sectorName?null:h.sectorName)
    else setDrill(h.sectorName)
    setTip(null)
  }

  function onMove(e: React.MouseEvent<HTMLCanvasElement>) {
    const h = hit(e)
    if (!h) { setTip(null); e.currentTarget.style.cursor='default'; return }
    e.currentTarget.style.cursor='pointer'
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left + 14
    const y = e.clientY - rect.top  - 8
    if (h.kind==='sector') {
      const sec = sectors.find(s=>s.name===h.sectorName)!
      setTip({ x, y, lines:[
        sec.name,
        `Market Value: ${fmtPKR(sec.value)} (${((sec.value/total)*100).toFixed(2)}%)`,
        `Total P&L: ${sec.pnl>=0?'+':''}${fmtPKR(sec.pnl)}`,
        `${sec.holdings.length} holding${sec.holdings.length!==1?'s':''}`,
        'Click to drill into companies →',
      ]})
    } else {
      const sec = sectors.find(s=>s.name===h.sectorName)!
      const hh  = sec.holdings.find(hh=>hh.symbol===h.symbol)
      if (!hh) return
      const val    = hh.ltp>0?hh.quantity*hh.ltp:hh.quantity*hh.average_price
      const pnl    = val - hh.quantity*hh.average_price
      const pnlPct = hh.quantity*hh.average_price>0 ? pnl/(hh.quantity*hh.average_price)*100 : 0
      const todayPnl = hh.ltp>0&&hh.prevClose>0 ? hh.quantity*(hh.ltp-hh.prevClose) : null
      setTip({ x, y, lines:[
        hh.symbol, hh.name,
        `Mkt Value: ${fmtPKR(val)}`,
        `P&L: ${pnl>=0?'+':''}${fmtPKR(pnl)} (${pnlPct>=0?'+':''}${pnlPct.toFixed(2)}%)`,
        todayPnl!==null ? `Today: ${todayPnl>=0?'+':''}${fmtPKR(todayPnl)}` : '',
        `Qty ${hh.quantity.toLocaleString()} @ avg ${hh.average_price.toFixed(2)}`,
      ]})
    }
  }

  const sorted = [...sectors].sort((a,b)=>b.pnl-a.pnl)

  return (
    <div>
      <style>{`@keyframes sbIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}.sb-in{animation:sbIn 0.15s ease}`}</style>

      {drill && (
        <button onClick={()=>setDrill(null)} style={{
          display:'inline-flex',alignItems:'center',gap:5,marginBottom:10,
          fontSize:11,fontWeight: 500,color:'var(--text-muted)',background:'none',
          border:'1px solid var(--bg-border)',borderRadius:6,padding:'4px 10px',cursor:'pointer',
        }}>← All Sectors</button>
      )}

      <div className="flex flex-col sm:flex-row gap-4" style={{ alignItems: 'flex-start' }}>
        {/* Canvas */}
        <div style={{ position:'relative', width:'100%' }} className="sm:flex-none sm:w-[58%]">
          <canvas ref={canvasRef}
            onClick={onClick} onMouseMove={onMove} onMouseLeave={()=>setTip(null)}
            style={{ width:'100%', height:340, display:'block' }}
          />
          {tip && (
            <div style={{
              position:'absolute', left:tip.x, top:tip.y, pointerEvents:'none', zIndex:10,
              background:'var(--bg-card)', border:'1px solid var(--bg-border)',
              borderRadius:7, padding:'8px 12px', fontSize:11, lineHeight:1.75,
              boxShadow:'0 6px 24px rgba(0,0,0,0.18)', maxWidth:230,
            }}>
              {tip.lines.filter(Boolean).map((l,i)=>(
                <div key={i} style={{
                  fontWeight:i<=1?700:400,
                  color:i===0?'var(--text-primary)':i===1?'var(--text-secondary)':'var(--text-muted)',
                  fontSize:i===0?'12px':'11px',
                }}>{l}</div>
              ))}
            </div>
          )}
        </div>

        {/* Right P&L panel — exactly like PSX reference */}
        <div style={{ flex:1, minWidth:0, display:'flex', flexDirection:'column', gap:1 }}>
          {sorted.map(sec => {
            const barW = (Math.abs(sec.pnl)/maxPnl)*90
            const up   = sec.pnl>=0
            const act  = drill===sec.name
            const pnlStr = Math.abs(sec.pnl)>=1000
              ? `${up?'+':''}${(sec.pnl/1000).toFixed(1)}K`
              : `${up?'+':''}${sec.pnl.toFixed(0)}`
            return (
              <button key={sec.name} onClick={()=>setDrill(act?null:sec.name)} style={{
                display:'grid', gridTemplateColumns:'10px 1fr auto',
                alignItems:'center', gap:8,
                padding:'6px 8px', borderRadius:5, border:'none',
                background: act ? (up?'rgba(74,190,124,0.07)':'rgba(224,82,82,0.07)') : 'transparent',
                cursor:'pointer', width:'100%',
              }}>
                {/* color strip */}
                <div style={{ width:3,height:16,borderRadius:2, background:up?GREEN:RED, justifySelf:'center' }} />
                {/* name + bar */}
                <div style={{ display:'flex', flexDirection:'column', gap:3, minWidth:0 }}>
                  <span style={{ fontSize:11,fontWeight:500,color:'var(--text-primary)',
                    overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',textAlign:'left' }}>
                    {sec.name}
                  </span>
                  <div style={{ height:3, background:'var(--bg-border)', borderRadius:2, overflow:'hidden' }}>
                    <div style={{ width:`${barW}%`, height:'100%', background:up?GREEN:RED, borderRadius:2 }} />
                  </div>
                </div>
                {/* value */}
                <span style={{ fontSize:11,fontWeight: 500,fontVariantNumeric:'tabular-nums',
                  color:up?GREEN:RED, whiteSpace:'nowrap' }}>
                  {pnlStr}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Drill-down table */}
      {drill && active && (
        <div className="sb-in" style={{ marginTop:12,border:'1px solid var(--bg-border)',borderRadius:8,overflow:'hidden' }}>
          <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',
            padding:'8px 14px',borderBottom:'1px solid var(--bg-border)',background:'var(--bg-hover)' }}>
            <div style={{ display:'flex',alignItems:'center',gap:8 }}>
              <span style={{ fontSize:12,fontWeight: 500,color:'var(--text-primary)' }}>{drill}</span>
              <span style={{ fontSize:10,padding:'1px 7px',borderRadius:10,
                background:'var(--bg-border)',color:'var(--text-muted)',fontWeight: 500 }}>
                {active.holdings.length} holding{active.holdings.length!==1?'s':''}
              </span>
              <span style={{ fontSize:11,fontWeight: 500,color:active.pnl>=0?GREEN:RED }}>
                {active.pnl>=0?'+':''}{fmtPKR(active.pnl)}
              </span>
            </div>
            <button onClick={()=>setDrill(null)}
              style={{ background:'none',border:'none',cursor:'pointer',color:'var(--text-muted)',fontSize:18,lineHeight:1,padding:'0 4px' }}>×</button>
          </div>
          <table style={{ width:'100%',fontSize:11,borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ borderBottom:'1px solid var(--bg-border)' }}>
                {['Symbol','Company','Qty','Avg Price','Mkt Value','P&L','Return'].map(col=>(
                  <th key={col} style={{ textAlign:'left',padding:'7px 12px',fontSize:9,fontWeight: 500,color:'var(--text-muted)',whiteSpace:'nowrap' }}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {active.holdings.map(h=>{
                const cost=h.quantity*h.average_price
                const mktV=h.ltp>0?h.quantity*h.ltp:cost
                const pnl=mktV-cost, pct=cost>0?pnl/cost*100:0, up=pnl>=0
                return (
                  <tr key={h.id} style={{ borderBottom:'1px solid var(--bg-border)' }}
                    onMouseEnter={e=>(e.currentTarget as HTMLElement).style.background='var(--bg-hover)'}
                    onMouseLeave={e=>(e.currentTarget as HTMLElement).style.background='transparent'}>
                    <td style={{ padding:'8px 12px' }}>
                      <a href={`/stocks/${h.symbol}`} style={{ color:'#FEA500',fontWeight: 500,textDecoration:'none' }}>{h.symbol}</a>
                    </td>
                    <td style={{ padding:'8px 12px',color:'var(--text-secondary)',maxWidth:140,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' }}>{h.name}</td>
                    <td style={{ padding:'8px 12px',color:'var(--text-secondary)',fontVariantNumeric:'tabular-nums' }}>{h.quantity.toLocaleString()}</td>
                    <td style={{ padding:'8px 12px',color:'var(--text-secondary)',fontVariantNumeric:'tabular-nums' }}>{h.average_price.toFixed(2)}</td>
                    <td style={{ padding:'8px 12px',fontWeight: 500,color:'var(--text-primary)',fontVariantNumeric:'tabular-nums' }}>{fmtPKR(mktV)}</td>
                    <td style={{ padding:'8px 12px',fontWeight: 500,fontVariantNumeric:'tabular-nums',color:up?GREEN:RED }}>{up?'+':''}{fmtPKR(pnl)}</td>
                    <td style={{ padding:'8px 12px',fontWeight: 500,fontVariantNumeric:'tabular-nums',color:up?GREEN:RED }}>{up?'+':''}{pct.toFixed(2)}%</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div style={{ display:'flex',justifyContent:'space-between',padding:'8px 12px',
            borderTop:'1px solid var(--bg-border)',background:'var(--bg-hover)' }}>
            <span style={{ fontSize:10,fontWeight: 500,color:'var(--text-muted)' }}>Sector Total</span>
            <span style={{ fontSize:12,fontWeight: 500,color:'var(--text-primary)',fontVariantNumeric:'tabular-nums' }}>{fmtPKR(active.value)}</span>
          </div>
        </div>
      )}
    </div>
  )
}

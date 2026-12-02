import Link  from 'next/link'
import Image from 'next/image'

// Animated 404: grid backdrop, glowing orbs, a "market chart" line that
// draws itself and crashes, a floating gradient 404 and a ticker chip.
export default function NotFound() {
  return (
    <div className="nf-root">
      <style>{`
        .nf-root{position:relative;min-height:100vh;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;
          background:var(--bg-page);padding:24px 16px;text-align:center}
        .nf-grid{position:absolute;inset:0;pointer-events:none;
          background-image:linear-gradient(var(--bg-border) 1px,transparent 1px),linear-gradient(90deg,var(--bg-border) 1px,transparent 1px);
          background-size:44px 44px;opacity:.35;
          mask-image:radial-gradient(ellipse at center,#000 20%,transparent 70%);-webkit-mask-image:radial-gradient(ellipse at center,#000 20%,transparent 70%);
          animation:nf-pan 30s linear infinite}
        .nf-orb{position:absolute;border-radius:50%;filter:blur(70px);pointer-events:none;opacity:.35}
        .nf-orb.a{width:340px;height:340px;background:#FEA500;top:12%;left:14%;animation:nf-drift 14s ease-in-out infinite}
        .nf-orb.b{width:280px;height:280px;background:#dc2626;bottom:10%;right:14%;opacity:.22;animation:nf-drift 18s ease-in-out infinite reverse}
        .nf-chart{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);width:100%;height:260px;pointer-events:none;opacity:.5}
        .nf-line{fill:none;stroke:url(#nfg);stroke-width:3;stroke-linecap:round;stroke-linejoin:round;
          stroke-dasharray:2400;stroke-dashoffset:2400;animation:nf-draw 3.2s cubic-bezier(.6,0,.3,1) .2s forwards}
        .nf-card{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;max-width:520px}
        .nf-in{opacity:0;transform:translateY(14px);animation:nf-up .7s cubic-bezier(.2,.8,.2,1) forwards}
        .nf-404{font-size:clamp(96px,20vw,168px);font-weight:900;line-height:1;letter-spacing:-.04em;font-variant-numeric:tabular-nums;
          background:linear-gradient(135deg,#FFC94D 0%,#FEA500 45%,#986300 100%);-webkit-background-clip:text;background-clip:text;color:transparent;
          filter:drop-shadow(0 12px 40px rgba(254,165,0,.35));animation:nf-float 5s ease-in-out infinite}
        .nf-chip{display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;
          background:color-mix(in srgb,#dc2626 12%,transparent);color:#ef4444;border:1px solid color-mix(in srgb,#dc2626 30%,transparent)}
        .nf-dot{width:7px;height:7px;border-radius:50%;background:#ef4444;box-shadow:0 0 0 0 rgba(239,68,68,.6);animation:nf-ping 1.6s infinite}
        .nf-btn{display:inline-flex;align-items:center;gap:8px;padding:11px 22px;border-radius:10px;font-size:14px;font-weight:700;text-decoration:none;
          transition:transform .2s,box-shadow .2s,border-color .2s,color .2s}
        .nf-btn.p{background:linear-gradient(135deg,#FEA500,#986300);color:#fff;box-shadow:0 8px 24px -8px rgba(254,165,0,.6)}
        .nf-btn.p:hover{transform:translateY(-2px);box-shadow:0 14px 30px -8px rgba(254,165,0,.7)}
        .nf-btn.s{border:1px solid var(--bg-border);color:var(--text-primary);background:var(--bg-card)}
        .nf-btn.s:hover{transform:translateY(-2px);border-color:#FEA500;color:#FEA500}
        .nf-arrow{transition:transform .2s}.nf-btn:hover .nf-arrow{transform:translateX(3px)}
        @keyframes nf-draw{to{stroke-dashoffset:0}}
        @keyframes nf-up{to{opacity:1;transform:none}}
        @keyframes nf-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
        @keyframes nf-drift{0%,100%{transform:translate(0,0)}50%{transform:translate(40px,30px)}}
        @keyframes nf-pan{to{background-position:44px 44px}}
        @keyframes nf-ping{0%{box-shadow:0 0 0 0 rgba(239,68,68,.6)}100%{box-shadow:0 0 0 10px rgba(239,68,68,0)}}
        @media (prefers-reduced-motion:reduce){.nf-root *{animation:none!important}.nf-in{opacity:1;transform:none}.nf-line{stroke-dashoffset:0}}
      `}</style>

      <div className="nf-orb a" />
      <div className="nf-orb b" />

      <svg className="nf-chart" viewBox="0 0 1200 260" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="nfg" x1="0" x2="1">
            <stop offset="0" stopColor="#16a34a" stopOpacity=".1" />
            <stop offset=".55" stopColor="#FEA500" />
            <stop offset="1" stopColor="#dc2626" />
          </linearGradient>
        </defs>
        <path className="nf-line" d="M0 190 L90 170 L160 182 L240 140 L320 152 L400 110 L470 124 L550 80 L620 96 L690 60 L760 74 L820 50 L880 70 L930 150 L980 130 L1040 220 L1100 205 L1200 250" />
      </svg>

      <div className="nf-card">
        <div className="nf-in" style={{ animationDelay: '.05s', marginBottom: 28 }}>
          <Image src="/images/logo.svg" alt="Stockifyy" width={140} height={36} style={{ height: 'auto', objectFit: 'contain' }} priority />
        </div>

        <div className="nf-in" style={{ animationDelay: '.15s', marginBottom: 18 }}>
          <span className="nf-chip"><span className="nf-dot" /> PAGE · 404 ▼ −100%</span>
        </div>

        <div className="nf-in" style={{ animationDelay: '.25s' }}>
          <div className="nf-404">404</div>
        </div>

        <h1 className="nf-in" style={{ animationDelay: '.4s', fontSize: 26, fontWeight: 800, color: 'var(--text-primary)', margin: '14px 0 10px' }}>
          This page went off the board
        </h1>
        <p className="nf-in" style={{ animationDelay: '.5s', fontSize: 15, color: 'var(--text-secondary)', maxWidth: 400, lineHeight: 1.6, margin: '0 0 32px' }}>
          The page you&apos;re looking for doesn&apos;t exist, has been moved, or isn&apos;t available right now.
        </p>

        <div className="nf-in" style={{ animationDelay: '.6s', display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link href="/dashboard" className="nf-btn p">
            Back to Dashboard <span className="nf-arrow">→</span>
          </Link>
          <Link href="/stocks" className="nf-btn s">Browse stocks</Link>
        </div>
      </div>
    </div>
  )
}

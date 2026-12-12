import { cn } from "@/lib/utils";

const TILES = [
  { x: 150, y: 74, c: "#f59e0b" },
  { x: 186, y: 74, c: "#34d399" },
  { x: 222, y: 74, c: "#60a5fa" },
  { x: 150, y: 104, c: "#f472b6" },
  { x: 186, y: 104, c: "#fbbf24" },
  { x: 222, y: 104, c: "#a78bfa" },
  { x: 150, y: 134, c: "#34d399" },
  { x: 186, y: 134, c: "#f87171" },
  { x: 222, y: 134, c: "#f59e0b" },
];

/** Decorative restaurant scene for the login brand panel: POS tablet, receipt printer, covered plate and floating food. */
export function LoginIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 290" aria-hidden className={cn("lg-anim h-auto w-full", className)}>
      <defs>
        <linearGradient id="lg-dome" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f8fafc" />
          <stop offset="0.55" stopColor="#cbd5e1" />
          <stop offset="1" stopColor="#94a3b8" />
        </linearGradient>
        <radialGradient id="lg-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#6ee7b7" stopOpacity="0.35" />
          <stop offset="1" stopColor="#6ee7b7" stopOpacity="0" />
        </radialGradient>
        <clipPath id="lg-receipt-clip">
          <rect x="336" y="40" width="80" height="113" />
        </clipPath>
      </defs>

      <ellipse cx="225" cy="140" rx="210" ry="130" fill="url(#lg-glow)" />

      {/* Counter top */}
      <rect x="8" y="258" width="424" height="7" rx="3.5" fill="#ffffff" fillOpacity="0.16" />

      {/* Tablet stand and tablet */}
      <path d="M214 182 h30 l12 76 h-54 Z" fill="#0b1220" fillOpacity="0.85" />
      <rect x="130" y="40" width="200" height="142" rx="14" fill="#0b1220" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2" />
      <rect x="142" y="52" width="176" height="118" rx="6" fill="#122033" />
      <rect x="142" y="52" width="176" height="14" rx="6" fill="#ffffff" fillOpacity="0.07" />
      <circle cx="151" cy="59" r="2.5" fill="#34d399" />
      <rect x="158" y="57.5" width="34" height="3" rx="1.5" fill="#ffffff" fillOpacity="0.35" />

      {TILES.map((t, i) => (
        <g key={i}>
          <rect x={t.x} y={t.y} width="30" height="24" rx="4" fill="#ffffff" fillOpacity="0.07" />
          <rect x={t.x + 5} y={t.y + 5} width="9" height="9" rx="2.5" fill={t.c} />
          <rect x={t.x + 5} y={t.y + 17} width="18" height="2.5" rx="1.2" fill="#ffffff" fillOpacity="0.35" />
        </g>
      ))}
      {/* A tap on one tile, then the selected tile glows. */}
      <rect x="186" y="104" width="30" height="24" rx="4" fill="none" stroke="#34d399" strokeWidth="1.6" className="lg-tile" />
      <circle cx="201" cy="116" r="9" fill="#ffffff" fillOpacity="0.5" className="lg-ripple" />

      {/* Bill panel on the tablet */}
      <rect x="262" y="72" width="48" height="88" rx="4" fill="#ffffff" fillOpacity="0.06" />
      {[80, 90, 100, 110].map((y, i) => (
        <g key={y} className="lg-billrow" style={{ animationDelay: `${i * 0.35}s` }}>
          <rect x="267" y={y} width="22" height="3" rx="1.5" fill="#ffffff" fillOpacity="0.4" />
          <rect x="295" y={y} width="10" height="3" rx="1.5" fill="#ffffff" fillOpacity="0.4" />
        </g>
      ))}
      <rect x="267" y="140" width="38" height="12" rx="3" fill="#10b981" />
      <rect x="273" y="144.5" width="26" height="3" rx="1.5" fill="#ffffff" fillOpacity="0.85" />

      {/* Receipt printer: the bill slides out of the top and is torn off. */}
      <g clipPath="url(#lg-receipt-clip)">
        <g className="lg-print">
          <path
            d="M352 153 V78 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 V153 Z"
            fill="#ffffff"
          />
          <rect x="360" y="86" width="22" height="3" rx="1.5" fill="#94a3b8" />
          <rect x="358" y="96" width="18" height="2.5" rx="1.2" fill="#cbd5e1" />
          <rect x="382" y="96" width="8" height="2.5" rx="1.2" fill="#cbd5e1" />
          <rect x="358" y="104" width="22" height="2.5" rx="1.2" fill="#cbd5e1" />
          <rect x="382" y="104" width="8" height="2.5" rx="1.2" fill="#cbd5e1" />
          <rect x="358" y="112" width="14" height="2.5" rx="1.2" fill="#cbd5e1" />
          <rect x="382" y="112" width="8" height="2.5" rx="1.2" fill="#cbd5e1" />
          <path d="M358 121 h32" stroke="#cbd5e1" strokeDasharray="2 2" />
          <rect x="358" y="127" width="14" height="3.5" rx="1.5" fill="#047857" />
          <rect x="380" y="127" width="10" height="3.5" rx="1.5" fill="#047857" />
        </g>
      </g>
      <rect x="340" y="150" width="70" height="38" rx="9" fill="#e2e8f0" />
      <rect x="340" y="150" width="70" height="10" rx="5" fill="#f8fafc" />
      <rect x="350" y="151.5" width="50" height="3" rx="1.5" fill="#64748b" />
      <circle cx="398" cy="174" r="3" fill="#10b981" className="lg-led" />
      <rect x="350" y="171" width="24" height="5" rx="2.5" fill="#cbd5e1" />

      {/* Plate with food and a cloche that lifts to show the steam. */}
      <ellipse cx="80" cy="252" rx="60" ry="9" fill="#ffffff" />
      <ellipse cx="80" cy="250" rx="46" ry="5" fill="#e2e8f0" />
      <path d="M50 250 Q80 220 110 250 Z" fill="#f59e0b" />
      <circle cx="70" cy="238" r="2.5" fill="#16a34a" />
      <circle cx="86" cy="234" r="2.5" fill="#16a34a" />
      <circle cx="95" cy="242" r="2" fill="#dc2626" />
      <circle cx="64" cy="245" r="2" fill="#fde68a" />
      <g fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.85">
        <path className="lg-steam" d="M68 222 q-6 -8 0 -16 q6 -8 0 -16" />
        <path className="lg-steam" style={{ animationDelay: "0.25s" }} d="M82 218 q-6 -8 0 -16 q6 -8 0 -16" />
        <path className="lg-steam" style={{ animationDelay: "0.5s" }} d="M96 222 q-6 -8 0 -16 q6 -8 0 -16" />
      </g>
      <g className="lg-lid">
        <path d="M32 251 A48 44 0 0 1 128 251 Z" fill="url(#lg-dome)" />
        <path d="M46 236 A36 32 0 0 1 72 214" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" strokeOpacity="0.8" />
        <rect x="28" y="248" width="104" height="6" rx="3" fill="#94a3b8" />
        <circle cx="80" cy="203" r="6" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.5" />
      </g>

      {/* KOT ticket */}
      <g transform="translate(152 196) rotate(-8)">
        <g className="lg-float" style={{ animationDelay: "0.8s" }}>
          <rect width="38" height="46" rx="4" fill="#fef3c7" />
          <rect x="6" y="6" width="18" height="4" rx="2" fill="#b45309" />
          <rect x="6" y="15" width="26" height="2.5" rx="1.2" fill="#d97706" fillOpacity="0.6" />
          <rect x="6" y="22" width="20" height="2.5" rx="1.2" fill="#d97706" fillOpacity="0.6" />
          <rect x="6" y="29" width="24" height="2.5" rx="1.2" fill="#d97706" fillOpacity="0.6" />
          <circle cx="30" cy="39" r="3.5" fill="#10b981" />
        </g>
      </g>

      {/* Pizza slice */}
      <g transform="translate(40 58) rotate(-14)">
        <g className="lg-float">
          <path d="M0 6 Q24 -6 48 6 L24 56 Z" fill="#fbbf24" />
          <path d="M0 6 Q24 -6 48 6" fill="none" stroke="#b45309" strokeWidth="6" strokeLinecap="round" />
          <circle cx="18" cy="16" r="4" fill="#dc2626" />
          <circle cx="31" cy="22" r="3.5" fill="#dc2626" />
          <circle cx="23" cy="34" r="3" fill="#dc2626" />
          <circle cx="28" cy="12" r="1.6" fill="#16a34a" />
        </g>
      </g>

      {/* Coffee cup */}
      <g transform="translate(372 212)">
        <g className="lg-float" style={{ animationDelay: "1.6s" }}>
          <g fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.7">
            <path className="lg-steam-soft" d="M12 6 q-4 -5 0 -10 q4 -5 0 -10" />
            <path className="lg-steam-soft" style={{ animationDelay: "0.6s" }} d="M22 6 q-4 -5 0 -10 q4 -5 0 -10" />
          </g>
          <path d="M2 10 h32 l-4 26 a5 5 0 0 1 -5 4 h-14 a5 5 0 0 1 -5 -4 Z" fill="#ffffff" />
          <path d="M33 16 h4 a6 6 0 0 1 0 12 h-5" fill="none" stroke="#ffffff" strokeWidth="3" />
          <rect x="4" y="18" width="28" height="6" fill="#10b981" />
        </g>
      </g>

      {/* Sparkles */}
      {[
        [118, 30, 0],
        [338, 22, 1.2],
        [24, 190, 2.1],
        [424, 118, 0.6],
      ].map(([x, y, d]) => (
        <path
          key={`${x}-${y}`}
          className="lg-twinkle"
          style={{ animationDelay: `${d}s` }}
          d={`M${x} ${y - 7} Q${x} ${y} ${x + 7} ${y} Q${x} ${y} ${x} ${y + 7} Q${x} ${y} ${x - 7} ${y} Q${x} ${y} ${x} ${y - 7} Z`}
          fill="#fde68a"
        />
      ))}
    </svg>
  );
}

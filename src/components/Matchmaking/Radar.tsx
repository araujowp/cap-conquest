function Beam({ red = false }: { red?: boolean }) {
  const color = red ? '#ff495e' : '#37daff'
  const name = red ? 'red' : 'cyan'
  return (
    <g transform={red ? 'rotate(180)' : undefined} style={{ color }}>
      <defs>
        <linearGradient id={name} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="currentColor" />
          <stop offset=".48" stopColor="currentColor" stopOpacity=".9" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${name})`} fill="none" strokeLinecap="round">
        <path strokeWidth="2.8" d="M -11 145 A 146 146 0 0 1 3 -146" transform="rotate(-31)" opacity=".72" />
        <path strokeWidth="1" d="M -12 137 A 138 138 0 0 1 -20 -136" transform="rotate(9)" opacity=".45" />
        <g className="beam">
          <path strokeWidth="7.5" d="M -8 123 A 124 124 0 0 1 -16 -123" opacity=".8" />
          <path strokeWidth="3.8" d="M -8 123 A 124 124 0 0 1 -16 -123" />
          <path strokeWidth="1.8" stroke="white" opacity=".74" d="M -105 -66 A 124 124 0 0 1 -16 -123" />
        </g>
        <path strokeDasharray="18 8 2 5 4 9" opacity=".55" d="M -67 102 Q -124 78 -119 18 T -66 -112" />
      </g>
      <g fill="currentColor" className="sparks">
        <circle cx="-16" cy="-123" fill="white" r="2.3" />
        <circle cx="-153" cy="-19" r="1.4" />
        <circle cx="-92" cy="-118" r=".9" />
        <circle cx="-129" cy="81" r="1.6" />
        <circle cx="-98" cy="-91" r="1.2" />
        <circle cx="-67" cy="129" r="1.1" />
        <circle cx="-111" cy="43" r="1" />
        <circle cx="-139" cy="-58" r=".95" />
      </g>
    </g>
  )
}

export function Radar() {
  return (
    <svg className="radar" viewBox="-166 -166 332 332" aria-hidden="true">
      <defs>
        <linearGradient id="dial">
          <stop stopColor="#62dfff" />
          <stop offset=".5" stopColor="#aab3ce" />
          <stop offset="1" stopColor="#ff707c" />
        </linearGradient>
        <radialGradient id="face">
          <stop stopColor="#142338" />
          <stop offset=".8" stopColor="#132034" />
          <stop offset="1" stopColor="#101827" stopOpacity=".9" />
        </radialGradient>
      </defs>
      <circle r="106" fill="url(#face)" stroke="url(#dial)" strokeOpacity=".52" strokeWidth="2.4" />
      <circle r="98" fill="none" stroke="url(#dial)" strokeWidth="6" strokeDasharray="1.2 4.8" pathLength="600" opacity=".38" />
      <circle r="96" fill="none" stroke="url(#dial)" strokeWidth="10" strokeDasharray="1.8 148.2" pathLength="600" opacity=".68" />
      <g className="orbit">
        <Beam />
        <Beam red />
      </g>
    </svg>
  )
}

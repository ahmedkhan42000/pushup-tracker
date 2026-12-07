interface RingProps {
  value: number
  target: number
  size?: number
  children?: React.ReactNode
}

/**
 * Orange progress ring: a dotted track, a progress arc with a knob at its end,
 * and a filled orange disc in the middle for the number.
 */
export function Ring({ value, target, size = 260, children }: RingProps) {
  const stroke = 10
  const r = size / 2 - stroke
  const c = 2 * Math.PI * r
  const pct = target > 0 ? Math.min(value / target, 1) : 0
  const done = target > 0 && value >= target
  const discR = r - 26

  return (
    <div className={`ring ${done ? 'ring--done' : ''}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id="ring-disc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff8a3d" />
            <stop offset="100%" stopColor="#f2540c" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--track)"
          strokeWidth={3}
          strokeDasharray="1 9"
          strokeLinecap="round"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--orange)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          opacity={pct > 0 ? 1 : 0}
          className="ring__bar"
        />
        <circle cx={size / 2} cy={size / 2} r={discR} fill="url(#ring-disc)" className="ring__disc" />
        {/* Knob sits at 12 o'clock and the group rotates, so it follows the arc while animating. */}
        <g className="ring__knob" style={{ transform: `rotate(${pct * 360}deg)`, transformOrigin: 'center' }}>
          <circle cx={size / 2} cy={stroke} r={11} fill="var(--orange)" stroke="#fff" strokeWidth={4} />
        </g>
      </svg>
      <div className="ring__center">{children}</div>
    </div>
  )
}

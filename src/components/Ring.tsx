interface RingProps {
  value: number
  target: number
  size?: number
  stroke?: number
  children?: React.ReactNode
}

/** Apple-Watch-style progress ring. Fills to 100% and glows when the target is hit. */
export function Ring({ value, target, size = 240, stroke = 22, children }: RingProps) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = target > 0 ? Math.min(value / target, 1) : 0
  const done = target > 0 && value >= target

  return (
    <div className={`ring ${done ? 'ring--done' : ''}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          opacity={pct > 0 ? 1 : 0}
          strokeDasharray={`${c * pct} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="ring__bar"
        />
      </svg>
      <div className="ring__center">{children}</div>
    </div>
  )
}

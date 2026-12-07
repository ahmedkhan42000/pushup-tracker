import { useState } from 'react'

export interface Bar {
  key: string
  label: string // axis label ('' to skip)
  title: string // full label shown when selected
  value: number
  hit?: boolean
}

/**
 * Single-series bar chart. Tap or hover a bar to read its exact value in the
 * readout line above the plot. An optional dashed line marks the daily target.
 */
export function BarChart({ bars, target, unit, summary }: { bars: Bar[]; target?: number; unit: string; summary: string }) {
  const [sel, setSel] = useState<number | null>(null)
  const W = 320
  const H = 150
  const padTop = 8
  const padBottom = 20
  const plotH = H - padTop - padBottom
  const max = Math.max(1, target ?? 0, ...bars.map((b) => b.value))
  const slot = W / bars.length
  const gap = Math.max(2, slot * 0.28)
  const bw = Math.max(2, slot - gap)
  const y = (v: number) => padTop + plotH - (v / max) * plotH
  const picked = sel != null ? bars[sel] : null

  return (
    <div className="chart">
      <p className="chart__readout" aria-live="polite">
        {picked ? (
          <>
            <strong>{picked.value}</strong> {unit} · {picked.title}
          </>
        ) : (
          summary
        )}
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="chart__svg"
        role="img"
        aria-label={`Bar chart: ${summary}`}
        onMouseLeave={() => setSel(null)}
      >
        <line x1={0} x2={W} y1={padTop + plotH} y2={padTop + plotH} className="chart__axis" />
        {bars.map((b, i) => {
          const x = i * slot + gap / 2
          const top = y(b.value)
          const h = padTop + plotH - top
          const r = Math.min(4, bw / 2, h)
          return (
            <g key={b.key}>
              {b.value > 0 && (
                <path
                  className={`chart__bar ${b.hit ? 'is-hit' : ''} ${sel === i ? 'is-sel' : ''}`}
                  d={`M${x},${padTop + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${padTop + plotH} Z`}
                />
              )}
              {b.label && (
                <text x={x + bw / 2} y={H - 4} className="chart__label" textAnchor="middle">
                  {b.label}
                </text>
              )}
              {/* Hit area larger than the bar */}
              <rect
                x={i * slot}
                y={0}
                width={slot}
                height={H}
                fill="transparent"
                onMouseEnter={() => setSel(i)}
                onClick={() => setSel(sel === i ? null : i)}
              >
                <title>{`${b.title}: ${b.value} ${unit}`}</title>
              </rect>
            </g>
          )
        })}
        {target != null && target > 0 && (
          <>
            <line x1={0} x2={W} y1={y(target)} y2={y(target)} className="chart__target" />
            <text x={W - 2} y={y(target) - 4} className="chart__target-label" textAnchor="end">
              target {target}
            </text>
          </>
        )}
      </svg>
    </div>
  )
}

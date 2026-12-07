import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { BarChart, type Bar } from '../components/BarChart'
import { db } from '../db'
import { useSettings, useToday } from '../hooks'
import { addDays, fromDayKey } from '../lib/date'
import { currentStreak, dailyTotals, longestStreak, targetFor, weekStart } from '../lib/stats'

/** Stable empty list so memoised values don't recompute while data loads. */
const NONE: never[] = []

type Range = 'week' | 'month' | 'year'
const HEAT_WEEKS = 18

function shortDate(day: string) {
  return fromDayKey(day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

export function Stats() {
  const settings = useSettings()
  const today = useToday()
  const [range, setRange] = useState<Range>('week')
  const [heatSel, setHeatSel] = useState<string | null>(null)

  const pushupSets = useLiveQuery(() => db.pushupSets.toArray(), []) ?? NONE
  const sessions = useLiveQuery(() => db.gymSessions.filter((s) => s.end != null).toArray(), []) ?? NONE
  const gymSets = useLiveQuery(() => db.gymSets.toArray(), []) ?? NONE
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? NONE

  const totals = useMemo(() => dailyTotals(pushupSets), [pushupSets])
  const total = (d: string) => totals.get(d) ?? 0
  const hit = (d: string) => total(d) > 0 && total(d) >= targetFor(d, settings)

  const streak = currentStreak(totals, today, settings)
  const longest = longestStreak(totals, settings)
  const allTime = pushupSets.reduce((s, x) => s + x.count, 0)
  const bestDay = Math.max(0, ...totals.values())
  const biggestSet = Math.max(0, ...pushupSets.map((s) => s.count))
  const daysHit = [...totals.keys()].filter(hit).length
  let last30 = 0
  for (let i = 0; i < 30; i++) last30 += total(addDays(today, -i))

  // ---- Chart data ----
  const bars: Bar[] = []
  let summary = ''
  if (range === 'week' || range === 'month') {
    const n = range === 'week' ? 7 : 30
    for (let i = n - 1; i >= 0; i--) {
      const d = addDays(today, -i)
      const date = fromDayKey(d)
      bars.push({
        key: d,
        label:
          range === 'week'
            ? date.toLocaleDateString(undefined, { weekday: 'narrow' })
            : i % 7 === 0
              ? String(date.getDate())
              : '',
        title: shortDate(d),
        value: total(d),
        hit: hit(d),
      })
    }
    const sum = bars.reduce((s, b) => s + b.value, 0)
    summary = `${sum} pushups · ${Math.round(sum / n)}/day avg · ${bars.filter((b) => b.hit).length}/${n} days on target`
  } else {
    const now = fromDayKey(today)
    const monthTotals = new Map<string, number>()
    for (const [d, v] of totals) monthTotals.set(d.slice(0, 7), (monthTotals.get(d.slice(0, 7)) ?? 0) + v)
    for (let i = 11; i >= 0; i--) {
      const m = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`
      bars.push({
        key,
        label: m.toLocaleDateString(undefined, { month: 'narrow' }),
        title: m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
        value: monthTotals.get(key) ?? 0,
      })
    }
    summary = `${bars.reduce((s, b) => s + b.value, 0)} pushups in the last 12 months`
  }

  // ---- Heatmap: columns are weeks (Mon→Sun), newest on the right ----
  const firstMonday = addDays(weekStart(today), -7 * (HEAT_WEEKS - 1))
  const heatLevel = (d: string) => {
    if (d > today) return -1
    const v = total(d)
    if (v === 0) return 0
    const ratio = v / targetFor(d, settings)
    if (ratio >= 1.5) return 4
    if (ratio >= 1) return 3
    if (ratio >= 0.5) return 2
    return 1
  }

  // ---- Gym ----
  const gymThisWeek = sessions.filter((s) => s.day >= weekStart(today)).length
  const gymThisMonth = sessions.filter((s) => s.day.slice(0, 7) === today.slice(0, 7)).length
  const exName = new Map(exercises.map((e) => [e.id, e.name]))
  const topLifts = useMemo(() => {
    const best = new Map<string, number>()
    for (const s of gymSets) if (s.weight != null) best.set(s.exerciseId, Math.max(best.get(s.exerciseId) ?? 0, s.weight))
    return [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [gymSets])

  return (
    <section className="screen">
      <header className="page-head">
        <p className="eyebrow">Progress</p>
        <h1>Stats</h1>
      </header>

      <div className="pill-stats">
        <div>
          <span className="pill-stats__icon">🔥</span>
          <strong>{streak}</strong>
          <small>streak</small>
        </div>
        <div>
          <span className="pill-stats__icon">🏆</span>
          <strong>{longest}</strong>
          <small>longest</small>
        </div>
        <div>
          <span className="pill-stats__icon">💪</span>
          <strong>{allTime}</strong>
          <small>all time</small>
        </div>
      </div>

      <div className="card">
        <div className="card__row">
          <h2 className="card__title">Pushups</h2>
          <div className="segmented" role="tablist" aria-label="Time range">
            {(['week', 'month', 'year'] as const).map((r) => (
              <button key={r} type="button" role="tab" aria-selected={range === r} className={range === r ? 'is-on' : ''} onClick={() => setRange(r)}>
                {r === 'week' ? 'Week' : r === 'month' ? 'Month' : 'Year'}
              </button>
            ))}
          </div>
        </div>
        <BarChart key={range} bars={bars} target={range === 'year' ? undefined : settings.dailyTarget} unit="pushups" summary={summary} />
      </div>

      <div className="card">
        <div className="card__row">
          <h2 className="card__title">Streak calendar</h2>
          <span className="muted-sm">{HEAT_WEEKS} weeks</span>
        </div>
        <p className="chart__readout">
          {heatSel ? (
            <>
              <strong>{total(heatSel)}</strong> pushups · {shortDate(heatSel)} {hit(heatSel) ? '✓' : ''}
            </>
          ) : (
            'Tap a day to see its total'
          )}
        </p>
        <div className="heat" style={{ gridTemplateColumns: `repeat(${HEAT_WEEKS}, 1fr)` }}>
          {Array.from({ length: HEAT_WEEKS }, (_, w) =>
            Array.from({ length: 7 }, (_, dow) => {
              const d = addDays(firstMonday, w * 7 + dow)
              const lvl = heatLevel(d)
              return (
                <button
                  key={d}
                  type="button"
                  className={`heat__cell lvl-${lvl} ${d === today ? 'is-today' : ''} ${heatSel === d ? 'is-sel' : ''}`}
                  style={{ gridColumn: w + 1, gridRow: dow + 1 }}
                  disabled={lvl < 0}
                  aria-label={`${shortDate(d)}: ${total(d)} pushups`}
                  onClick={() => setHeatSel(heatSel === d ? null : d)}
                />
              )
            }),
          )}
        </div>
        <div className="heat__legend">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} className={`heat__cell lvl-${l}`} />
          ))}
          <span>More</span>
          <span className="heat__key">Dark orange = target hit</span>
        </div>
      </div>

      <div className="card">
        <h2 className="card__title">Records</h2>
        <div className="records">
          <div><small>Best day</small><strong>{bestDay}</strong></div>
          <div><small>Biggest set</small><strong>{biggestSet}</strong></div>
          <div><small>Days on target</small><strong>{daysHit}</strong></div>
          <div><small>30-day average</small><strong>{Math.round(last30 / 30)}</strong></div>
        </div>
      </div>

      <div className="card">
        <h2 className="card__title">Gym</h2>
        <div className="records">
          <div><small>This week</small><strong>{gymThisWeek}<em>/{settings.gymWeeklyGoal}</em></strong></div>
          <div><small>This month</small><strong>{gymThisMonth}</strong></div>
          <div><small>Total workouts</small><strong>{sessions.length}</strong></div>
          <div><small>Total sets</small><strong>{gymSets.length}</strong></div>
        </div>
        <h3 className="subhead">Heaviest lifts</h3>
        {topLifts.length === 0 ? (
          <p className="empty">Log sets with a weight to see your personal bests.</p>
        ) : (
          <ul className="lifts">
            {topLifts.map(([id, w]) => (
              <li key={id}>
                <span>{exName.get(id) ?? 'Exercise'}</span>
                <strong>{w} kg</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

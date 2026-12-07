import { useCallback, useEffect, useState } from 'react'
import { addPushups, deletePushupSet, setDailyTarget } from '../actions'
import { NumberPicker } from '../components/NumberPicker'
import { Ring } from '../components/Ring'
import { Sheet } from '../components/Sheet'
import type { Tab } from '../components/TabBar'
import type { PushupSet } from '../db'
import { useDaySets, useHour, usePushupStats, useSettings, useToday } from '../hooks'
import { fromDayKey } from '../lib/date'

const QUICK = [5, 10, 20]
const CHIPS = [5, 10, 15, 20, 25, 30, 40, 50]

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function pep(total: number, target: number) {
  if (total === 0) return "Let's get the first set in 💪"
  if (total >= target) return 'Target smashed. Legend. 🏆'
  if (total >= target * 0.75) return 'Almost there, finish strong!'
  if (total >= target * 0.5) return 'Halfway done, keep going!'
  return 'Good start, keep stacking sets.'
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export function Today({ onGo }: { onGo: (t: Tab) => void }) {
  const settings = useSettings()
  const target = settings.dailyTarget
  const today = useToday()
  const hour = useHour()
  const sets = useDaySets(today)
  const stats = usePushupStats(today, target)
  const total = sets.reduce((s, x) => s + x.count, 0)
  const left = Math.max(target - total, 0)
  const avgSet = sets.length ? Math.round(total / sets.length) : 0

  const [addOpen, setAddOpen] = useState(false)
  const [addValue, setAddValue] = useState(10)
  const [targetOpen, setTargetOpen] = useState(false)
  const [targetValue, setTargetValue] = useState(target)
  const [undo, setUndo] = useState<PushupSet | null>(null)
  const [pop, setPop] = useState(0) // bumps to replay the "+N" animation

  // Hide the undo toast after a few seconds.
  useEffect(() => {
    if (!undo) return
    const t = window.setTimeout(() => setUndo(null), 4000)
    return () => window.clearTimeout(t)
  }, [undo])

  const log = useCallback(async (count: number) => {
    if (!Number.isFinite(count) || count <= 0) return
    const set = await addPushups(count)
    setUndo(set)
    setPop((p) => p + 1)
  }, [setUndo, setPop])

  const closeAdd = useCallback(() => setAddOpen(false), [setAddOpen])
  const closeTarget = useCallback(() => setTargetOpen(false), [setTargetOpen])

  const dateLabel = fromDayKey(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <section className="screen">
      {/* Orange hero */}
      <header className="hero">
        <div className="hero__top">
          <span className="hero__date">{dateLabel}</span>
          <button type="button" className="icon-btn icon-btn--glass" aria-label="Settings" onClick={() => onGo('settings')}>
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></svg>
          </button>
        </div>
        <h1 className="hero__title">{greeting(hour)}</h1>
        <p className="hero__sub">{pep(total, target)}</p>
        <dl className="hero__stats">
          <div>
            <dt>Streak</dt>
            <dd>{stats.streak}<small>{stats.streak === 1 ? 'day' : 'days'}</small></dd>
          </div>
          <div>
            <dt>Best day</dt>
            <dd>{stats.best}</dd>
          </div>
          <div>
            <dt>This week</dt>
            <dd>{stats.week}</dd>
          </div>
        </dl>
      </header>

      {/* Ring + logging */}
      <div className="card today">
        <div className="today__ring">
          <Ring value={total} target={target}>
            <span key={pop} className={`ring__value ${pop ? 'is-pop' : ''}`}>{total}</span>
            <span className="ring__label">pushups</span>
          </Ring>
        </div>
        <p className="today__left">
          {left > 0 ? (
            <><strong>{left}</strong> to go · target {target}</>
          ) : (
            <><strong>Target hit!</strong> {total - target > 0 ? `+${total - target} extra` : ''}</>
          )}
        </p>

        <div className="quick" role="group" aria-label="Quick add">
          {QUICK.map((n) => (
            <button key={n} type="button" className="quick__btn" onClick={() => log(n)}>
              +{n}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn btn--primary btn--block"
          onClick={() => {
            setAddValue(sets[0]?.count ?? 10)
            setAddOpen(true)
          }}
        >
          <span className="btn__plus" aria-hidden="true">+</span> Add pushups
        </button>
      </div>

      {/* Blue challenge card */}
      <div className="card card--blue challenge">
        <div>
          <h2 className="card__title">Daily challenge</h2>
          <ul className="challenge__list">
            <li><span className="dot" />Target <strong>{target}</strong> a day</li>
            <li><span className="dot" />Sets today <strong>{sets.length}</strong></li>
            <li><span className="dot" />Avg set <strong>{avgSet}</strong></li>
          </ul>
        </div>
        <button
          type="button"
          className="btn btn--white btn--sm"
          onClick={() => {
            setTargetValue(target)
            setTargetOpen(true)
          }}
        >
          Edit target
        </button>
      </div>

      {/* Coloured tiles */}
      <div className="tiles">
        <button type="button" className="tile tile--green" onClick={() => onGo('gym')}>
          <span className="tile__label">Gym</span>
          <span className="tile__value">Log workout</span>
          <span className="tile__arrow" aria-hidden="true">→</span>
        </button>
        <button type="button" className="tile tile--yellow" onClick={() => onGo('stats')}>
          <span className="tile__label">Streak</span>
          <span className="tile__value">
            {stats.streak} <small>{stats.streak === 1 ? 'day' : 'days'}</small>
          </span>
          <span className="tile__arrow" aria-hidden="true">→</span>
        </button>
      </div>

      {/* Today's sets */}
      <div className="card">
        <h2 className="card__title">Today's sets</h2>
        {sets.length === 0 ? (
          <p className="empty">No sets yet. Tap +10 or "Add pushups" to log your first set.</p>
        ) : (
          <ul className="sets">
            {sets.map((s, i) => (
              <li key={s.id} className="sets__row">
                <span className="sets__num">#{sets.length - i}</span>
                <span className="sets__count">{s.count} <small>pushups</small></span>
                <span className="sets__time">{timeFmt.format(s.ts)}</span>
                <button
                  type="button"
                  className="icon-btn icon-btn--soft"
                  aria-label={`Delete set of ${s.count}`}
                  onClick={() => deletePushupSet(s.id)}
                >
                  <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Undo toast */}
      {undo && (
        <div className="toast" role="status">
          <span>Added {undo.count} pushups</span>
          <button
            type="button"
            onClick={() => {
              void deletePushupSet(undo.id)
              setUndo(null)
            }}
          >
            Undo
          </button>
        </div>
      )}

      <Sheet open={addOpen} title="Add pushups" onClose={closeAdd}>
        <NumberPicker value={addValue} onChange={setAddValue} />
        <div className="chips">
          {CHIPS.map((n) => (
            <button key={n} type="button" className={`chip ${addValue === n ? 'is-on' : ''}`} onClick={() => setAddValue(n)}>
              {n}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn--primary btn--block"
          disabled={!Number.isFinite(addValue) || addValue <= 0}
          onClick={async () => {
            await log(addValue)
            setAddOpen(false)
          }}
        >
          Save set
        </button>
      </Sheet>

      <Sheet open={targetOpen} title="Daily target" onClose={closeTarget}>
        <NumberPicker value={targetValue} onChange={setTargetValue} step={5} min={5} unit="a day" />
        <div className="chips">
          {[50, 75, 100, 150, 200].map((n) => (
            <button key={n} type="button" className={`chip ${targetValue === n ? 'is-on' : ''}`} onClick={() => setTargetValue(n)}>
              {n}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn--primary btn--block"
          disabled={!Number.isFinite(targetValue) || targetValue < 5}
          onClick={async () => {
            await setDailyTarget(targetValue)
            setTargetOpen(false)
          }}
        >
          Save target
        </button>
      </Sheet>
    </section>
  )
}

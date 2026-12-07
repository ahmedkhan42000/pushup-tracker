import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useMemo, useState } from 'react'
import {
  addCustomExercise,
  addExerciseToSession,
  addGymSet,
  deleteGymSession,
  deleteGymSet,
  deleteTemplate,
  finishGymSession,
  removeExerciseFromSession,
  saveTemplate,
  startGymSession,
} from '../actions'
import { Sheet } from '../components/Sheet'
import { CATEGORIES, db, type Exercise, type GymSession, type GymSet } from '../db'
import { useNow, useSettings, useToday } from '../hooks'
import { fromDayKey } from '../lib/date'
import { weekStart } from '../lib/stats'

/** Stable empty list so memoised values don't recompute while data loads. */
const NONE: never[] = []

function fmtDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

function fmtMinutes(ms: number) {
  const m = Math.round(ms / 60000)
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** Show a validation problem (e.g. a 5000 kg weight) instead of failing silently. */
const showError = (e: unknown) => alert(e instanceof Error ? e.message : 'Something went wrong.')

export function Gym() {
  const settings = useSettings()
  const today = useToday()
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []) ?? NONE
  const exById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises])
  const sessions = useLiveQuery(() => db.gymSessions.orderBy('start').reverse().toArray(), []) ?? NONE
  const templates = useLiveQuery(() => db.templates.orderBy('name').toArray(), []) ?? NONE
  const allSets = useLiveQuery(() => db.gymSets.toArray(), []) ?? NONE

  const active = sessions.find((s) => !s.end)
  const past = sessions.filter((s) => s.end)
  const thisWeek = past.filter((s) => s.day >= weekStart(today)).length + (active ? 1 : 0)

  const setsBySession = useMemo(() => {
    const m = new Map<string, GymSet[]>()
    for (const s of allSets) {
      const list = m.get(s.sessionId) ?? []
      list.push(s)
      m.set(s.sessionId, list)
    }
    for (const list of m.values()) list.sort((a, b) => a.ts - b.ts)
    return m
  }, [allSets])

  const [pickerOpen, setPickerOpen] = useState(false)
  const closePicker = useCallback(() => setPickerOpen(false), [setPickerOpen])

  return (
    <section className="screen">
      <header className="page-head">
        <p className="eyebrow">Workouts</p>
        <h1>Gym</h1>
      </header>

      {active ? (
        <ActiveWorkout
          session={active}
          sets={setsBySession.get(active.id) ?? []}
          exById={exById}
          onAddExercise={() => setPickerOpen(true)}
        />
      ) : (
        <>
          <div className="card card--blue start">
            <h2 className="card__title">Ready to train?</h2>
            <p className="start__sub">Start a workout, then add exercises and log your sets.</p>
            <button type="button" className="btn btn--white btn--block" onClick={() => startGymSession()}>
              <span className="btn__plus" aria-hidden="true">+</span> Start workout
            </button>
          </div>

          <div className="tiles">
            <div className="tile tile--green tile--static">
              <span className="tile__label">This week</span>
              <span className="tile__value">
                {thisWeek}/{settings.gymWeeklyGoal} <small>workouts</small>
              </span>
            </div>
            <div className="tile tile--yellow tile--static">
              <span className="tile__label">Last workout</span>
              <span className="tile__value">
                {past[0] ? fromDayKey(past[0].day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—'}
              </span>
            </div>
          </div>

          {templates.length > 0 && (
            <div className="card">
              <h2 className="card__title">Templates</h2>
              <ul className="list">
                {templates.map((t) => (
                  <li key={t.id} className="list__row">
                    <div className="list__main">
                      <strong>{t.name}</strong>
                      <span>{t.exerciseIds.map((id) => exById.get(id)?.name).filter(Boolean).join(', ')}</span>
                    </div>
                    <button type="button" className="btn btn--dark btn--sm" onClick={() => startGymSession(t.exerciseIds)}>
                      Start
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--soft"
                      aria-label={`Delete template ${t.name}`}
                      onClick={() => confirm(`Delete template "${t.name}"?`) && deleteTemplate(t.id)}
                    >
                      <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <div className="card">
        <h2 className="card__title">History</h2>
        {past.length === 0 ? (
          <p className="empty">Finished workouts show up here.</p>
        ) : (
          <ul className="history">
            {past.map((s) => (
              <HistoryItem key={s.id} session={s} sets={setsBySession.get(s.id) ?? []} exById={exById} />
            ))}
          </ul>
        )}
      </div>

      {active && (
        <ExercisePicker
          open={pickerOpen}
          onClose={closePicker}
          exercises={exercises}
          taken={active.exerciseIds}
          onPick={async (id) => {
            await addExerciseToSession(active.id, id)
            setPickerOpen(false)
          }}
        />
      )}
    </section>
  )
}

/* ---------- Active workout ---------- */

function ActiveWorkout({
  session,
  sets,
  exById,
  onAddExercise,
}: {
  session: GymSession
  sets: GymSet[]
  exById: Map<string, Exercise>
  onAddExercise: () => void
}) {
  const now = useNow()
  const volume = sets.reduce((v, s) => v + s.reps * (s.weight ?? 0), 0)

  return (
    <>
      <div className="hero hero--card">
        <div className="hero__top">
          <span className="hero__date">
            <span className="live-dot" /> Workout in progress
          </span>
        </div>
        <p className="timer">{fmtDuration(now - session.start)}</p>
        <dl className="hero__stats">
          <div>
            <dt>Exercises</dt>
            <dd>{session.exerciseIds.length}</dd>
          </div>
          <div>
            <dt>Sets</dt>
            <dd>{sets.length}</dd>
          </div>
          <div>
            <dt>Volume</dt>
            <dd>{volume}<small>kg</small></dd>
          </div>
        </dl>
        <div className="hero__actions">
          <button
            type="button"
            className="btn btn--white btn--sm"
            onClick={() => {
              if (sets.length === 0 && !confirm('No sets logged. Discard this workout?')) return
              void finishGymSession(session.id)
            }}
          >
            Finish workout
          </button>
          {session.exerciseIds.length > 0 && (
            <button
              type="button"
              className="btn btn--glass btn--sm"
              onClick={() => {
                const name = prompt('Template name (e.g. Push day)')
                if (name?.trim()) saveTemplate(name, session.exerciseIds).catch(showError)
              }}
            >
              Save as template
            </button>
          )}
        </div>
      </div>

      {session.exerciseIds.map((id) => {
        const ex = exById.get(id)
        if (!ex) return null
        return <ExerciseCard key={id} sessionId={session.id} exercise={ex} sets={sets.filter((s) => s.exerciseId === id)} />
      })}

      <button type="button" className="btn btn--primary btn--block" onClick={onAddExercise}>
        <span className="btn__plus" aria-hidden="true">+</span> Add exercise
      </button>
    </>
  )
}

function ExerciseCard({ sessionId, exercise, sets }: { sessionId: string; exercise: Exercise; sets: GymSet[] }) {
  const last = sets[sets.length - 1]
  const [reps, setReps] = useState(String(last?.reps ?? 10))
  const [weight, setWeight] = useState(last?.weight != null ? String(last.weight) : '')

  const add = () => {
    const r = Number(reps)
    const w = weight.trim() === '' ? undefined : Number(weight)
    if (!Number.isFinite(r) || r <= 0 || (w != null && (!Number.isFinite(w) || w < 0))) return
    addGymSet(sessionId, exercise.id, Math.round(r), w).catch(showError)
  }

  return (
    <div className="card exercise">
      <div className="exercise__head">
        <div>
          <h2 className="card__title">{exercise.name}</h2>
          <span className="tag">{cap(exercise.category)}</span>
        </div>
        <button
          type="button"
          className="icon-btn icon-btn--soft"
          aria-label={`Remove ${exercise.name}`}
          onClick={() => (sets.length === 0 || confirm(`Remove ${exercise.name} and its sets?`)) && removeExerciseFromSession(sessionId, exercise.id)}
        >
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>

      {sets.length > 0 && (
        <ol className="gymsets">
          {sets.map((s, i) => (
            <li key={s.id}>
              <span className="gymsets__n">Set {i + 1}</span>
              <span className="gymsets__v">
                {s.reps} reps{s.weight != null ? <> × <strong>{s.weight} kg</strong></> : null}
              </span>
              <button type="button" className="icon-btn icon-btn--soft" aria-label={`Delete set ${i + 1}`} onClick={() => deleteGymSet(s.id)}>
                <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </li>
          ))}
        </ol>
      )}

      <div className="addset">
        <label>
          <span>Reps</span>
          <input type="number" inputMode="numeric" min={1} value={reps} onChange={(e) => setReps(e.target.value)} onFocus={(e) => e.target.select()} />
        </label>
        <label>
          <span>Weight kg</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.5"
            placeholder="Body"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <button type="button" className="btn btn--dark" onClick={add}>
          Add set
        </button>
      </div>
    </div>
  )
}

/* ---------- Exercise picker ---------- */

function ExercisePicker({
  open,
  onClose,
  exercises,
  taken,
  onPick,
}: {
  open: boolean
  onClose: () => void
  exercises: Exercise[]
  taken: string[]
  onPick: (id: string) => void
}) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<Exercise['category'] | 'all'>('all')
  const query = q.trim().toLowerCase()
  const list = exercises.filter(
    (e) => !taken.includes(e.id) && (cat === 'all' || e.category === cat) && (!query || e.name.toLowerCase().includes(query)),
  )
  const exact = exercises.some((e) => e.name.toLowerCase() === query)

  return (
    <Sheet open={open} title="Add exercise" onClose={onClose}>
      <input className="search" type="search" maxLength={60} placeholder="Search or type a new exercise" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips chips--scroll">
        {(['all', ...CATEGORIES] as const).map((c) => (
          <button key={c} type="button" className={`chip ${cat === c ? 'is-on' : ''}`} onClick={() => setCat(c)}>
            {cap(c)}
          </button>
        ))}
      </div>
      <ul className="picklist">
        {query && !exact && (
          <li>
            <button
              type="button"
              className="picklist__new"
              onClick={async () => {
                try {
                  const id = await addCustomExercise(q, cat === 'all' ? 'other' : cat)
                  setQ('')
                  onPick(id)
                } catch (e) {
                  showError(e)
                }
              }}
            >
              + Create “{q.trim()}”
            </button>
          </li>
        )}
        {list.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => onPick(e.id)}>
              <span>{e.name}</span>
              <span className="tag">{cap(e.category)}</span>
            </button>
          </li>
        ))}
        {list.length === 0 && !query && <li className="empty">No exercises in this category.</li>}
      </ul>
    </Sheet>
  )
}

/* ---------- History ---------- */

function HistoryItem({ session, sets, exById }: { session: GymSession; sets: GymSet[]; exById: Map<string, Exercise> }) {
  const [open, setOpen] = useState(false)
  const date = fromDayKey(session.day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  const names = session.exerciseIds.map((id) => exById.get(id)?.name).filter(Boolean)

  return (
    <li className="history__item">
      <button type="button" className="history__head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <div className="list__main">
          <strong>{date}</strong>
          <span>{names.join(', ') || 'No exercises'}</span>
        </div>
        <span className="history__meta">
          {fmtMinutes((session.end ?? session.start) - session.start)}
          <small>{sets.length} sets</small>
        </span>
      </button>
      {open && (
        <div className="history__body">
          {session.exerciseIds.map((id) => {
            const exSets = sets.filter((s) => s.exerciseId === id)
            if (!exSets.length) return null
            return (
              <p key={id}>
                <strong>{exById.get(id)?.name}</strong>{' '}
                {exSets.map((s) => (s.weight != null ? `${s.reps}×${s.weight}kg` : `${s.reps}`)).join(' · ')}
              </p>
            )
          })}
          <button
            type="button"
            className="link-danger"
            onClick={() => confirm('Delete this workout? This cannot be undone.') && deleteGymSession(session.id)}
          >
            Delete workout
          </button>
        </div>
      )}
    </li>
  )
}

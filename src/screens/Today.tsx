import { Ring } from '../components/Ring'
import { usePushupTotal, useSettings, useToday } from '../hooks'
import { fromDayKey } from '../lib/date'

export function Today() {
  const settings = useSettings()
  const today = useToday()
  const total = usePushupTotal(today)
  const left = Math.max(settings.dailyTarget - total, 0)
  const dateLabel = fromDayKey(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <section className="screen">
      <header className="screen__head">
        <p className="eyebrow">{dateLabel}</p>
        <h1>Today</h1>
      </header>

      <div className="today__ring">
        <Ring value={total} target={settings.dailyTarget}>
          <span className="ring__value">{total}</span>
          <span className="ring__label">of {settings.dailyTarget}</span>
        </Ring>
        <p className="today__left">{left > 0 ? `${left} to go` : 'Target hit 🎉'}</p>
      </div>

      <div className="card card--muted">
        <p>Logging sets, quick-add buttons and streaks arrive in the next step.</p>
      </div>
    </section>
  )
}

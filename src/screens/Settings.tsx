import { useRef, useState } from 'react'
import { clearHistory, exportData, importData, setDailyTarget, updateSettings } from '../actions'
import { useSettings } from '../hooks'
import { dayKey } from '../lib/date'
import { CloudCard } from './CloudCard'

function Stepper({ value, onChange, step, min, max }: { value: number; onChange: (n: number) => void; step: number; min: number; max: number }) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`Minus ${step}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
        −
      </button>
      <strong>{value}</strong>
      <button type="button" aria-label={`Plus ${step}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </div>
  )
}

export function Settings() {
  const settings = useSettings()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const flash = (text: string) => {
    setMsg(text)
    window.setTimeout(() => setMsg(null), 3000)
  }

  const doExport = async () => {
    const json = await exportData()
    const name = `pushup-tracker-backup-${dayKey()}.json`
    const file = new File([json], name, { type: 'application/json' })
    // On iPhone the share sheet lets you save to Files or iCloud Drive.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Pushup Tracker backup' })
        return
      } catch {
        // cancelled — fall through to a plain download
      }
    }
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
    flash('Backup downloaded')
  }

  const doImport = async (f: File | undefined) => {
    if (!f) return
    if (!confirm('Restoring replaces ALL current data with the backup. Continue?')) return
    try {
      await importData(await f.text())
      flash('Backup restored')
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Could not read that file.')
    }
  }

  return (
    <section className="screen">
      <header className="page-head">
        <p className="eyebrow">Preferences</p>
        <h1>Settings</h1>
      </header>

      <div className="card">
        <h2 className="card__title">Goals</h2>
        <div className="setting">
          <div>
            <strong>Daily pushup target</strong>
            <small>Past days keep the target they had</small>
          </div>
          <Stepper value={settings.dailyTarget} step={5} min={5} max={2000} onChange={(n) => setDailyTarget(n)} />
        </div>
        <div className="setting">
          <div>
            <strong>Gym workouts per week</strong>
            <small>Shown on the Gym and Stats pages</small>
          </div>
          <Stepper value={settings.gymWeeklyGoal} step={1} min={1} max={7} onChange={(n) => updateSettings({ gymWeeklyGoal: n })} />
        </div>
      </div>

      <CloudCard />

      <div className="card">
        <h2 className="card__title">Backup</h2>
        <p className="empty">Your data lives on this phone. Save a backup now and then (e.g. to iCloud Drive).</p>
        <div className="btn-row">
          <button type="button" className="btn btn--dark btn--sm" onClick={doExport}>
            Save backup
          </button>
          <button type="button" className="btn btn--soft btn--sm" onClick={() => fileRef.current?.click()}>
            Restore backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              void doImport(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
        {msg && <p className="ok-msg" role="status">{msg}</p>}
      </div>

      <div className="card">
        <h2 className="card__title">Danger zone</h2>
        <button
          type="button"
          className="link-danger"
          onClick={async () => {
            if (!confirm('Delete ALL pushups and workouts? Your exercises and settings stay. This cannot be undone.')) return
            await clearHistory()
            flash('History cleared')
          }}
        >
          Delete all pushups and workouts
        </button>
      </div>
    </section>
  )
}

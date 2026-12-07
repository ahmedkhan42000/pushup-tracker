import { useState } from 'react'
import { useSettings } from '../hooks'
import { cloudEnabled } from '../lib/cloud'
import { reminderScript, widgetScript } from '../lib/scripts'
import { ensureSyncKey, restoreFromCloud, syncNow, useSyncState, type SyncState } from '../sync'

function ago(ts?: number) {
  if (!ts) return 'never'
  const s = Math.round((Date.now() - ts) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function statusText(s: SyncState) {
  switch (s.phase) {
    case 'syncing':
      return 'Syncing…'
    case 'ok':
      return `Synced ${ago(s.lastSync)}`
    case 'offline':
      return 'Offline — will sync when you are back online'
    case 'error':
      return `Sync problem: ${s.error ?? 'unknown error'}`
    default:
      return 'Waiting to sync'
  }
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Settings card: cloud sync status, widget/reminder scripts, and moving to a new phone. */
export function CloudCard() {
  const settings = useSettings()
  const sync = useSyncState()
  const [note, setNote] = useState<string | null>(null)
  const [showKey, setShowKey] = useState(false)
  const [restoreKey, setRestoreKey] = useState('')
  const [busy, setBusy] = useState(false)

  const say = (t: string) => {
    setNote(t)
    window.setTimeout(() => setNote(null), 4000)
  }

  if (!cloudEnabled) {
    return (
      <div className="card">
        <h2 className="card__title">Widget & reminders</h2>
        <p className="empty">
          Cloud sync isn't connected yet, so the home-screen widget and reminders can't see your pushups. Follow
          “Step 2: free cloud database” in SETUP.md, then rebuild the app.
        </p>
      </div>
    )
  }

  const copyScript = async (kind: 'widget' | 'reminder') => {
    const key = await ensureSyncKey()
    await syncNow()
    const ok = await copy(kind === 'widget' ? widgetScript(key) : reminderScript(key))
    say(ok ? `${kind === 'widget' ? 'Widget' : 'Reminder'} script copied. Now paste it into a new Scriptable script.` : 'Could not copy. Try again.')
  }

  return (
    <div className="card">
      <h2 className="card__title">Widget & reminders</h2>
      <p className={`sync-line sync-line--${sync.phase}`} role="status">
        <span className="sync-dot" />
        {statusText(sync)}
      </p>
      <p className="empty">
        Your totals sync to your private cloud database so the Scriptable widget and reminders can read them. A full
        backup is saved there too.
      </p>

      <div className="btn-row">
        <button type="button" className="btn btn--dark btn--sm" onClick={() => copyScript('widget')}>
          Copy widget script
        </button>
        <button type="button" className="btn btn--dark btn--sm" onClick={() => copyScript('reminder')}>
          Copy reminder script
        </button>
        <button type="button" className="btn btn--soft btn--sm" onClick={() => syncNow({ withBackup: true })}>
          Sync now
        </button>
      </div>
      {note && <p className="ok-msg" role="status">{note}</p>}

      <h3 className="subhead">Your sync key</h3>
      <p className="empty">Keep it private. Use it to move your data to a new phone.</p>
      <div className="keyrow">
        <code>{settings.syncKey ? (showKey ? settings.syncKey : '••••••••-••••-••••-••••-••••' + settings.syncKey.slice(-4)) : 'Created on first sync'}</code>
        {settings.syncKey && (
          <>
            <button type="button" className="btn btn--soft btn--sm" onClick={() => setShowKey((v) => !v)}>
              {showKey ? 'Hide' : 'Show'}
            </button>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={async () => say((await copy(settings.syncKey!)) ? 'Sync key copied' : 'Could not copy')}
            >
              Copy
            </button>
          </>
        )}
      </div>

      <h3 className="subhead">New phone?</h3>
      <p className="empty">Paste the sync key from your old phone to bring back all your data. This replaces what's on this phone.</p>
      <div className="keyrow">
        <input
          className="search"
          placeholder="Paste sync key"
          value={restoreKey}
          onChange={(e) => setRestoreKey(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
        />
        <button
          type="button"
          className="btn btn--dark btn--sm"
          disabled={busy || restoreKey.trim().length < 36}
          onClick={async () => {
            if (!confirm('Replace all data on this phone with the cloud backup?')) return
            setBusy(true)
            try {
              await restoreFromCloud(restoreKey)
              setRestoreKey('')
              say('Restored from cloud')
            } catch (e) {
              alert(e instanceof Error ? e.message : 'Restore failed.')
            } finally {
              setBusy(false)
            }
          }}
        >
          Restore
        </button>
      </div>
    </div>
  )
}

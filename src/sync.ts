import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useSyncExternalStore } from 'react'
import { exportData, importData } from './actions'
import { db } from './db'
import { useToday } from './hooks'
import { cloudEnabled, getBackup, putStatus, UUID_RE } from './lib/cloud'
import { dayKey } from './lib/date'
import { newId } from './lib/id'
import { buildStatus } from './lib/summary'

/* ---------- Tiny observable store for the sync status shown in Settings ---------- */

export interface SyncState {
  phase: 'off' | 'idle' | 'syncing' | 'ok' | 'offline' | 'error'
  lastSync?: number
  lastBackup?: number
  error?: string
}

let state: SyncState = { phase: cloudEnabled ? 'idle' : 'off' }
const listeners = new Set<() => void>()
const setState = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/* ---------- Sync key ---------- */

/** The secret that links this phone's data to its cloud copy. Created on first use. */
export async function ensureSyncKey(): Promise<string> {
  const s = await db.settings.get('main')
  if (s?.syncKey) return s.syncKey
  const key = newId()
  await db.settings.update('main', { syncKey: key })
  return key
}

/* ---------- Upload ---------- */

const BACKUP_EVERY_MS = 5 * 60 * 1000
let running: Promise<void> | null = null
let again = false
let againWithBackup = false

/**
 * Upload the widget summary (always) and a full backup (every few minutes, or
 * when forced). Calls made while one is running are merged into one more run.
 */
export function syncNow(opts: { withBackup?: boolean } = {}): Promise<void> {
  if (!cloudEnabled) return Promise.resolve()
  if (running) {
    again = true
    againWithBackup ||= Boolean(opts.withBackup)
    return running
  }
  running = (async () => {
    setState({ phase: 'syncing', error: undefined })
    try {
      const key = await ensureSyncKey()
      const [sets, sessions, settings] = await Promise.all([
        db.pushupSets.toArray(),
        db.gymSessions.toArray(),
        db.settings.get('main'),
      ])
      if (!settings) return
      const status = buildStatus(sets, sessions, settings, dayKey())
      const dueBackup = opts.withBackup || !state.lastBackup || Date.now() - state.lastBackup > BACKUP_EVERY_MS
      const backup = dueBackup ? JSON.parse(await exportData()) : undefined
      await putStatus(key, status, backup)
      const now = Date.now()
      setState({ phase: 'ok', lastSync: now, ...(dueBackup ? { lastBackup: now } : {}) })
    } catch (e) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false
      setState({ phase: offline ? 'offline' : 'error', error: e instanceof Error ? e.message : String(e) })
    }
  })().finally(() => {
    running = null
    if (again) {
      const withBackup = againWithBackup
      again = againWithBackup = false
      void syncNow({ withBackup })
    }
  })
  return running
}

/** New phone: pull the backup for a key from the cloud and load it. */
export async function restoreFromCloud(key: string): Promise<void> {
  const k = key.trim().toLowerCase()
  if (!UUID_RE.test(k)) throw new Error('That does not look like a sync key.')
  const backup = await getBackup(k)
  if (!backup) throw new Error('No cloud backup found for that key.')
  await importData(JSON.stringify(backup))
  await db.settings.update('main', { syncKey: k })
  await syncNow({ withBackup: true })
}

/* ---------- Automatic syncing ---------- */

/** Cheap fingerprint that changes whenever anything worth syncing changes. */
async function fingerprint(): Promise<string> {
  const [sets, sessions, gymSets, settings] = await Promise.all([
    db.pushupSets.toArray(),
    db.gymSessions.toArray(),
    db.gymSets.toArray(),
    db.settings.get('main'),
  ])
  let sum = 0
  let maxTs = 0
  for (const s of sets) {
    sum += s.count
    maxTs = Math.max(maxTs, s.ts)
  }
  let reps = 0
  for (const g of gymSets) reps += g.reps + (g.weight ?? 0)
  return JSON.stringify([
    sets.length,
    sum,
    maxTs,
    sessions.map((s) => [s.id, s.end ?? 0, s.exerciseIds.length]),
    gymSets.length,
    reps,
    await db.templates.count(),
    await db.exercises.count(),
    settings,
  ])
}

/** Mounted once in App: syncs shortly after any change, on reopen, and when back online. */
export function CloudSync() {
  const today = useToday()
  const fp = useLiveQuery(fingerprint, [])

  useEffect(() => {
    if (!cloudEnabled || fp === undefined) return
    const t = window.setTimeout(() => void syncNow(), 1500)
    return () => window.clearTimeout(t)
  }, [fp, today])

  useEffect(() => {
    if (!cloudEnabled) return
    const onVis = () => void syncNow({ withBackup: document.visibilityState === 'hidden' })
    const onOnline = () => void syncNow()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  return null
}

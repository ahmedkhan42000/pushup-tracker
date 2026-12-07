import { db, DEFAULT_SETTINGS, type Exercise, type GymSet, type PushupSet, type Settings } from './db'
import { dayKey } from './lib/date'
import { newId } from './lib/id'

/* ---------- Pushups ---------- */

/** Log a set of pushups now. Returns the saved set (used for Undo). */
export async function addPushups(count: number, when: Date = new Date()): Promise<PushupSet> {
  const set: PushupSet = { id: newId(), day: dayKey(when), ts: when.getTime(), count }
  await db.pushupSets.add(set)
  return set
}

export async function deletePushupSet(id: string): Promise<void> {
  await db.pushupSets.delete(id)
}

/** Change the daily target from today on; past days keep the target they had. */
export async function setDailyTarget(target: number): Promise<void> {
  const s = (await db.settings.get('main')) ?? DEFAULT_SETTINGS
  const today = dayKey()
  const history = (s.targetHistory ?? [{ from: '0000-00-00', target: s.dailyTarget }]).filter((h) => h.from < today)
  history.push({ from: today, target })
  await db.settings.put({ ...s, dailyTarget: target, targetHistory: history })
}

export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  await db.settings.update('main', patch)
}

/* ---------- Gym ---------- */

export async function startGymSession(exerciseIds: string[] = []): Promise<string> {
  const now = new Date()
  const id = newId()
  await db.gymSessions.add({ id, day: dayKey(now), start: now.getTime(), exerciseIds })
  return id
}

export async function finishGymSession(id: string): Promise<void> {
  const sets = await db.gymSets.where('sessionId').equals(id).count()
  // An empty workout isn't worth keeping.
  if (sets === 0) {
    await db.gymSessions.delete(id)
    return
  }
  await db.gymSessions.update(id, { end: Date.now() })
}

export async function deleteGymSession(id: string): Promise<void> {
  await db.transaction('rw', db.gymSessions, db.gymSets, async () => {
    await db.gymSets.where('sessionId').equals(id).delete()
    await db.gymSessions.delete(id)
  })
}

export async function addExerciseToSession(sessionId: string, exerciseId: string): Promise<void> {
  const s = await db.gymSessions.get(sessionId)
  if (!s || s.exerciseIds.includes(exerciseId)) return
  await db.gymSessions.update(sessionId, { exerciseIds: [...s.exerciseIds, exerciseId] })
}

export async function removeExerciseFromSession(sessionId: string, exerciseId: string): Promise<void> {
  await db.transaction('rw', db.gymSessions, db.gymSets, async () => {
    const s = await db.gymSessions.get(sessionId)
    if (!s) return
    await db.gymSessions.update(sessionId, { exerciseIds: s.exerciseIds.filter((x) => x !== exerciseId) })
    await db.gymSets.where('sessionId').equals(sessionId).filter((x) => x.exerciseId === exerciseId).delete()
  })
}

export async function addGymSet(sessionId: string, exerciseId: string, reps: number, weight?: number): Promise<void> {
  const set: GymSet = { id: newId(), sessionId, exerciseId, ts: Date.now(), reps, weight }
  await db.gymSets.add(set)
}

export async function deleteGymSet(id: string): Promise<void> {
  await db.gymSets.delete(id)
}

export async function addCustomExercise(name: string, category: Exercise['category']): Promise<string> {
  const id = newId()
  await db.exercises.add({ id, name: name.trim(), category, custom: true })
  return id
}

export async function saveTemplate(name: string, exerciseIds: string[]): Promise<void> {
  await db.templates.add({ id: newId(), name: name.trim(), exerciseIds })
}

export async function deleteTemplate(id: string): Promise<void> {
  await db.templates.delete(id)
}

/* ---------- Backup ---------- */

const TABLES = ['pushupSets', 'gymSessions', 'gymSets', 'exercises', 'templates', 'settings'] as const

export async function exportData(): Promise<string> {
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  return JSON.stringify({ app: 'pushup-tracker', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)
}

/** Replace everything with a backup made by exportData. */
export async function importData(json: string): Promise<void> {
  const parsed = JSON.parse(json) as { app?: string; data?: Record<string, unknown[]> }
  if (parsed.app !== 'pushup-tracker' || !parsed.data) throw new Error('This is not a Pushup Tracker backup file.')
  const data = parsed.data
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      if (Array.isArray(data[t])) await db.table(t).bulkAdd(data[t])
    }
  })
}

/** Delete all workouts and pushups; keeps the exercise list and settings. */
export async function clearHistory(): Promise<void> {
  await db.transaction('rw', db.pushupSets, db.gymSessions, db.gymSets, async () => {
    await db.pushupSets.clear()
    await db.gymSessions.clear()
    await db.gymSets.clear()
  })
}

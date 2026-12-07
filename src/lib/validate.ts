import { CATEGORIES, type Exercise, type GymSession, type GymSet, type PushupSet, type Settings, type WorkoutTemplate } from '../db'

/** Hard limits for anything the user types or a backup file contains. */
export const LIMITS = {
  pushupsPerSet: 10_000,
  target: { min: 5, max: 10_000 },
  reps: 1_000,
  weightKg: 1_000,
  nameLength: 60,
  gymGoal: { min: 1, max: 7 },
  reminders: 12,
  backupBytes: 20 * 1024 * 1024,
  recordsPerTable: 500_000,
}

export class ValidationError extends Error {}

const isInt = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
const isNum = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max
const isStr = (s: unknown, max = 200): s is string => typeof s === 'string' && s.length > 0 && s.length <= max
const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
const isTs = (n: unknown): n is number => isNum(n, 0, 8.64e15)
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function assert(ok: boolean, message: string): asserts ok {
  if (!ok) throw new ValidationError(message)
}

export const validPushupCount = (n: number) => isInt(n, 1, LIMITS.pushupsPerSet)
export const validTarget = (n: number) => isInt(n, LIMITS.target.min, LIMITS.target.max)
export const validReps = (n: number) => isInt(n, 1, LIMITS.reps)
export const validWeight = (n: number | undefined) => n === undefined || isNum(n, 0, LIMITS.weightKg)

/** Trim a user-typed name and check its length. */
export function cleanName(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ')
  assert(n.length > 0 && n.length <= LIMITS.nameLength, `Name must be 1–${LIMITS.nameLength} characters.`)
  return n
}

/* ---------- Backup records ---------- */

const checks: Record<string, (r: Record<string, unknown>) => boolean> = {
  pushupSets: (r) => isStr(r.id) && isDay(r.day) && isTs(r.ts) && isInt(r.count, 1, LIMITS.pushupsPerSet),
  gymSessions: (r) =>
    isStr(r.id) &&
    isDay(r.day) &&
    isTs(r.start) &&
    (r.end === undefined || isTs(r.end)) &&
    Array.isArray(r.exerciseIds) &&
    r.exerciseIds.every((x) => isStr(x)) &&
    (r.notes === undefined || typeof r.notes === 'string'),
  gymSets: (r) =>
    isStr(r.id) &&
    isStr(r.sessionId) &&
    isStr(r.exerciseId) &&
    isTs(r.ts) &&
    isInt(r.reps, 1, LIMITS.reps) &&
    (r.weight === undefined || isNum(r.weight, 0, LIMITS.weightKg)),
  exercises: (r) =>
    isStr(r.id) &&
    isStr(r.name, LIMITS.nameLength) &&
    CATEGORIES.includes(r.category as Exercise['category']) &&
    (r.custom === undefined || typeof r.custom === 'boolean'),
  templates: (r) =>
    isStr(r.id) && isStr(r.name, LIMITS.nameLength) && Array.isArray(r.exerciseIds) && r.exerciseIds.every((x) => isStr(x)),
  settings: (r) =>
    r.id === 'main' &&
    isInt(r.dailyTarget, LIMITS.target.min, LIMITS.target.max) &&
    Array.isArray(r.reminderTimes) &&
    r.reminderTimes.length <= LIMITS.reminders &&
    r.reminderTimes.every(isTime) &&
    isInt(r.gymWeeklyGoal, LIMITS.gymGoal.min, LIMITS.gymGoal.max) &&
    isInt(r.freezesPerMonth, 0, 31) &&
    (r.targetHistory === undefined ||
      (Array.isArray(r.targetHistory) &&
        r.targetHistory.every(
          (h) => isObj(h) && (h.from === '0000-00-00' || isDay(h.from)) && isInt(h.target, LIMITS.target.min, LIMITS.target.max),
        ))) &&
    (r.syncKey === undefined || (typeof r.syncKey === 'string' && /^[0-9a-f-]{36}$/i.test(r.syncKey))),
}

/** Only copy known fields, so a tampered file can't smuggle extra data in. */
const pick: Record<string, string[]> = {
  pushupSets: ['id', 'day', 'ts', 'count'],
  gymSessions: ['id', 'day', 'start', 'end', 'exerciseIds', 'notes'],
  gymSets: ['id', 'sessionId', 'exerciseId', 'ts', 'reps', 'weight'],
  exercises: ['id', 'name', 'category', 'custom'],
  templates: ['id', 'name', 'exerciseIds'],
  settings: ['id', 'dailyTarget', 'reminderTimes', 'gymWeeklyGoal', 'freezesPerMonth', 'targetHistory', 'syncKey'],
}

export interface BackupData {
  pushupSets: PushupSet[]
  gymSessions: GymSession[]
  gymSets: GymSet[]
  exercises: Exercise[]
  templates: WorkoutTemplate[]
  settings: Settings[]
}

/** Parse and fully validate a backup file. Throws before anything is written. */
export function parseBackup(json: string): BackupData {
  assert(json.length <= LIMITS.backupBytes, 'Backup file is too large.')
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new ValidationError('This is not a Pushup Tracker backup file.')
  }
  assert(isObj(parsed) && parsed.app === 'pushup-tracker' && isObj(parsed.data), 'This is not a Pushup Tracker backup file.')
  const data = parsed.data as Record<string, unknown>

  const out: Record<string, unknown[]> = {}
  for (const table of Object.keys(checks)) {
    const rows = data[table] ?? []
    assert(Array.isArray(rows) && rows.length <= LIMITS.recordsPerTable, `Backup is invalid: "${table}" is not a list.`)
    out[table] = rows.map((row, i) => {
      assert(isObj(row) && checks[table](row), `Backup is invalid: bad record #${i + 1} in "${table}".`)
      const clean: Record<string, unknown> = {}
      for (const k of pick[table]) if (row[k] !== undefined) clean[k] = row[k]
      return clean
    })
  }
  assert(out.settings.length === 1, 'Backup is invalid: settings missing.')
  return out as unknown as BackupData
}

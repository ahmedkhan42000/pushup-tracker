import Dexie, { type EntityTable } from 'dexie'
import { newId } from './lib/id'

/** One logged set of pushups. */
export interface PushupSet {
  id: string
  day: string // local "YYYY-MM-DD"
  ts: number // epoch ms when logged
  count: number
}

/** One visit to the gym. */
export interface GymSession {
  id: string
  day: string
  start: number
  end?: number // undefined while the session is in progress
  exerciseIds: string[] // exercises in this workout, in display order
  notes?: string
}

/** One set of an exercise inside a gym session. */
export interface GymSet {
  id: string
  sessionId: string
  exerciseId: string
  ts: number
  reps: number
  weight?: number // kg; undefined for bodyweight moves
}

export interface Exercise {
  id: string
  name: string
  category: 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'cardio' | 'other'
  custom?: boolean
}

export const CATEGORIES: Exercise['category'][] = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'cardio', 'other']

/** A reusable list of exercises, e.g. "Push day". */
export interface WorkoutTemplate {
  id: string
  name: string
  exerciseIds: string[]
}

export interface Settings {
  id: 'main'
  dailyTarget: number
  reminderTimes: string[] // "HH:MM"
  gymWeeklyGoal: number
  freezesPerMonth: number
  /** Target changes over time, so old days are judged by the target they had. */
  targetHistory?: Array<{ from: string; target: number }>
  /** Secret key that links this phone to its cloud copy (widget, reminders, backup). */
  syncKey?: string
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  dailyTarget: 100,
  reminderTimes: ['12:00', '17:00', '20:00'],
  gymWeeklyGoal: 3,
  freezesPerMonth: 1,
}

/**
 * Data lives on the phone in IndexedDB. String ids (UUIDs) are used so the
 * same records can later sync to the cloud without id clashes.
 */
export const db = new Dexie('pushup-tracker') as Dexie & {
  pushupSets: EntityTable<PushupSet, 'id'>
  gymSessions: EntityTable<GymSession, 'id'>
  gymSets: EntityTable<GymSet, 'id'>
  exercises: EntityTable<Exercise, 'id'>
  templates: EntityTable<WorkoutTemplate, 'id'>
  settings: EntityTable<Settings, 'id'>
}

db.version(1).stores({
  pushupSets: 'id, day, ts',
  gymSessions: 'id, day, start',
  gymSets: 'id, sessionId, exerciseId, ts',
  exercises: 'id, name, category',
  templates: 'id, name',
  settings: 'id',
})

const STARTER_EXERCISES: Array<[string, Exercise['category']]> = [
  ['Bench Press', 'chest'],
  ['Incline Dumbbell Press', 'chest'],
  ['Chest Fly', 'chest'],
  ['Pull-up', 'back'],
  ['Lat Pulldown', 'back'],
  ['Barbell Row', 'back'],
  ['Deadlift', 'back'],
  ['Squat', 'legs'],
  ['Leg Press', 'legs'],
  ['Lunges', 'legs'],
  ['Leg Curl', 'legs'],
  ['Calf Raise', 'legs'],
  ['Overhead Press', 'shoulders'],
  ['Lateral Raise', 'shoulders'],
  ['Bicep Curl', 'arms'],
  ['Tricep Pushdown', 'arms'],
  ['Dips', 'arms'],
  ['Plank', 'core'],
  ['Crunches', 'core'],
  ['Treadmill', 'cardio'],
]

db.on('populate', async (tx) => {
  await tx.table('settings').add(DEFAULT_SETTINGS)
  await tx.table('exercises').bulkAdd(
    STARTER_EXERCISES.map(([name, category]) => ({ id: newId(), name, category })),
  )
})

/** Ask the browser not to evict our data when storage is low. */
export async function requestPersistentStorage(): Promise<void> {
  if (navigator.storage?.persist) {
    try {
      await navigator.storage.persist()
    } catch {
      // Not supported everywhere; data is still saved, just not pinned.
    }
  }
}

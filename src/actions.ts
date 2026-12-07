import { db, type PushupSet } from './db'
import { dayKey } from './lib/date'
import { newId } from './lib/id'

/** Log a set of pushups now. Returns the saved set (used for Undo). */
export async function addPushups(count: number, when: Date = new Date()): Promise<PushupSet> {
  const set: PushupSet = { id: newId(), day: dayKey(when), ts: when.getTime(), count }
  await db.pushupSets.add(set)
  return set
}

export async function deletePushupSet(id: string): Promise<void> {
  await db.pushupSets.delete(id)
}

export async function setDailyTarget(target: number): Promise<void> {
  await db.settings.update('main', { dailyTarget: target })
}

import { describe, expect, it } from 'vitest'
import {
  addCustomExercise,
  addExerciseToSession,
  addGymSet,
  addPushups,
  clearHistory,
  deleteGymSession,
  deletePushupSet,
  exportData,
  finishGymSession,
  importData,
  removeExerciseFromSession,
  saveTemplate,
  setDailyTarget,
  startGymSession,
} from './actions'
import { db } from './db'
import { dayKey } from './lib/date'

describe('first launch', () => {
  it('seeds default settings and a starter exercise list', async () => {
    const s = await db.settings.get('main')
    expect(s?.dailyTarget).toBe(100)
    expect(await db.exercises.count()).toBe(20)
  })
})

describe('pushups', () => {
  it('logs a set on the right local day', async () => {
    const when = new Date(2026, 11, 7, 23, 30) // late evening must not slip into the next day
    const set = await addPushups(25, when)
    expect(set.day).toBe('2026-12-07')
    expect(await db.pushupSets.get(set.id)).toMatchObject({ count: 25, day: '2026-12-07' })
  })

  it('undo removes exactly that set', async () => {
    const a = await addPushups(10)
    const b = await addPushups(20)
    await deletePushupSet(b.id)
    const left = await db.pushupSets.toArray()
    expect(left.map((s) => s.id)).toEqual([a.id])
  })

  it.each([0, -5, 1.5, NaN, Infinity, 100001])('rejects an invalid count: %s', async (n) => {
    await expect(addPushups(n)).rejects.toThrow()
    expect(await db.pushupSets.count()).toBe(0)
  })
})

describe('daily target', () => {
  it('keeps the old target for past days', async () => {
    await setDailyTarget(150)
    const s = await db.settings.get('main')
    expect(s?.dailyTarget).toBe(150)
    expect(s?.targetHistory).toEqual([
      { from: '0000-00-00', target: 100 },
      { from: dayKey(), target: 150 },
    ])
  })

  it('changing it twice on the same day keeps one entry for today', async () => {
    await setDailyTarget(150)
    await setDailyTarget(120)
    const s = await db.settings.get('main')
    expect(s?.targetHistory?.filter((h) => h.from === dayKey())).toEqual([{ from: dayKey(), target: 120 }])
  })

  it.each([0, 3, -10, 2.5, NaN])('rejects an invalid target: %s', async (n) => {
    await expect(setDailyTarget(n)).rejects.toThrow()
  })
})

describe('gym workouts', () => {
  it('runs a full workout: start, add exercise, sets, finish', async () => {
    const bench = (await db.exercises.where('name').equals('Bench Press').first())!
    const id = await startGymSession()
    await addExerciseToSession(id, bench.id)
    await addExerciseToSession(id, bench.id) // adding twice is ignored
    await addGymSet(id, bench.id, 10, 60)
    await addGymSet(id, bench.id, 8, 65)
    await finishGymSession(id)

    const session = await db.gymSessions.get(id)
    expect(session?.exerciseIds).toEqual([bench.id])
    expect(session?.end).toBeTypeOf('number')
    expect(await db.gymSets.where('sessionId').equals(id).count()).toBe(2)
  })

  it('discards a workout finished with no sets', async () => {
    const id = await startGymSession()
    await finishGymSession(id)
    expect(await db.gymSessions.get(id)).toBeUndefined()
  })

  it('removing an exercise also removes its sets, but not other exercises', async () => {
    const [a, b] = await db.exercises.limit(2).toArray()
    const id = await startGymSession([a.id, b.id])
    await addGymSet(id, a.id, 10)
    await addGymSet(id, b.id, 12)
    await removeExerciseFromSession(id, a.id)
    expect((await db.gymSessions.get(id))?.exerciseIds).toEqual([b.id])
    expect((await db.gymSets.toArray()).map((s) => s.exerciseId)).toEqual([b.id])
  })

  it('deleting a workout deletes its sets', async () => {
    const [a] = await db.exercises.limit(1).toArray()
    const id = await startGymSession([a.id])
    await addGymSet(id, a.id, 5, 100)
    await deleteGymSession(id)
    expect(await db.gymSessions.count()).toBe(0)
    expect(await db.gymSets.count()).toBe(0)
  })

  it('bodyweight sets have no weight', async () => {
    const [a] = await db.exercises.limit(1).toArray()
    const id = await startGymSession([a.id])
    await addGymSet(id, a.id, 15)
    expect((await db.gymSets.toArray())[0].weight).toBeUndefined()
  })

  it.each([
    [0, 10],
    [10, -1],
    [2.5, 10],
    [10, 5000],
  ])('rejects invalid set reps=%s weight=%s', async (reps, weight) => {
    const [a] = await db.exercises.limit(1).toArray()
    const id = await startGymSession([a.id])
    await expect(addGymSet(id, a.id, reps, weight)).rejects.toThrow()
  })

  it('custom exercises and templates are trimmed and length-limited', async () => {
    const id = await addCustomExercise('  Cable Crossover  ', 'chest')
    expect((await db.exercises.get(id))?.name).toBe('Cable Crossover')
    await expect(addCustomExercise('   ', 'chest')).rejects.toThrow()
    await expect(addCustomExercise('x'.repeat(200), 'chest')).rejects.toThrow()

    await saveTemplate('  Push day ', [id])
    expect((await db.templates.toArray())[0].name).toBe('Push day')
    await expect(saveTemplate('', [id])).rejects.toThrow()
  })
})

describe('backup', () => {
  it('export → wipe → import restores everything', async () => {
    await addPushups(30)
    const [a] = await db.exercises.limit(1).toArray()
    const sid = await startGymSession([a.id])
    await addGymSet(sid, a.id, 10, 50)
    await finishGymSession(sid)
    await setDailyTarget(120)

    const json = await exportData()
    await clearHistory()
    expect(await db.pushupSets.count()).toBe(0)

    await importData(json)
    expect(await db.pushupSets.count()).toBe(1)
    expect(await db.gymSets.count()).toBe(1)
    expect((await db.settings.get('main'))?.dailyTarget).toBe(120)
  })

  it('rejects files that are not a backup, without touching data', async () => {
    await addPushups(10)
    await expect(importData('not json')).rejects.toThrow()
    await expect(importData('{"hello":"world"}')).rejects.toThrow(/not a Pushup Tracker backup/)
    await expect(importData(JSON.stringify({ app: 'pushup-tracker', version: 1, data: { pushupSets: 'x' } }))).rejects.toThrow()
    expect(await db.pushupSets.count()).toBe(1)
  })

  it('rejects a tampered backup with bad records, without touching data', async () => {
    await addPushups(10)
    const good = JSON.parse(await exportData())
    const bad = structuredClone(good)
    bad.data.pushupSets = [{ id: 'x', day: '<img src=x onerror=alert(1)>', ts: 1, count: 'lots' }]
    await expect(importData(JSON.stringify(bad))).rejects.toThrow(/invalid/i)

    const bad2 = structuredClone(good)
    bad2.data.settings = [{ id: 'main', dailyTarget: -1, reminderTimes: [], gymWeeklyGoal: 3, freezesPerMonth: 1 }]
    await expect(importData(JSON.stringify(bad2))).rejects.toThrow(/invalid/i)

    expect(await db.pushupSets.count()).toBe(1)
  })

  it('rejects huge files', async () => {
    await expect(importData('x'.repeat(21 * 1024 * 1024))).rejects.toThrow(/too large/i)
  })
})

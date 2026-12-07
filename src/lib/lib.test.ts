import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, type PushupSet, type Settings } from '../db'
import { addDays, dayKey, fromDayKey } from './date'
import { newId } from './id'
import { currentStreak, dailyTotals, longestStreak, targetFor, weekStart } from './stats'

const settings = (over: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...over })
const totals = (entries: Record<string, number>) => new Map(Object.entries(entries))

describe('date helpers', () => {
  it('formats local days with zero padding', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('round-trips day keys', () => {
    expect(dayKey(fromDayKey('2026-03-09'))).toBe('2026-03-09')
  })

  it('adds days across month, year and leap-day boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('is not thrown off by daylight-saving changes', () => {
    // Walk a full year one day at a time; every step must land on the next calendar day.
    let d = '2026-01-01'
    for (let i = 0; i < 365; i++) {
      const next = addDays(d, 1)
      expect(fromDayKey(next).getTime() - fromDayKey(d).getTime()).toBeGreaterThan(22 * 3600e3)
      d = next
    }
    expect(d).toBe('2027-01-01')
  })

  it('finds the Monday of the week', () => {
    expect(weekStart('2026-12-07')).toBe('2026-12-07') // Monday
    expect(weekStart('2026-12-13')).toBe('2026-12-07') // Sunday
    expect(weekStart('2026-12-10')).toBe('2026-12-07') // Thursday
  })
})

describe('ids', () => {
  it('creates unique UUID-shaped ids', () => {
    const ids = new Set(Array.from({ length: 500 }, newId))
    expect(ids.size).toBe(500)
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('works without crypto.randomUUID (iPhone over plain http)', () => {
    const original = crypto.randomUUID
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    try {
      expect(newId()).toMatch(/^[0-9a-f-]{36}$/)
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true })
    }
  })
})

describe('dailyTotals', () => {
  it('sums sets per day', () => {
    const sets: PushupSet[] = [
      { id: '1', day: '2026-12-01', ts: 1, count: 10 },
      { id: '2', day: '2026-12-01', ts: 2, count: 15 },
      { id: '3', day: '2026-12-02', ts: 3, count: 5 },
    ]
    expect(Object.fromEntries(dailyTotals(sets))).toEqual({ '2026-12-01': 25, '2026-12-02': 5 })
  })
})

describe('targetFor', () => {
  it('uses the current target when there is no history', () => {
    expect(targetFor('2026-12-01', settings({ dailyTarget: 80 }))).toBe(80)
  })

  it('uses the target that applied on that day', () => {
    const s = settings({
      dailyTarget: 150,
      targetHistory: [
        { from: '0000-00-00', target: 50 },
        { from: '2026-12-05', target: 100 },
        { from: '2026-12-07', target: 150 },
      ],
    })
    expect(targetFor('2026-12-01', s)).toBe(50)
    expect(targetFor('2026-12-05', s)).toBe(100)
    expect(targetFor('2026-12-06', s)).toBe(100)
    expect(targetFor('2026-12-07', s)).toBe(150)
  })
})

describe('streaks', () => {
  const s = settings({ dailyTarget: 50 })

  it('is 0 with no data', () => {
    expect(currentStreak(totals({}), '2026-12-07', s)).toBe(0)
    expect(longestStreak(totals({}), s)).toBe(0)
  })

  it('counts consecutive target days ending today', () => {
    const t = totals({ '2026-12-05': 50, '2026-12-06': 60, '2026-12-07': 55 })
    expect(currentStreak(t, '2026-12-07', s)).toBe(3)
  })

  it("does not break just because today isn't done yet", () => {
    const t = totals({ '2026-12-05': 50, '2026-12-06': 60, '2026-12-07': 10 })
    expect(currentStreak(t, '2026-12-07', s)).toBe(2)
  })

  it('breaks after a missed day', () => {
    const t = totals({ '2026-12-04': 50, '2026-12-05': 49, '2026-12-06': 60 })
    expect(currentStreak(t, '2026-12-07', s)).toBe(1)
  })

  it('is 0 once yesterday was missed', () => {
    const t = totals({ '2026-12-04': 50, '2026-12-05': 50 })
    expect(currentStreak(t, '2026-12-07', s)).toBe(0)
  })

  it('judges old days by their old target', () => {
    const hist = settings({
      dailyTarget: 200,
      targetHistory: [
        { from: '0000-00-00', target: 50 },
        { from: '2026-12-07', target: 200 },
      ],
    })
    const t = totals({ '2026-12-05': 50, '2026-12-06': 50, '2026-12-07': 60 })
    // Today (60 < 200) isn't hit yet, but the two earlier days still count.
    expect(currentStreak(t, '2026-12-07', hist)).toBe(2)
  })

  it('finds the longest run, including across months', () => {
    const t = totals({
      '2026-10-30': 50,
      '2026-10-31': 50,
      '2026-11-01': 50,
      '2026-11-02': 50,
      '2026-11-10': 50,
      '2026-11-11': 50,
    })
    expect(longestStreak(t, s)).toBe(4)
  })
})

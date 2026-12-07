import type { PushupSet, Settings } from '../db'
import { addDays } from './date'

/** The target that applied on a given day (falls back to the current target). */
export function targetFor(day: string, settings: Settings): number {
  let t: number | undefined
  for (const h of settings.targetHistory ?? []) if (h.from <= day) t = h.target
  return t ?? settings.targetHistory?.[0]?.target ?? settings.dailyTarget
}

/** Sum pushups per day. */
export function dailyTotals(sets: PushupSet[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of sets) m.set(s.day, (m.get(s.day) ?? 0) + s.count)
  return m
}

/** Days in a row the target was hit, ending today (today counts only once it's hit). */
export function currentStreak(totals: Map<string, number>, today: string, settings: Settings): number {
  const hit = (d: string) => (totals.get(d) ?? 0) >= targetFor(d, settings)
  let streak = 0
  let d = hit(today) ? today : addDays(today, -1)
  while (hit(d)) {
    streak++
    d = addDays(d, -1)
  }
  return streak
}

/** Longest run of target-hit days ever. */
export function longestStreak(totals: Map<string, number>, settings: Settings): number {
  const days = [...totals.keys()].filter((d) => (totals.get(d) ?? 0) >= targetFor(d, settings)).sort()
  let best = 0
  let run = 0
  let prev = ''
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

/** Monday-based start of the week containing `day`. */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const dow = (new Date(y, m - 1, d).getDay() + 6) % 7
  return addDays(day, -dow)
}

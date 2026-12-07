import type { GymSession, PushupSet, Settings } from '../db'
import { addDays, fromDayKey } from './date'
import { currentStreak, dailyTotals, targetFor, weekStart } from './stats'

/**
 * The small summary the widget and reminder scripts read from the cloud.
 * Keep it tiny and stable: the scripts on the phone depend on these names.
 */
export interface Status {
  v: 1
  day: string // the phone's local day this summary is for
  total: number // pushups that day
  target: number // target that day
  hit: boolean // target reached that day
  streak: number // current streak (includes `day` only if hit)
  best: number
  week: number // pushups since Monday
  sets: number // sets logged that day
  gymWeek: number // finished workouts this week
  gymGoal: number
  updatedAt: number
}

export function buildStatus(
  pushupSets: PushupSet[],
  sessions: GymSession[],
  settings: Settings,
  today: string,
  now = Date.now(),
): Status {
  const totals = dailyTotals(pushupSets)
  const total = totals.get(today) ?? 0
  const target = targetFor(today, settings)
  let best = 0
  for (const v of totals.values()) best = Math.max(best, v)
  const sinceMonday = (fromDayKey(today).getDay() + 6) % 7
  let week = 0
  for (let i = 0; i <= sinceMonday; i++) week += totals.get(addDays(today, -i)) ?? 0
  const monday = weekStart(today)

  return {
    v: 1,
    day: today,
    total,
    target,
    hit: total >= target,
    streak: currentStreak(totals, today, settings),
    best,
    week,
    sets: pushupSets.filter((s) => s.day === today).length,
    gymWeek: sessions.filter((s) => s.end != null && s.day >= monday).length,
    gymGoal: settings.gymWeeklyGoal,
    updatedAt: now,
  }
}

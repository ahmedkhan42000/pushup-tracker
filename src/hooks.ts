import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, DEFAULT_SETTINGS, type PushupSet, type Settings } from './db'
import { addDays, dayKey, fromDayKey } from './lib/date'
import { currentStreak, dailyTotals } from './lib/stats'

/**
 * Today's day key. Rolls over at midnight and when the app comes back to the
 * foreground (iOS keeps home-screen apps suspended for days).
 */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey())
  useEffect(() => {
    const refresh = () => setToday(dayKey())
    const now = new Date()
    const msToMidnight =
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 1000
    const timer = window.setTimeout(refresh, msToMidnight)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [today])
  return today
}

/** Current hour (0-23); refreshed whenever the app is reopened. */
export function useHour(): number {
  const [hour, setHour] = useState(() => new Date().getHours())
  useEffect(() => {
    const refresh = () => setHour(new Date().getHours())
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, 5 * 60_000)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.clearInterval(timer)
    }
  }, [])
  return hour
}

/** Current settings; re-renders automatically when they change. */
export function useSettings(): Settings {
  return useLiveQuery(() => db.settings.get('main'), []) ?? DEFAULT_SETTINGS
}

/** All sets logged on a day, newest first; updates live. */
export function useDaySets(day: string): PushupSet[] {
  return (
    useLiveQuery(async () => (await db.pushupSets.where('day').equals(day).sortBy('ts')).reverse(), [day]) ?? []
  )
}

export interface PushupStats {
  streak: number // days in a row the target was hit
  best: number // highest daily total ever
  week: number // total since Monday
}

/** Streak, best day and this-week total. */
export function usePushupStats(today: string, settings: Settings): PushupStats {
  return (
    useLiveQuery(async () => {
      const totals = dailyTotals(await db.pushupSets.toArray())
      const streak = currentStreak(totals, today, settings)
      let best = 0
      for (const v of totals.values()) best = Math.max(best, v)
      const sinceMonday = (fromDayKey(today).getDay() + 6) % 7
      let week = 0
      for (let i = 0; i <= sinceMonday; i++) week += totals.get(addDays(today, -i)) ?? 0
      return { streak, best, week }
    }, [today, settings]) ?? { streak: 0, best: 0, week: 0 }
  )
}

/** Ticks every `ms` so timers can re-render. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(t)
  }, [ms])
  return now
}

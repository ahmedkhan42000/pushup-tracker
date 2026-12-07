import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, DEFAULT_SETTINGS, type PushupSet, type Settings } from './db'
import { addDays, dayKey, fromDayKey } from './lib/date'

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
export function usePushupStats(today: string, target: number): PushupStats {
  return (
    useLiveQuery(async () => {
      const byDay = new Map<string, number>()
      await db.pushupSets.each((s) => byDay.set(s.day, (byDay.get(s.day) ?? 0) + s.count))
      const total = (d: string) => byDay.get(d) ?? 0

      // Today still counts as "in progress": the streak only breaks once a full day is missed.
      let streak = 0
      let d = total(today) >= target ? today : addDays(today, -1)
      while (target > 0 && total(d) >= target) {
        streak++
        d = addDays(d, -1)
      }

      let best = 0
      for (const v of byDay.values()) best = Math.max(best, v)

      const sinceMonday = (fromDayKey(today).getDay() + 6) % 7
      let week = 0
      for (let i = 0; i <= sinceMonday; i++) week += total(addDays(today, -i))

      return { streak, best, week }
    }, [today, target]) ?? { streak: 0, best: 0, week: 0 }
  )
}

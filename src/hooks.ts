import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, DEFAULT_SETTINGS, type Settings } from './db'
import { dayKey } from './lib/date'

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

/** Current settings; re-renders automatically when they change. */
export function useSettings(): Settings {
  return useLiveQuery(() => db.settings.get('main'), []) ?? DEFAULT_SETTINGS
}

/** Total pushups logged on a given day; updates live. */
export function usePushupTotal(day: string): number {
  return (
    useLiveQuery(
      async () => (await db.pushupSets.where('day').equals(day).toArray()).reduce((s, x) => s + x.count, 0),
      [day],
    ) ?? 0
  )
}

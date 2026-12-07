/** Local calendar day as "YYYY-MM-DD" (uses the phone's time zone, not UTC). */
export function dayKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Parse a "YYYY-MM-DD" key back into a local Date at midnight. */
export function fromDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Shift a day key by n days (negative = past). */
export function addDays(key: string, n: number): string {
  const date = fromDayKey(key)
  date.setDate(date.getDate() + n)
  return dayKey(date)
}

// Pushup Tracker — smart reminder for the free Scriptable app.
// Run it from a Shortcuts "Time of Day" automation. It checks your real count
// at that moment and only notifies you if you're behind your daily target.
// Made by the Pushup Tracker app. Don't share it: it contains your private sync key.
// icon-color: deep-orange; icon-glyph: bell;

const CLOUD_URL = "__CLOUD_URL__"
const CLOUD_KEY = "__CLOUD_KEY__"
const SYNC_KEY = "__SYNC_KEY__"
const APP_URL = "__APP_URL__"

function dayKey(d) {
  const p = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function yesterdayKey() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return dayKey(d)
}

async function loadStatus() {
  const req = new Request(`${CLOUD_URL}/rest/v1/rpc/pt_get_status`)
  req.method = "POST"
  req.headers = { apikey: CLOUD_KEY, "Content-Type": "application/json" }
  req.body = JSON.stringify({ p_key: SYNC_KEY })
  req.timeoutInterval = 15
  const res = await req.loadJSON()
  return res && res.data ? res.data : null
}

async function notify(title, body) {
  const n = new Notification()
  n.title = title
  n.body = body
  n.openURL = APP_URL
  n.threadIdentifier = "pushup-reminders"
  n.sound = "default"
  await n.schedule()
}

let s = null
try {
  s = await loadStatus()
} catch {
  // No internet: still nudge, without numbers, rather than stay silent.
  s = null
}

if (!s) {
  await notify("Pushup check 💪", "Have you done your pushups today? Tap to log them.")
} else {
  const isToday = s.day === dayKey(new Date())
  const total = isToday ? s.total : 0
  const left = Math.max(s.target - total, 0)
  const streak = isToday ? s.streak : s.day === yesterdayKey() && s.hit ? s.streak : 0

  if (left > 0) {
    const title = total === 0 ? "Time for pushups 💪" : `${left} pushups to go`
    let body = `${total}/${s.target} done today.`
    if (streak > 0) body += ` Keep your ${streak}-day streak alive 🔥`
    else body += " Start a new streak today!"
    await notify(title, body)
  }
  // Target already hit: stay quiet.
}

Script.complete()

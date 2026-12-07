// Pushup Tracker — home-screen widget for the free Scriptable app.
// Made by the Pushup Tracker app (Settings → Widget & reminders). Don't share it:
// it contains your private sync key.
// icon-color: deep-orange; icon-glyph: dumbbell;

const CLOUD_URL = "__CLOUD_URL__"
const CLOUD_KEY = "__CLOUD_KEY__"
const SYNC_KEY = "__SYNC_KEY__"

const ORANGE_A = new Color("#ff8a3d")
const ORANGE_B = new Color("#f2540c")
const WHITE = Color.white()
const SOFT = new Color("#ffffff", 0.75)
const TRACK = new Color("#ffffff", 0.28)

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
  if (!res || !res.data) throw new Error("Open Pushup Tracker once to sync")
  return res.data
}

// The cloud copy may be from yesterday if the app wasn't opened today.
function today(s) {
  const isToday = s.day === dayKey(new Date())
  const total = isToday ? s.total : 0
  const target = s.target
  let streak = 0
  if (isToday) streak = s.streak
  else if (s.day === yesterdayKey() && s.hit) streak = s.streak
  return { total, target, left: Math.max(target - total, 0), streak, pct: target > 0 ? Math.min(total / target, 1) : 0 }
}

function ring(pct, size) {
  const ctx = new DrawContext()
  ctx.size = new Size(size, size)
  ctx.opaque = false
  ctx.respectScreenScale = true
  const lw = size * 0.11
  const r = size / 2 - lw / 2
  const c = size / 2
  const arc = (from, to, color) => {
    const steps = Math.max(2, Math.ceil((to - from) * 60))
    const pts = []
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * (from + ((to - from) * i) / steps)
      pts.push(new Point(c + r * Math.cos(a), c + r * Math.sin(a)))
    }
    const path = new Path()
    path.addLines(pts)
    ctx.addPath(path)
    ctx.setStrokeColor(color)
    ctx.setLineWidth(lw)
    ctx.strokePath()
  }
  arc(0, 1, TRACK)
  if (pct > 0) arc(0, pct, WHITE)
  return ctx.getImage()
}

function baseWidget() {
  const w = new ListWidget()
  const g = new LinearGradient()
  g.colors = [ORANGE_A, ORANGE_B]
  g.locations = [0, 1]
  g.startPoint = new Point(0, 0)
  g.endPoint = new Point(1, 1)
  w.backgroundGradient = g
  // No tap link: iPhone would open it in the default browser (a separate, empty copy),
  // not in the home-screen app. Open the app from its own icon.
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)
  return w
}

function text(stack, str, size, weight, color) {
  const t = stack.addText(str)
  t.font = weight === "bold" ? Font.boldRoundedSystemFont(size) : Font.mediumRoundedSystemFont(size)
  t.textColor = color || WHITE
  t.lineLimit = 1
  t.minimumScaleFactor = 0.6
  return t
}

function build(d) {
  const w = baseWidget()
  const family = config.widgetFamily || "small"
  w.setPadding(14, 14, 14, 14)

  if (family === "small") {
    text(w, "PUSHUPS", 11, "bold", SOFT)
    w.addSpacer(4)
    const row = w.addStack()
    row.bottomAlignContent()
    text(row, String(d.total), 34, "bold")
    row.addSpacer(4)
    text(row, `/ ${d.target}`, 14, "medium", SOFT)
    w.addSpacer(6)
    const bar = w.addImage(progressBar(d.pct, 130, 8))
    bar.imageSize = new Size(130, 8)
    w.addSpacer()
    text(w, d.left > 0 ? `${d.left} to go` : "Target hit 🎉", 13, "bold")
    text(w, `🔥 ${d.streak} day streak`, 11, "medium", SOFT)
    return w
  }

  const row = w.addStack()
  row.centerAlignContent()
  const left = row.addStack()
  left.size = new Size(110, 110)
  left.backgroundImage = ring(d.pct, 110)
  left.centerAlignContent()
  left.layoutVertically()
  left.addSpacer()
  const n = left.addStack()
  n.addSpacer()
  text(n, String(d.total), 30, "bold")
  n.addSpacer()
  const of = left.addStack()
  of.addSpacer()
  text(of, `of ${d.target}`, 11, "medium", SOFT)
  of.addSpacer()
  left.addSpacer()

  row.addSpacer(16)
  const right = row.addStack()
  right.layoutVertically()
  text(right, "PUSHUPS TODAY", 11, "bold", SOFT)
  right.addSpacer(4)
  text(right, d.left > 0 ? `${d.left} to go` : "Target hit 🎉", 20, "bold")
  right.addSpacer(8)
  text(right, `🔥 ${d.streak} day streak`, 13, "medium")
  return w
}

function progressBar(pct, width, height) {
  const ctx = new DrawContext()
  ctx.size = new Size(width, height)
  ctx.opaque = false
  ctx.respectScreenScale = true
  const track = new Path()
  track.addRoundedRect(new Rect(0, 0, width, height), height / 2, height / 2)
  ctx.addPath(track)
  ctx.setFillColor(TRACK)
  ctx.fillPath()
  if (pct > 0) {
    const fill = new Path()
    fill.addRoundedRect(new Rect(0, 0, Math.max(height, width * pct), height), height / 2, height / 2)
    ctx.addPath(fill)
    ctx.setFillColor(WHITE)
    ctx.fillPath()
  }
  return ctx.getImage()
}

function errorWidget(message) {
  const w = baseWidget()
  w.setPadding(14, 14, 14, 14)
  text(w, "PUSHUPS", 11, "bold", SOFT)
  w.addSpacer()
  const t = w.addText(message)
  t.font = Font.mediumRoundedSystemFont(13)
  t.textColor = WHITE
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000)
  return w
}

let widget
try {
  widget = build(today(await loadStatus()))
} catch (e) {
  widget = errorWidget(String(e && e.message ? e.message : e))
}

if (config.runsInWidget) {
  Script.setWidget(widget)
} else {
  await widget.presentMedium()
}
Script.complete()

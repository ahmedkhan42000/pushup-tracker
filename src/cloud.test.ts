import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addPushups, setDailyTarget } from './actions'
import { db, DEFAULT_SETTINGS } from './db'
import { addDays, dayKey } from './lib/date'
import { fillScript, reminderTemplate, widgetTemplate } from './lib/scripts'
import { buildStatus, type Status } from './lib/summary'

const VALUES = {
  cloudUrl: 'https://abc.supabase.co',
  cloudKey: 'anon-key',
  syncKey: '11111111-2222-4333-8444-555555555555',
  appUrl: 'https://me.github.io/pushup-tracker/',
}

/* ---------- Summary sent to the cloud ---------- */

describe('buildStatus', () => {
  it('summarises today, the streak and the gym week', () => {
    const today = '2026-12-09' // Wednesday
    const sets = [
      { id: 'a', day: '2026-12-07', ts: 1, count: 100 },
      { id: 'b', day: '2026-12-08', ts: 2, count: 120 },
      { id: 'c', day: today, ts: 3, count: 30 },
      { id: 'd', day: today, ts: 4, count: 20 },
      { id: 'e', day: '2026-12-01', ts: 5, count: 999 }, // last week
    ]
    const sessions = [
      { id: 's1', day: '2026-12-08', start: 1, end: 2, exerciseIds: [] },
      { id: 's2', day: '2026-12-05', start: 1, end: 2, exerciseIds: [] }, // last week
      { id: 's3', day: today, start: 1, exerciseIds: [] }, // still running
    ]
    const s = buildStatus(sets, sessions, DEFAULT_SETTINGS, today, 42)
    expect(s).toEqual({
      v: 1,
      day: today,
      total: 50,
      target: 100,
      hit: false,
      streak: 2,
      best: 999,
      week: 270,
      sets: 2,
      gymWeek: 1,
      gymGoal: 3,
      updatedAt: 42,
    })
  })
})

/* ---------- Script templates ---------- */

describe('Scriptable script templates', () => {
  it.each([
    ['widget', widgetTemplate],
    ['reminder', reminderTemplate],
  ])('%s script gets every value filled in and stays valid JavaScript', (_name, tpl) => {
    const code = fillScript(tpl, VALUES)
    expect(code).not.toMatch(/__(CLOUD_URL|CLOUD_KEY|SYNC_KEY|APP_URL)__/)
    expect(code).toContain(JSON.stringify(VALUES.syncKey))
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor
    expect(() => new AsyncFunction(code)).not.toThrow()
  })

  it('a value containing quotes cannot break out of its string', () => {
    const code = fillScript(reminderTemplate, { ...VALUES, appUrl: 'x"; globalThis.pwned = 1; "' })
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor
    expect(() => new AsyncFunction(code)).not.toThrow()
    expect(code).toContain(JSON.stringify('x"; globalThis.pwned = 1; "'))
  })
})

/* ---------- Run the reminder script in a fake Scriptable ---------- */

interface Sent {
  title: string
  body: string
  openURL?: string
}

async function runReminder(response: unknown, opts: { fail?: boolean } = {}) {
  const sent: Sent[] = []
  const requests: Array<{ url: string; body: string; headers: Record<string, string> }> = []
  class Request {
    method = 'GET'
    headers: Record<string, string> = {}
    body = ''
    timeoutInterval = 0
    url: string
    constructor(url: string) {
      this.url = url
    }
    async loadJSON() {
      requests.push({ url: this.url, body: this.body, headers: this.headers })
      if (opts.fail) throw new Error('The Internet connection appears to be offline.')
      return response
    }
  }
  class Notification {
    title = ''
    body = ''
    openURL?: string
    threadIdentifier = ''
    sound = ''
    async schedule() {
      sent.push({ title: this.title, body: this.body, openURL: this.openURL })
    }
  }
  const Script = { complete: () => {} }
  const code = fillScript(reminderTemplate, VALUES)
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor
  await new AsyncFunction('Request', 'Notification', 'Script', code)(Request, Notification, Script)
  return { sent, requests }
}

const status = (over: Partial<Status>): { data: Status; updated_at: string } => ({
  data: {
    v: 1,
    day: dayKey(),
    total: 40,
    target: 100,
    hit: false,
    streak: 3,
    best: 120,
    week: 300,
    sets: 2,
    gymWeek: 1,
    gymGoal: 3,
    updatedAt: Date.now(),
    ...over,
  },
  updated_at: new Date().toISOString(),
})

describe('reminder script (simulated iPhone)', () => {
  it('asks the cloud with the right key', async () => {
    const { requests } = await runReminder(status({}))
    expect(requests).toHaveLength(1)
    expect(requests[0].url).toBe('https://abc.supabase.co/rest/v1/rpc/pt_get_status')
    expect(JSON.parse(requests[0].body)).toEqual({ p_key: VALUES.syncKey })
    expect(requests[0].headers.apikey).toBe('anon-key')
  })

  it('behind target → notifies with how many are left and the streak', async () => {
    const { sent } = await runReminder(status({ total: 40 }))
    expect(sent).toEqual([
      { title: '60 pushups to go', body: '40/100 done today. Keep your 3-day streak alive 🔥', openURL: VALUES.appUrl },
    ])
  })

  it('nothing done yet → "Time for pushups"', async () => {
    const { sent } = await runReminder(status({ total: 0, streak: 0 }))
    expect(sent[0].title).toBe('Time for pushups 💪')
    expect(sent[0].body).toContain('Start a new streak')
  })

  it('target already hit → stays quiet', async () => {
    const { sent } = await runReminder(status({ total: 100, hit: true, streak: 4 }))
    expect(sent).toEqual([])
  })

  it("app not opened today → treats today as 0 and keeps yesterday's streak", async () => {
    const { sent } = await runReminder(status({ day: addDays(dayKey(), -1), total: 120, hit: true, streak: 5 }))
    expect(sent[0].title).toBe('Time for pushups 💪')
    expect(sent[0].body).toBe('0/100 done today. Keep your 5-day streak alive 🔥')
  })

  it('yesterday was missed → streak shown as broken', async () => {
    const { sent } = await runReminder(status({ day: addDays(dayKey(), -1), total: 10, hit: false, streak: 5 }))
    expect(sent[0].body).toContain('Start a new streak')
  })

  it('no internet → still sends a plain nudge', async () => {
    const { sent } = await runReminder(null, { fail: true })
    expect(sent).toHaveLength(1)
    expect(sent[0].title).toBe('Pushup check 💪')
  })
})

/* ---------- Run the widget script in a fake Scriptable ---------- */

/** Records every call on any object, so the whole Scriptable widget API can be faked. */
function recorder(log: string[], name: string): unknown {
  const target = function () {}
  return new Proxy(target, {
    get(_t, prop) {
      if (prop === 'then') return undefined
      return recorder(log, `${name}.${String(prop)}`)
    },
    set(_t, prop, value) {
      log.push(`${name}.${String(prop)}=${typeof value === 'object' || typeof value === 'function' ? 'obj' : String(value)}`)
      return true
    },
    apply(_t, _this, args) {
      log.push(`${name}(${args.map((a) => (typeof a === 'string' ? JSON.stringify(a) : typeof a)).join(',')})`)
      return recorder(log, `${name}()`)
    },
    construct(_t, args) {
      log.push(`new ${name}(${args.map((a) => (typeof a === 'string' ? JSON.stringify(a) : typeof a)).join(',')})`)
      return recorder(log, name) as object
    },
  })
}

async function runWidget(response: unknown, family = 'small') {
  const log: string[] = []
  const names = ['ListWidget', 'Color', 'Font', 'LinearGradient', 'Point', 'Size', 'Rect', 'Path', 'DrawContext']
  const fakes = names.map((n) => recorder(log, n))
  class Request {
    method = 'GET'
    headers = {}
    body = ''
    timeoutInterval = 0
    url: string
    constructor(url: string) {
      this.url = url
    }
    async loadJSON() {
      return response
    }
  }
  const Script = { setWidget: () => log.push('setWidget'), complete: () => {} }
  const config = { runsInWidget: true, widgetFamily: family }
  const code = fillScript(widgetTemplate, VALUES)
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor
  await new AsyncFunction(...names, 'Request', 'Script', 'config', code)(...fakes, Request, Script, config)
  return log
}

describe('widget script (simulated iPhone)', () => {
  it.each(['small', 'medium'])('draws a %s widget with today, what is left and the streak', async (family) => {
    const log = await runWidget(status({ total: 40, streak: 3 }), family)
    const texts = log.filter((l) => l.includes('addText(')).join('\n')
    expect(texts).toContain('"40"')
    expect(texts).toContain('"60 to go"')
    expect(texts).toContain('"🔥 3 day streak"')
    expect(log).toContain(`ListWidget.url=${VALUES.appUrl}`)
    expect(log).toContain('setWidget')
  })

  it('shows "Target hit" once done', async () => {
    const log = await runWidget(status({ total: 110, hit: true, streak: 4 }))
    expect(log.join('\n')).toContain('"Target hit 🎉"')
  })

  it('shows a helpful message when there is no data yet', async () => {
    const log = await runWidget({ data: null })
    expect(log.join('\n')).toContain('"Open Pushup Tracker once to sync"')
    expect(log).toContain('setWidget')
  })
})

/* ---------- App → cloud sync ---------- */

describe('cloud sync from the app', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co/')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('uploads the summary and a backup, creating a sync key once', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      return new Response('', { status: 200 })
    }))
    await addPushups(25)
    const { syncNow } = await import('./sync')
    await syncNow()

    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://abc.supabase.co/rest/v1/rpc/pt_put_status')
    expect((calls[0].init.headers as Record<string, string>).apikey).toBe('anon-key')
    const body = JSON.parse(String(calls[0].init.body))
    const key = (await db.settings.get('main'))?.syncKey
    expect(key).toMatch(/^[0-9a-f-]{36}$/)
    expect(body.p_key).toBe(key)
    expect(body.p_data).toMatchObject({ day: dayKey(), total: 25, target: 100 })
    expect(body.p_backup.app).toBe('pushup-tracker')
    expect(body.p_backup.data.pushupSets).toHaveLength(1)

    await syncNow()
    expect(JSON.parse(String(calls[1].init.body)).p_key).toBe(key) // same key next time
    expect(JSON.parse(String(calls[1].init.body)).p_backup).toBeNull() // backup throttled
  })

  it('reports errors without crashing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })))
    const { syncNow, useSyncState } = await import('./sync')
    void useSyncState
    await syncNow()
    const mod = await import('./sync')
    // state is internal; a second sync must still work after an error
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 200 })))
    await expect(mod.syncNow()).resolves.toBeUndefined()
  })

  it('restores a phone from the cloud backup', async () => {
    await addPushups(40)
    await setDailyTarget(80)
    const { exportData } = await import('./actions')
    const backup = JSON.parse(await exportData())
    await db.pushupSets.clear()

    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      new Response(url.endsWith('pt_get_backup') ? JSON.stringify(backup) : '', { status: 200 }),
    ))
    const { restoreFromCloud } = await import('./sync')
    const key = '11111111-2222-4333-8444-555555555555'
    await restoreFromCloud(key)
    expect(await db.pushupSets.count()).toBe(1)
    expect((await db.settings.get('main'))?.dailyTarget).toBe(80)
    expect((await db.settings.get('main'))?.syncKey).toBe(key)
  })

  it('refuses a malformed key and a missing backup', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('null', { status: 200 })))
    const { restoreFromCloud } = await import('./sync')
    await expect(restoreFromCloud('hello')).rejects.toThrow(/sync key/)
    await expect(restoreFromCloud('11111111-2222-4333-8444-555555555555')).rejects.toThrow(/No cloud backup/)
  })
})

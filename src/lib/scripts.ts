import reminderTemplate from '../../scriptable/reminder.js?raw'
import widgetTemplate from '../../scriptable/widget.js?raw'
import { CLOUD_KEY, CLOUD_URL } from './cloud'

export interface ScriptValues {
  cloudUrl: string
  cloudKey: string
  syncKey: string
  appUrl: string
}

/** Put the user's values into a script. Values are JSON-encoded so quotes can't break out. */
export function fillScript(template: string, v: ScriptValues): string {
  const map: Record<string, string> = {
    '"__CLOUD_URL__"': JSON.stringify(v.cloudUrl),
    '"__CLOUD_KEY__"': JSON.stringify(v.cloudKey),
    '"__SYNC_KEY__"': JSON.stringify(v.syncKey),
    '"__APP_URL__"': JSON.stringify(v.appUrl),
  }
  let out = template
  for (const [k, val] of Object.entries(map)) out = out.split(k).join(val)
  return out
}

export function appUrl(): string {
  return new URL(import.meta.env.BASE_URL, location.origin).href
}

export function widgetScript(syncKey: string): string {
  return fillScript(widgetTemplate, { cloudUrl: CLOUD_URL, cloudKey: CLOUD_KEY, syncKey, appUrl: appUrl() })
}

export function reminderScript(syncKey: string): string {
  return fillScript(reminderTemplate, { cloudUrl: CLOUD_URL, cloudKey: CLOUD_KEY, syncKey, appUrl: appUrl() })
}

export { reminderTemplate, widgetTemplate }

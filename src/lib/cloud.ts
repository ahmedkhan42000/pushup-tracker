/**
 * Talks to the free Supabase database. Only three functions exist on the server
 * (see supabase/setup.sql) and every call needs the secret sync key.
 *
 * The URL and public key come from .env.local (or GitHub repository variables
 * when hosted). Without them the app works exactly the same, just offline-only.
 */

export const CLOUD_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '') ?? ''
export const CLOUD_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? ''
export const cloudEnabled = Boolean(CLOUD_URL && CLOUD_KEY)

async function rpc<T>(fn: string, body: unknown, signal?: AbortSignal): Promise<T> {
  if (!cloudEnabled) throw new Error('Cloud sync is not set up.')
  const res = await fetch(`${CLOUD_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: CLOUD_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Cloud error ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`)
  }
  const text = await res.text()
  return (text ? JSON.parse(text) : null) as T
}

export function putStatus(key: string, data: unknown, backup?: unknown, signal?: AbortSignal): Promise<void> {
  return rpc('pt_put_status', { p_key: key, p_data: data, p_backup: backup ?? null }, signal)
}

export function getBackup(key: string): Promise<unknown> {
  return rpc('pt_get_backup', { p_key: key })
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

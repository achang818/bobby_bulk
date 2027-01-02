import { createClient } from '@supabase/supabase-js'
import { readBackup, replaceWithBackup } from './backup'
import { snapshotBrowserData } from './local-file-sync'

// The public app uses only the project's publishable key. Access is enforced by RLS.
export const client = createClient('https://ujmsjbvcdykyatbhyruw.supabase.co',
  'sb_publishable_sldgI1wCN07A2DlPkDUZJA_7IiVVvYZ', {
    auth: { storageKey: 'bobby-auth-v1', detectSessionInUrl: false },
  })

type Checkpoint = { user: string, revision: number, digest: string }
const marker = 'bobby-sync-checkpoint'
export type Resolution = { direction: 'upload' | 'download', revision: number }
export type SyncResult = { message: string, choice?: number }

export function action(base: Checkpoint | null, user: string, local: string, remote: number) {
  if (!base || user !== base.user || !remote) return 'choose'
  if (remote === base.revision) return local === base.digest ? 'current' : 'upload'
  if (remote > base.revision && local === base.digest) return 'download'
  return 'choose'
}

function capture() {
  const snapshot = snapshotBrowserData()
  delete snapshot.data['bobby-bulk-workouts-backup']
  delete snapshot.data['bobby-bulk-active-session']
  return { version: 1, data: snapshot.data }
}

async function digest(value: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(hash)).join('-')
}

function checkpoint(user: string, revision: number, digest: string) {
  localStorage.setItem(marker, JSON.stringify({ user, revision, digest }))
}

const retry = { message: 'Data changed during sync. Check again to compare the latest copies.' }
export async function sync(user: string, stillSignedIn: () => boolean, resolution?: Resolution): Promise<SyncResult> {
  const paused = () => !stillSignedIn() || !!localStorage.getItem('bobby-bulk-active-session')
  if (paused()) return { message: 'Sync resumes when your workout ends.' }
  if (!navigator.onLine) return { message: 'Offline. Changes stay on this device until you reconnect.' }
  const table = () => client.from('bobby_sync')
  const payload = capture()
  const before = JSON.stringify(payload)
  const hash = await digest(before)
  const saved = localStorage.getItem(marker)
  const base: Checkpoint | null = saved ? JSON.parse(saved) : null
  const { data, error } = await table().select('revision').eq('user_id', user).maybeSingle()
  if (error) throw error
  const revision = data?.revision ?? 0
  const changed = () => paused() || localStorage.getItem(marker) !== saved || JSON.stringify(capture()) !== before
  if (changed() || (resolution && resolution.revision !== revision)) return retry
  const direction = resolution?.direction ?? action(base, user, hash, revision)
  if (direction === 'choose') return { choice: revision, message: !revision
    ? 'No cloud copy yet. Start on the device with your full history.'
    : 'Choose which copy to keep. Export a backup before replacing data. Copies are not merged.' }
  if (direction === 'upload') {
    // Compare and swap. Two offline devices cannot silently replace each other.
    const row = { payload, revision: revision + 1 }
    const write = revision ? table().update(row).eq('user_id', user).eq('revision', revision)
      : table().insert({ user_id: user, ...row })
    const result = await write.select('revision').maybeSingle()
    if (result.error) throw result.error
    if (!result.data || !stillSignedIn() || localStorage.getItem(marker) !== saved) return retry
    checkpoint(user, result.data.revision, hash)
    if (JSON.stringify(capture()) !== before) return retry
  }
  if (direction === 'download') {
    const result = await table().select('payload').eq('user_id', user).eq('revision', revision).maybeSingle()
    if (result.error) throw result.error
    if (!result.data || changed()) return retry
    const backup = readBackup(JSON.stringify(result.data.payload))
    backup.data['bobby-bulk-active-session'] = null
    const incoming = { ...backup.data }
    delete incoming['bobby-bulk-workouts-backup']
    delete incoming['bobby-bulk-active-session']
    const downloadedHash = await digest(JSON.stringify({ version: 1, data: incoming }))
    if (changed()) return retry
    replaceWithBackup(backup)
    checkpoint(user, revision, downloadedHash)
    location.reload()
  }
  return { message: 'Synced at ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }
}

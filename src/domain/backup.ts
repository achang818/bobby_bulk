import { restoreBrowserData, snapshotBrowserData, type LocalFileSnapshot } from './local-file-sync'
import { PERSISTED_STORAGE_KEYS } from './storage'

// Accept both a browser export and the readable JSON created by the Vite server.
export function readBackup(text: string): LocalFileSnapshot {
  const input = JSON.parse(text)
  if (input?.version !== 1 || !input.data || !Object.hasOwn(input.data, 'bobby-bulk-workouts'))
    throw new Error('Choose a Bobby Bulk backup. For Hevy exports use Import Hevy JSON.')
  const snapshot: LocalFileSnapshot = { version: 1, data: {} }
  for (const key of PERSISTED_STORAGE_KEYS) {
    const raw = input.data[key]
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (value != null) {
      const objectKey = ['bobby-bulk-preferences','bobby-bulk-todays-context','bobby-bulk-active-session'].includes(key)
      if (typeof value !== 'object' || Array.isArray(value) === objectKey) throw new Error('Invalid backup data.')
      if (Array.isArray(value) && value.some(item => !item || typeof item !== 'object')) throw new Error('Invalid record.')
      if (key === 'bobby-bulk-workouts' && value.some((w: { id: unknown, date: unknown, sets: unknown }) =>
        typeof w.id !== 'string' || typeof w.date !== 'string' || !Array.isArray(w.sets))) throw new Error('Invalid workout.')
    }
    snapshot.data[key] = value == null ? null : JSON.stringify(value)
  }
  if (!snapshot.data['bobby-bulk-workouts']) throw new Error('Missing workout history.')
  snapshot.data['bobby-bulk-workouts-backup'] = snapshot.data['bobby-bulk-workouts']
  return snapshot
}

export function replaceWithBackup(snapshot: LocalFileSnapshot) {
  const old = snapshotBrowserData()
  try {
    restoreBrowserData(snapshot)
  } catch {
    for (const key of PERSISTED_STORAGE_KEYS) localStorage.removeItem(key)
    restoreBrowserData(old)
    throw new Error('Restore failed. Check available storage.')
  }
}

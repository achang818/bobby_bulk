import { useEffect, useState } from 'react'
import { readBackup, replaceWithBackup } from '../domain/backup'
import { snapshotBrowserData } from '../domain/local-file-sync'

export function DeviceBackup() {
  const [status, setStatus] = useState('')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator)
      void navigator.serviceWorker.ready.then(() => setReady(true))
  }, [])
  function download() {
    const snapshot = snapshotBrowserData()
    delete snapshot.data['bobby-bulk-workouts-backup']
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot)], { type: 'application/json' }))
    link.download = 'Bobby-Bulk-' + new Date().toISOString().slice(0, 10) + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  }
  async function restore(file: File) {
    try {
      const backup = readBackup(await file.text())
      const count = JSON.parse(backup.data['bobby-bulk-workouts']!).length
      if (!confirm('Replace all Bobby data on this device with the backup (' + count + ' workouts)? Export your current data first to keep a copy.')) return
      replaceWithBackup(backup)
      location.reload()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Unable to read backup.')
    }
  }
  return <details className="device-backup">
    <summary>Device &amp; backups</summary>
    <p>{ready && 'Ready offline. '}Workouts stay on this device. Save a private copy before switching devices or clearing site data.</p>
    <button className="secondary-button" onClick={download}>Export backup</button>
    {import.meta.env.PROD && <label className="secondary-button">Restore backup
      <input className="sr-only" type="file" accept=".json,application/json" onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void restore(file)
      }}/>
    </label>}
    <span role="status">{status}</span>
  </details>
}

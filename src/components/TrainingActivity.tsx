import { useState } from 'react'
import { parseHevy } from '../domain/hevy'
import { importHistory } from '../domain/storage'
import type { Workout } from '../domain/models'

export function TrainingActivity({ workouts, asOf, days = 7 }: { workouts: Workout[], asOf: string, days?: number }) {
  const end = Date.parse(asOf)
  const buckets = Array.from({ length: days }, (_, i) => {
    const date = new Date(end - (days - 1 - i) * 86400000).toISOString().slice(0, 10)
    const entries = workouts.filter(w => w.date === date && w.status !== 'in-progress')
    return { date, sessions: entries.length, sets: entries.flatMap(w => w.sets).filter(s => s.setType === 'working').length }
  })
  const max = Math.max(1, ...buckets.map(b => b.sets))
  const total = buckets.reduce((n, day) => n + day.sets, 0)
  const count = buckets.reduce((n, day) => n + day.sessions, 0)
  const [focus, setFocus] = useState('')
  const active = buckets.find(d => d.date === focus)
  return <div className="training-activity">
    <div className="activity-caption"><strong>{total} working sets</strong> · {count} {count === 1 ? 'session' : 'sessions'}</div>
    <div className="training-days" onMouseLeave={() => setFocus('')}>
      {buckets.map((b, i) => {
        const label = new Date(b.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })
        return <button type="button" key={b.date} aria-label={b.date + ', ' + b.sets + ' working sets'}
          onMouseEnter={() => setFocus(b.date)} onFocus={() => setFocus(b.date)} onClick={() => setFocus(b.date)} onBlur={() => setFocus('')}>
          <i style={{ height: 4 + 44 * b.sets / max }} className={b.sets ? 'trained' : ''}/>
          <span>{days === 7 ? label : i % 7 === 0 ? b.date.slice(5).replace('-', '/') : ''}</span>
        </button>
      })}
    </div>
    <small aria-live="polite">{active ? active.date + ' · ' + active.sets + ' working sets' : 'Daily working sets · Last ' + days + ' days'}</small>
  </div>
}

export function HevyImport({ onImport }: { onImport: (data: ReturnType<typeof importHistory>) => void }) {
  const [message, setMessage] = useState('')
  async function read(file: File) {
    try {
      const incoming = parseHevy(await file.text())
      if (!window.confirm('Merge ' + incoming.workouts.length + ' workouts and ' + incoming.plans.length + ' routines? Existing Hevy IDs will be skipped.')) return
      const merged = importHistory(incoming)
      onImport(merged)
      setMessage('Import complete. Your log now has ' + merged.workouts.length + ' sessions.')
    } catch {
      setMessage('Could not import. Check the Hevy JSON file and available browser storage.')
    }
  }
  return <div className="hevy-import">
    <label className="secondary-button">Import Hevy JSON<input className="sr-only" type="file" accept=".json" onChange={event => {
      const file = event.target.files?.[0]
      if (file) void read(file)
      event.target.value = ''
    }}/></label>
    <span role="status">{message}</span>
  </div>
}

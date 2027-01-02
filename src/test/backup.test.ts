import { expect, it } from 'vitest'
import { readBackup } from '../domain/backup'

it('transfers both readable and serialized Bobby data without importing unrelated keys', () => {
  const workouts = [{ id: 'abc', date: '2026-01-01', sets: [] }]
  for (const history of [workouts, JSON.stringify(workouts)]) {
    const result = readBackup(JSON.stringify({ version: 1, data: {
      'bobby-bulk-workouts': history, 'bobby-bulk-splits': [{ id: 'split' }], other: 'ignored',
    } }))
    expect(result.data['bobby-bulk-workouts-backup']).toBe(JSON.stringify(workouts))
    expect(result.data['bobby-bulk-splits']).toBe('[{"id":"split"}]')
    expect(result.data).not.toHaveProperty('other')
  }
})

it('rejects unrelated exports and invalid history', () => {
  expect(() => readBackup('{"workouts":[]}')).toThrow()
  expect(() => readBackup('{"version":1,"data":{"bobby-bulk-workouts":[{}]}}')).toThrow()
})

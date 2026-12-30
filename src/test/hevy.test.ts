import { expect, it, vi } from 'vitest'
import { parseHevy } from '../domain/hevy'
import { importHistory, loadWorkouts, persistWorkouts } from '../domain/storage'

const exercise = { title: 'Bench Press (Barbell)', sets: [{ reps: 8, weight_kg: 50, type: 'normal' }] }
const sample = JSON.stringify({
  workouts: [{ id: 'one', title: 'Push', start_time: '2025-02-02T01:00:00Z', end_time: '2025-02-02T02:00:00Z',
    exercises: [exercise, { title: 'Unknown hold', sets: [{ duration_seconds: 30 }] },
      { title: 'Pull Up (Assisted)', sets: [{ reps: 4, weight_kg: 10, type: 'warmup' }] }] }],
  routines: [{ id: 'template', title: 'A', exercises: [exercise] }],
})

it('preserves dates, units, holds, assistance, and routine targets', () => {
  const { workouts: [session], plans } = parseHevy(sample, 'America/Los_Angeles')
  expect(session.date).toBe('2025-02-01')
  expect(session.sets[0]).toMatchObject({ weight: 110.2, exerciseId: 'barbell-bench-press' })
  expect(session.sets[1]).toMatchObject({ setDurationSeconds: 30, reps: 0, exerciseId: 'hevy:Unknown hold' })
  expect(session.sets[2]).toMatchObject({ loadType: 'assisted', setType: 'warm-up' })
  expect(plans[0].plannedExercises?.[0].repRange).toEqual({ min: 8, max: 8 })
})

it('skips duplicate IDs without reverting local edits', () => {
  const store = new Map<string,string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string,v: string) => store.set(k,v) })
  try {
    const imported = parseHevy(sample)
    const { workouts } = importHistory(imported)
    persistWorkouts([{ ...workouts[0], title: 'Edited' }])
    expect(importHistory(imported).plans).toHaveLength(1)
    expect(loadWorkouts().map(w => w.title)).toEqual(['Edited'])
  } finally { vi.unstubAllGlobals() }
})

it('rejects malformed input before writing anything', () => {
  expect(() => parseHevy('{"workouts":[{}]}')).toThrow()
})

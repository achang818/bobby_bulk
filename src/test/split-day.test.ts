import { normalizeWorkoutSession } from '../domain/workout-session'
import { describe, expect, it } from 'vitest'
import { exercises } from '../domain/exercises'
import { defaultPreferences } from '../domain/preferences'
import { generateRecommendedWorkout } from '../domain/recommended-workout'
import { resolveRotation, splitDay, splitFocus } from '../domain/split-day'
import type { Workout, WorkoutTemplate } from '../domain/models'
import { parseHevy } from '../domain/hevy'

const upper: WorkoutTemplate = { id: 'upper', name: 'Upper', focus: 'Pull', description: '', exerciseIds: ['lat-pulldown', 'dumbbell-curl'] }
const full = { ...upper, id: 'full', name: 'Full', exerciseIds: ['barbell-back-squat', 'lat-pulldown'] }
const plans = [upper, full]
const asOf = '2026-09-03'
const context = { gymId: 'home', unavailableEquipment: [] }
function completed(workoutId: string, date = asOf): Workout {
  return { id: workoutId, workoutId, date, title: 'Session', status: 'completed',
    sets: [{ id: 'set1', exerciseId: 'lat-pulldown', setType: 'working', weight: 100, reps: 8 }] }
}

describe('Today split selection', () => {
  it('defaults to following the first saved day and falls back to freestyle without plans', () => {
    expect(splitDay(plans, [], asOf, context)).toMatchObject({ day: upper, next: full, mode: 'follow' })
    expect(splitDay([], [], asOf, context).mode).toBe('freestyle')
  })
  it('advances on completed saved and guided sessions only and wraps around', () => {
    const history = [completed('upper', '2026-09-01'), completed('recommended-workout'), completed('full', '2026-09-04'),
      { ...completed('full'), status: 'in-progress' as const }]
    expect(splitDay(plans, history, asOf, context).day).toEqual(full)
    expect(splitDay(plans, [...history, completed('split:full')], asOf, context).day).toEqual(upper)
  })
  it('honors overrides, saved order, deselection and deletions', () => {
    const saved = { id: 'split', name: 'Split', workoutIds: ['full', 'gone', 'upper'] }
    expect(resolveRotation(plans, saved)).toEqual([full, upper])
    expect(resolveRotation(plans, { ...saved, workoutIds: [] })).toEqual([])
    expect(splitDay(plans, [], asOf, { ...context, splitDayId: 'full' }).day).toBe(full)
    expect(splitDay([upper], [], asOf, { ...context, splitDayId: 'gone' }).next).toBeUndefined()
  })
  it('limits generated choices to the day and saves volume for overlapping muscles', () => {
    const focus = splitFocus(upper, full, exercises)
    const result = generateRecommendedWorkout({ ...focus, asOf, history: [], preferences: { ...defaultPreferences, priorities: ['Lats'] },
      todaysContext: { ...context, recommendedVolume: 'standard' } })
    expect(focus.sharedMuscles).toContain('Lats')
    expect(result.workout.exerciseIds.length).toBeGreaterThan(0)
    expect(focus.exercises.some(e => e.id === 'standing-calf-raise')).toBe(false)
    const shared = result.workout.plannedExercises!.filter(s => exercises.find(e => e.id === s.exerciseId)?.primaryMuscles.includes('Lats'))
    expect(shared.length).toBeGreaterThan(0)
    expect(shared.every(s => s.sets <= 2)).toBe(true)
  })
  it('uses Hevy routine IDs instead of guessing from generic titles', () => {
    const data = parseHevy(JSON.stringify({ workouts: [{ id: 'a', title: 'Morning', routine_id: 'r1',
      start_time: '2026-08-12T10:00:00Z', end_time: '2026-08-12T11:00:00Z',
      exercises: [{ title: 'Pull Up', sets: [{ reps: 6, type: 'normal' }] }] }] }))
    expect(splitDay([{ ...upper, id: 'hevy-r1' }, full], data.workouts, asOf, context).day).toBe(full)
  })
})

describe('Hevy rotation matching without routine metadata', () => {
  const pull = { ...upper, exerciseIds: ['incline-db-bench', 'db-lateral-raise', 'cable-row', 'lat-pulldown', 'dumbbell-curl'] }
  const lower = { ...full, exerciseIds: ['incline-db-bench', 'db-lateral-raise', 'barbell-back-squat', 'leg-extension', 'leg-press'] }
  const rotation = [pull, lower]
  function imported(ids: string[]): Workout {
    return { ...completed('unused'), id: 'hevy-example', title: 'Evening session', workoutId: undefined,
      sets: ids.map((exerciseId, i) => ({ ...completed('sample').sets[0], id: String(i), exerciseId })) }
  }
  const log = imported(['incline-db-bench', 'db-lateral-raise', 'cable-row', 'pull-up', 'hevy:Preacher Curl (Barbell)', 'back-extension-machine'])
  const next = (workout: Workout) => splitDay(rotation, [workout], asOf, context)
  it('recognizes a renamed day with substitutions before and after reload', () => {
    for (const workout of [log, normalizeWorkoutSession(log)]) {
      expect(next(workout).previousDay).toBe(pull)
      expect(next(workout).day).toBe(lower)
    }
  })
  it('continues alternating across linked, imported and independent sessions', () => {
    const history = [completed('upper', '2026-09-01'), completed('full', '2026-09-02'), log]
    expect(splitDay(rotation, history, asOf, context).day).toBe(lower)
    expect(next({ ...log, id: 'freestyle' }).last).toBeUndefined()
  })
  it('ignores shared-only sessions, warm-ups and repeated sets of one exercise', () => {
    expect(next(imported(['incline-db-bench', 'db-lateral-raise'])).last).toBeUndefined()
    expect(next(imported(Array(10).fill('lat-pulldown'))).last).toBeUndefined()
    expect(next({ ...log, sets: log.sets.map(s => ({ ...s, setType: 'warm-up' })) }).last).toBeUndefined()
    expect(splitDay([pull, { ...pull, id: 'other' }], [log], asOf, context).last).toBeUndefined()
  })
  it('respects routine IDs, explicit corrections and exclusions across reloads', () => {
    expect(next({ ...log, workoutId: lower.id }).previousDay).toBe(lower)
    expect(next({ ...log, workoutId: 'unrelated-routine' }).last).toBeUndefined()
    expect(next(normalizeWorkoutSession({ ...log, rotationPlanId: lower.id })).previousDay).toBe(lower)
    expect(next(normalizeWorkoutSession({ ...log, rotationPlanId: null })).last).toBeUndefined()
  })
})

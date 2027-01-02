import { describe, expect, it } from 'vitest'
import { exercises } from '../domain/exercises'
import { defaultGym } from '../domain/gyms'
import { defaultPreferences } from '../domain/preferences'
import { generateRecommendedWorkout, skipRecommendedExercise } from '../domain/recommended-workout'
import { evaluateWorkout } from '../domain/workout-evaluator'
import { deadlift, generatedDay, schedule } from '../domain/workout-structure'
import type { UserPreferences, Workout } from '../domain/models'

const asOf = '2027-01-01'
const todaysContext = { gymId: defaultGym.id, availableEquipment: defaultGym.equipment, unavailableEquipment: [] }
const input = { exercises, preferences: defaultPreferences, history: [], asOf, todaysContext }
const preferences: UserPreferences = { ...defaultPreferences, setup: { experience: 'regular', days: 4, split: 'auto' } }
const completed: Workout = {
  id: 'one', date: asOf, title: 'Renamed', workoutId: 'generated:Upper Body', status: 'completed',
  sets: [{ id: 'one', exerciseId: 'lat-pulldown', setType: 'working', reps: 10, weight: 50 }],
}

describe('training setup and generated session structure', () => {
  it('starts a blank account with a balanced, executable session', () => {
    const { workout, starter } = generateRecommendedWorkout(input)
    expect(starter).toBe(true)
    expect(workout.focus).toBe('Full Body')
    expect(workout.exerciseIds).toEqual(['leg-press', 'dumbbell-bench-press', 'lat-pulldown', 'romanian-deadlift', 'db-lateral-raise', 'cable-crunch'])
    expect(workout.plannedExercises?.map(e => [e.sets, e.repRange.min, e.repRange.max])).toEqual([
      [2,8,12], [2,8,12], [2,8,12], [2,8,12], [2,10,15], [2,10,15],
    ])
    expect(evaluateWorkout(workout, exercises).findings.filter(f => f.severity === 'warning')).toEqual([])
  })

  it('keeps exclusions, equipment and time limits in force', () => {
    const { workout } = generateRecommendedWorkout({ ...input,
      preferences: { ...defaultPreferences, excludedExerciseIds: ['leg-press'] },
      todaysContext: { ...todaysContext, availableMinutes: 24, unavailableEquipment: ['benches','cables'] } })
    expect(workout.exerciseIds).toEqual(['goblet-squat', 'machine-chest-press', 'assisted-pull-up-machine'])
    expect(evaluateWorkout(workout, exercises).estimatedMinutes).toBeLessThanOrEqual(24)
  })

  it('advances an automatic rotation only for completed linked sessions', () => {
    expect(generatedDay(preferences, [{ ...completed, status: 'in-progress' }], asOf)).toBe('Upper Body')
    expect(generatedDay(preferences, [{ ...completed, workoutId: 'custom' }], asOf)).toBe('Upper Body')
    const next = generateRecommendedWorkout({ ...input, preferences, history: [completed] })
    expect(next.workout.id).toBe('generated:Lower Body')
    expect(next.workout.focus).toBe('Lower Body')
    expect(next.workout.exerciseIds).not.toContain('lat-pulldown')
    expect(schedule({ ...preferences.setup!, days: 5 })).toEqual(['Push', 'Pull', 'Legs'])
    expect(schedule({ ...preferences.setup!, split: 'full' })).toEqual(['Full Body'])
  })

  it('respects experience, preferences and explicit priorities without overriding split guidance', () => {
    const configured: UserPreferences = { ...preferences, goals: ['Get stronger'], priorities: ['Biceps'],
      setup: { experience: 'experienced', days: 3, split: 'full' } }
    const result = generateRecommendedWorkout({ ...input, preferences: configured })
    expect(result.workout.exerciseIds).toContain('barbell-back-squat')
    expect(result.targetMuscles).toContain('Biceps')
    const guided = generateRecommendedWorkout({ ...input, preferences: configured, splitExercises: ['lat-pulldown'],
      exercises: exercises.filter(e => e.id === 'lat-pulldown') })
    expect(guided.workout.id).toBe('recommended-workout')
    expect(guided.starter).toBe(false)
  })

  it('orders heavy pulls first and prevents overlapping deadlifts even after a swap', () => {
    const constrained = { ...input, exercises: exercises.filter(e => deadlift(e) || e.id === 'barbell-bench-press'),
      preferences: { ...defaultPreferences, goals: ['Get stronger'] } as UserPreferences }
    const first = generateRecommendedWorkout(constrained)
    expect(first.workout.exerciseIds).toHaveLength(2)
    expect(first.workout.exerciseIds[0]).toMatch(/deadlift$/)
    const swapped = skipRecommendedExercise(constrained, first, 'barbell-bench-press').recommendation
    expect(swapped.workout.exerciseIds.filter(id => id.endsWith('deadlift'))).toHaveLength(1)
    const saved = { ...first.workout, plannedExercises: undefined, exerciseIds: ['barbell-deadlift', 'sumo-deadlift'] }
    expect(evaluateWorkout(saved, exercises).findings.some(f => f.title === 'Overlapping deadlifts')).toBe(true)
    expect(saved.exerciseIds).toHaveLength(2)
  })
})

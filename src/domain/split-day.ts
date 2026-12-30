import type { Exercise, Split, TodaysContext, Workout, WorkoutTemplate } from './models'
import { compareWorkoutChronology, planExerciseIds } from './workout-session'
import { sameMuscle } from './muscle-priorities'

export const rotationId = 'today-rotation'

export function resolveRotation(plans: WorkoutTemplate[], saved?: Split) {
  const available = plans.filter(plan => planExerciseIds(plan).length)
  const ids = saved?.workoutIds ?? available.map(plan => plan.id)
  return ids.flatMap(id => available.find(plan => plan.id === id) ?? [])
}

export function splitDay(rotation: WorkoutTemplate[], history: Workout[], asOf: string, context: TodaysContext) {
  const last = history.filter(w => w.status !== 'in-progress' && w.date <= asOf && w.sets.length &&
    rotation.some(plan => plan.id === w.workoutId || 'split:' + plan.id === w.workoutId))
    .sort(compareWorkoutChronology).at(-1)
  const previous = rotation.findIndex(plan => plan.id === last?.workoutId || 'split:' + plan.id === last?.workoutId)
  const override = rotation.findIndex(plan => plan.id === context.splitDayId)
  const index = override >= 0 ? override : (previous + 1) % Math.max(1, rotation.length)
  const day = rotation[index]
  const next = rotation.length > 1 ? rotation[(index + 1) % rotation.length] : undefined
  const mode = !day || context.workoutMode === 'freestyle' ? 'freestyle'
    : context.workoutMode === 'guided' ? 'guided' : 'follow'
  return { day, next, mode, index } as const
}

export function splitFocus(day: WorkoutTemplate, next: WorkoutTemplate | undefined, catalog: Exercise[]) {
  const muscles = (plan: WorkoutTemplate) => {
    const ids = new Set(planExerciseIds(plan))
    return catalog.filter(e => ids.has(e.id)).flatMap(e => e.primaryMuscles)
  }
  const today = muscles(day)
  const upcoming = next ? muscles(next) : []
  const matches = (m: string) => today.some(target => sameMuscle(target, m))
  return {
    splitExercises: planExerciseIds(day),
    focusMuscles: [...new Set(today)],
    exercises: catalog.filter(e => e.primaryMuscles.length && e.primaryMuscles.every(matches)),
    sharedMuscles: [...new Set(upcoming.filter(matches))],
  }
}

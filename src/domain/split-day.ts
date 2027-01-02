import type { Exercise, Split, TodaysContext, Workout, WorkoutTemplate } from './models'
import { compareWorkoutChronology, planExerciseIds } from './workout-session'
import { exercises } from './exercises'
import { sameMuscle } from './muscle-priorities'

export const rotationId = 'today-rotation'

export function resolveRotation(plans: WorkoutTemplate[], saved?: Split) {
  const available = plans.filter(plan => planExerciseIds(plan).length)
  const ids = saved?.workoutIds ?? available.map(plan => plan.id)
  return ids.flatMap(id => available.find(plan => plan.id === id) ?? [])
}

const catalog = new Map(exercises.map(exercise => [exercise.id, exercise]))

// Only rotation matching treats comparable movements as substitutes. Load
// history stays with the original exercise, including archive-only variants.
function movement(id: string) {
  const exercise = catalog.get(id === 'hevy:Preacher Curl (Barbell)' ? 'preacher-curl' : id)
  return exercise ? [exercise.movementPattern, exercise.primaryAction, ...exercise.primaryMuscles].join('|') : id
}

function inferDay(rotation: WorkoutTemplate[], workout: Workout) {
  const performed = new Set(workout.sets.filter(s => s.setType === 'working' && s.reps > 0).map(s => s.exerciseId))
  if (performed.size < 2) return undefined
  const scores = rotation.map(plan => {
    const planned = new Set(planExerciseIds(plan))
    const remaining = new Set(performed)
    let points = 0
    // Exact matches get first choice. A logged exercise can fill only one slot.
    for (const id of planned) {
      if (remaining.delete(id)) {
        planned.delete(id)
        points++
      }
    }
    const size = planned.size + points
    for (const id of planned) {
      const substitute = [...remaining].find(other => movement(other) === movement(id))
      if (substitute && remaining.delete(substitute)) points += 0.75
    }
    return { plan, points, score: 2 * points / (size + performed.size) }
  }).sort((a, b) => b.score - a.score)
  const [best, runnerUp] = scores
  if (!best || best.points < 2 || best.score < 0.6) return undefined
  if (runnerUp && (best.score - runnerUp.score < 0.15 || best.points <= runnerUp.points)) return undefined
  return best.plan
}

export function matchedDay(rotation: WorkoutTemplate[], workout: Workout) {
  if (workout.id.startsWith('hevy-') && workout.rotationPlanId !== undefined)
    return rotation.find(plan => plan.id === workout.rotationPlanId)
  const linked = rotation.find(plan => plan.id === workout.workoutId || 'split:' + plan.id === workout.workoutId)
  if (linked || !workout.id.startsWith('hevy-')) return linked
  // Normalizing a previously unlinked session assigns this synthetic ID.
  if (workout.workoutId && workout.workoutId !== 'legacy-' + workout.id) return undefined
  return inferDay(rotation, workout)
}

export function splitDay(rotation: WorkoutTemplate[], history: Workout[], asOf: string, context: TodaysContext) {
  let previous = -1
  let last: Workout | undefined
  for (const workout of history.filter(w => w.status !== 'in-progress' && w.date <= asOf && w.sets.length)
    .sort(compareWorkoutChronology).reverse()) {
    if (!rotation.length) break
    const plan = matchedDay(rotation, workout)
    if (!plan) continue
    previous = rotation.indexOf(plan)
    last = workout
    break
  }
  const override = rotation.findIndex(plan => plan.id === context.splitDayId)
  const index = override >= 0 ? override : (previous + 1) % Math.max(1, rotation.length)
  const day = rotation[index]
  const next = rotation.length > 1 ? rotation[(index + 1) % rotation.length] : undefined
  const mode = !day || context.workoutMode === 'freestyle' ? 'freestyle'
    : context.workoutMode === 'guided' ? 'guided' : 'follow'
  return { day, next, mode, index, last, previousDay: rotation[previous] } as const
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

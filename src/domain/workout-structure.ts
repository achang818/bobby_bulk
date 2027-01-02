import type { Exercise, UserPreferences, Workout } from './models'
import { compareWorkoutChronology } from './workout-session'

const days = {
  full: ['Full Body'],
  'upper-lower': ['Upper Body', 'Lower Body'],
  'push-pull-legs': ['Push', 'Pull', 'Legs'],
} as const
export type Day = typeof days[keyof typeof days][number]

export function schedule(setup: NonNullable<UserPreferences['setup']>) {
  const split = setup.split === 'auto' ? (setup.days <= 3 ? 'full' : setup.days === 4 ? 'upper-lower' : 'push-pull-legs') : setup.split
  return days[split]
}

export function generatedDay(preferences: UserPreferences, history: Workout[], asOf: string): Day | undefined {
  if (!preferences.setup) return undefined
  const names: readonly Day[] = schedule(preferences.setup)
  const last = history.filter(w => w.status === 'completed' && w.date <= asOf && w.sets.length &&
    names.some(name => w.workoutId === 'generated:' + name)).sort(compareWorkoutChronology).at(-1)
  return names[(names.findIndex(name => last?.workoutId === 'generated:' + name) + 1) % names.length]
}

function region(exercise: Exercise) {
  if (exercise.primaryMuscles.includes('Abs')) return 'core'
  if (exercise.primaryMuscles.some(m => ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Adductors'].includes(m))) return 'legs'
  if (exercise.primaryMuscles.some(m => ['Chest', 'Upper chest', 'Triceps', 'Side delts', 'Front delts'].includes(m))) return 'push'
  return 'pull'
}

export function fitsDay(exercise: Exercise, day: Day) {
  const group = region(exercise)
  if (day === 'Full Body' || group === 'core') return true
  if (day === 'Upper Body') return group !== 'legs'
  if (day === 'Lower Body') return group === 'legs'
  return group === day.toLowerCase()
}

export function sessionTitle(exercises: Exercise[]) {
  const groups = new Set(exercises.map(region))
  if (!groups.size) return 'No exercises available'
  if (groups.has('legs')) return groups.has('push') || groups.has('pull') ? 'Full Body' : 'Lower Body'
  if (groups.has('push') && groups.has('pull')) return 'Upper Body'
  return groups.has('push') ? 'Push' : groups.has('pull') ? 'Pull' : 'Core'
}

export function deadlift(exercise: Exercise) {
  return exercise.movementPattern === 'hip-hinge' && exercise.id.endsWith('deadlift')
}

export function executionOrder(exercise: Exercise) {
  if (exercise.type === 'isolation') return 3
  if (exercise.movementPattern === 'carry') return 4
  if (deadlift(exercise) && exercise.repRange.max <= 8) return 0
  return 1
}

// Each slot has fallback options for equipment, exclusions and recovery.
// Missing slots are skipped, never filled by repeating the same lift.
const knee = ['leg-press', 'goblet-squat', 'barbell-back-squat', 'dumbbell-lunge', 'leg-extension']
const press = ['dumbbell-bench-press', 'machine-chest-press', 'incline-db-bench', 'barbell-bench-press', 'push-up']
const vertical = ['lat-pulldown', 'assisted-pull-up-machine', 'pull-up', 'chin-up']
const row = ['cable-row', 'single-arm-db-row', 'chest-supported-row', 'barbell-row']
const hinge = ['romanian-deadlift', 'cable-pull-through', 'seated-leg-curl', 'lying-leg-curl']
const side = ['db-lateral-raise', 'cable-lateral-raise']
const core = ['cable-crunch', 'crunch-machine', 'decline-crunch', 'sit-up']
const curl = ['dumbbell-curl', 'cable-curl', 'hammer-curl']
const triceps = ['triceps-pushdown', 'overhead-triceps-extension', 'machine-triceps-press']
const lower = [knee, hinge, ['hip-thrust', 'hip-abduction-machine'], ['standing-calf-raise', 'seated-calf-raise'], core]
export const layouts: Record<Day, string[][]> = {
  'Full Body': [knee, press, [...vertical, ...row], hinge, side, core],
  'Upper Body': [press, vertical, row, side, curl, triceps],
  'Lower Body': lower,
  Push: [press, ['machine-shoulder-press', 'dumbbell-shoulder-press'], ['low-to-high-cable-fly', 'pec-deck'], side, triceps, core],
  Pull: [vertical, row, ['reverse-pec-deck', 'rear-delt-fly'], curl, core],
  Legs: lower,
}

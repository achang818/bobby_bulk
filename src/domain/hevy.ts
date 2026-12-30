import { exercises } from './exercises'
import { createPlannedExercise } from './workout-session'
import { displayWeight } from './units'
import type { LoggedSet, Workout, WorkoutTemplate } from './models'

// Keep unsupported variants distinct in the archive. Never borrow another
// machine's load history for a movement with a similar name.
const aliases = new Map(Object.entries({
  'Back Extension (Machine)': 'back-extension-machine',
  'Bench Press (Barbell)': 'barbell-bench-press',
  'Bench Press (Dumbbell)': 'dumbbell-bench-press',
  'Bicep Curl (Dumbbell)': 'dumbbell-curl',
  'Butterfly (Pec Deck)': 'pec-deck',
  'Cable Crunch': 'cable-crunch',
  'Chest Press (Machine)': 'machine-chest-press',
  'Crunch (Machine)': 'crunch-machine',
  'Deadlift (Barbell)': 'barbell-deadlift',
  'Decline Crunch (Weighted)': 'decline-crunch',
  'Dumbbell Row': 'single-arm-db-row',
  'Front Raise (Dumbbell)': 'dumbbell-front-raise',
  'Hammer Curl (Dumbbell)': 'hammer-curl',
  'Hip Abduction (Machine)': 'hip-abduction-machine',
  'Hip Adduction (Machine)': 'hip-adduction-machine',
  'Incline Bench Press (Barbell)': 'incline-barbell-bench',
  'Incline Bench Press (Dumbbell)': 'incline-db-bench',
  'Lat Pulldown (Cable)': 'lat-pulldown',
  'Lateral Raise (Cable)': 'cable-lateral-raise',
  'Lateral Raise (Dumbbell)': 'db-lateral-raise',
  'Leg Extension (Machine)': 'leg-extension',
  'Leg Press (Machine)': 'leg-press',
  'Low Cable Fly Crossovers': 'low-to-high-cable-fly',
  'Plank': 'plank',
  'Preacher Curl (Machine)': 'preacher-curl',
  'Pull Up': 'pull-up',
  'Pull Up (Weighted)': 'pull-up',
  'Pull Up (Assisted)': 'assisted-pull-up-machine',
  'Push Up': 'push-up',
  'Rear Delt Reverse Fly (Cable)': 'rear-delt-fly',
  'Rear Delt Reverse Fly (Machine)': 'reverse-pec-deck',
  'Romanian Deadlift (Barbell)': 'romanian-deadlift',
  'Seated Cable Row - Bar Grip': 'cable-row',
  'Seated Leg Curl (Machine)': 'seated-leg-curl',
  'Seated Shoulder Press (Machine)': 'machine-shoulder-press',
  'Seated Triceps Press': 'machine-triceps-press',
  'Shoulder Press (Dumbbell)': 'dumbbell-shoulder-press',
  'Squat (Barbell)': 'barbell-back-squat',
  'Standing Calf Raise (Machine)': 'standing-calf-raise',
  'Triceps Dip': 'dips',
  'Triceps Dip (Assisted)': 'assisted-dips',
  'Triceps Extension (Dumbbell)': 'overhead-triceps-extension',
  'Triceps Pushdown': 'triceps-pushdown',
}))

interface Entry {
  title: string
  notes?: string
  superset_id?: number
  sets: { weight_kg?: number, reps?: number, type: string, duration_seconds?: number, rpe?: number }[]
}
interface Session {
  routine_id?: string
  id: string
  title: string
  description?: string
  start_time: string
  end_time: string
  exercises: Entry[]
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error('Invalid Hevy data')
}

function identify(entry: Entry) {
  check(typeof entry.title === 'string' && entry.title.trim() && Array.isArray(entry.sets))
  return aliases.get(entry.title) ?? exercises.find(e => e.name === entry.title)?.id ?? 'hevy:' + entry.title
}

export function movementName(id: string) {
  return exercises.find(e => e.id === id)?.name ?? id.replace(/^hevy:/, '')
}

export function parseHevy(json: string, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const data = JSON.parse(json) as { workouts: Session[], routines?: Session[] }
  check(Array.isArray(data.workouts) && Array.isArray(data.routines ?? []))
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  const workouts = data.workouts.map((w): Workout => {
    check(typeof w.id === 'string' && w.id && typeof w.title === 'string' && Array.isArray(w.exercises))
    const sets = w.exercises.flatMap((entry, i) => {
      const exerciseId = identify(entry)
      return entry.sets.map((s, j): LoggedSet => {
        check(Number.isFinite(s.weight_kg ?? 0) && Number.isInteger(s.reps ?? 0) && ((s.reps ?? 0) > 0 || (Number.isFinite(s.duration_seconds) && Number(s.duration_seconds) > 0)))
        const weight = displayWeight(Math.abs(s.weight_kg ?? 0), 'kg', 'lb')
        const body = ['pull-up','push-up','dips'].includes(exerciseId)
        return {
          id: 'hevy-' + w.id + '-' + i + '-' + j, exerciseId, weight, reps: s.reps ?? 0,
          setType: s.type === 'warmup' ? 'warm-up' : s.type === 'dropset' ? 'drop' : s.type === 'failure' ? 'failure' : 'working',
          loadType: entry.title.endsWith('(Assisted)') ? 'assisted' : body ? (weight ? 'weighted-bodyweight' : 'bodyweight') : 'external',
          rpe: Number.isFinite(s.rpe) ? s.rpe : undefined,
          setDurationSeconds: Number.isFinite(s.duration_seconds) ? s.duration_seconds : undefined,
          notes: typeof entry.notes === 'string' && j === 0 ? entry.notes : undefined,
        }
      })
    })
    return { id: 'hevy-' + w.id, workoutId: typeof w.routine_id === 'string' ? 'hevy-' + w.routine_id : undefined, title: w.title, status: 'completed', unit: 'lb', sets,
      date: date.format(new Date(w.start_time)), startedAt: new Date(w.start_time).toISOString(),
      completedAt: new Date(w.end_time).toISOString(), notes: typeof w.description === 'string' ? w.description : undefined }
  })
  const plans = (data.routines ?? []).map((r): WorkoutTemplate => {
    check(typeof r.id === 'string' && r.id && typeof r.title === 'string' && r.exercises.length)
    const plannedExercises = r.exercises.map((entry, order) => {
      const id = identify(entry)
      const exercise = exercises.find(e => e.id === id)
      check(exercise && entry.sets.length)
      const reps = entry.sets.map(s => Number(s.reps)).filter(n => Number.isInteger(n) && n > 0)
      const planned = createPlannedExercise(id, order, exercise)
      return { ...planned, sets: entry.sets.length, groupId: entry.superset_id == null ? undefined : String(entry.superset_id),
        repRange: reps.length ? { min: Math.min(...reps), max: Math.max(...reps) } : planned.repRange,
        notes: [entry.title, typeof entry.notes === 'string' && entry.notes].filter(Boolean).join(' · ') }
    })
    return { id: 'hevy-' + r.id, name: r.title, description: 'Imported from Hevy', focus: r.title,
      plannedExercises, exerciseIds: plannedExercises.map(e => e.exerciseId), planningAuthority: 'user-plan' }
  })
  check(workouts.length || plans.length)
  return { workouts, plans }
}

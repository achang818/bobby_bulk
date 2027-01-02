import { deriveTrainingState } from '../domain/training-state'
import { describe, expect, it } from 'vitest'
import { addSessionExercise, reorderSession, switchSessionExercise, validSessionDate } from '../domain/session-editing'
import { createWorkoutSession, normalizeWorkoutSession, sessionExercises } from '../domain/workout-session'
import { exercises } from '../domain/exercises'
import { analyzeWorkoutSession } from '../domain/workout-analysis'

const original = exercises.find((exercise) => exercise.id === 'lat-pulldown')!
const replacement = exercises.find((exercise) => exercise.id === 'cable-row')!
const empty = () => createWorkoutSession({ id: 'empty-workout', name: 'Empty workout', description: '', focus: '', plannedExercises: [], exerciseIds: [] }, [], 'lb')

describe('explicit session editing', () => {
  it('starts and reloads truly empty, then adds exactly the selected exercise', () => {
    const session = normalizeWorkoutSession(JSON.parse(JSON.stringify(empty())))
    expect(sessionExercises(session)).toEqual([])
    expect(session.sets).toEqual([])
    const added = addSessionExercise(session, original)
    expect(sessionExercises(added).map((slot) => slot.exerciseId)).toEqual([original.id])
    expect(addSessionExercise(added, original)).toBe(added)
    expect(added.plannedExercises).toEqual([])
  })
  it('switches remaining work without changing starting targets or already logged sets', () => {
    const session = addSessionExercise(empty(), original)
    session.sets = [{ id: 'set', exerciseId: original.id, setType: 'working', reps: 10, weight: 50 }]
    const snapshot = structuredClone(session)
    const switched = switchSessionExercise(session, original.id, replacement)
    expect(session).toEqual(snapshot)
    expect(switched.sets).toEqual(session.sets)
    expect(sessionExercises(switched)).toMatchObject([{ exerciseId: replacement.id, sets: original.defaultSets - 1 }])
    expect(switched.plannedExercises).toEqual(session.plannedExercises)
    expect(switched.prescriptionChanges?.[0].source).toBe('user-substitution')
    expect(sessionExercises(normalizeWorkoutSession(JSON.parse(JSON.stringify(switched))))).toEqual(sessionExercises(switched))
  })
  it('gives a replacement its own load guidance, preserving it across reload', () => {
    const session = addSessionExercise(empty(), original)
    const history = [{ ...session, id: 'prior', date: '2026-09-18', status: 'completed' as const, sets: [{ id: 'row-set', exerciseId: replacement.id, setType: 'working' as const, weight: 80, reps: replacement.repRange.min }] }]
    const trainingState = deriveTrainingState(exercises, history, '2026-09-20', 'lb')
    const changed = switchSessionExercise(session, original.id, replacement, trainingState)
    expect(sessionExercises(changed)[0].loadRecommendation).toMatchObject({ kind: 'target', weight: 80, unit: 'lb' })
    expect(sessionExercises(normalizeWorkoutSession(JSON.parse(JSON.stringify(changed))))[0].loadRecommendation).toEqual(sessionExercises(changed)[0].loadRecommendation)
    const unknown = switchSessionExercise(session, original.id, replacement)
    expect(sessionExercises(unknown)[0].loadRecommendation).toMatchObject({ kind: 'choose-load', unit: 'lb' })
  })
  it('supports switching back without duplicate slots', () => {
    const first = addSessionExercise(empty(), original)
    const switched = switchSessionExercise(first, original.id, replacement)
    const back = switchSessionExercise(switched, replacement.id, original)
    expect(sessionExercises(back).map((slot) => slot.exerciseId)).toEqual([original.id])
    expect(sessionExercises(addSessionExercise(switched, original))).toHaveLength(1)
  })
  it('preserves switch provenance and reports actual completion', () => {
    const session = switchSessionExercise(addSessionExercise(empty(), original), original.id, replacement)
    session.status = 'completed'; session.date = '2026-09-19'
    session.sets = Array.from({ length: original.defaultSets }, (_, index) => ({ id: String(index), exerciseId: replacement.id, setType: 'working', weight: 50, reps: 10 }))
    expect(analyzeWorkoutSession(session, [], exercises)?.recommendationOutcomes[0].status).toBe('executed')
  })
  it('accepts real historical dates and rejects blank, invalid and future dates', () => {
    expect(validSessionDate('2026-09-19', '2026-09-20')).toBe(true)
    expect(validSessionDate('2024-02-29', '2026-09-20')).toBe(true)
    for (const value of ['', '2026-02-30', '2026-09-21', 'nonsense']) expect(validSessionDate(value, '2026-09-20')).toBe(false)
  })
})

describe('logger order', () => {
  const ids = (session: ReturnType<typeof empty>) => sessionExercises(session).map(slot => slot.exerciseId)
  const starter = () => createWorkoutSession({ id: 'test', name: 'Test', focus: '', description: '', exerciseIds: [original.id, 'leg-press'] })

  it('moves added and planned exercises without rewriting the initial plan, even across switches and reload', () => {
    const first = addSessionExercise(starter(), exercises.find(e => e.id === 'push-up')!)
    const snapshot = structuredClone(first)
    const moved = reorderSession(first, { index: 2, step: -1 })
    const swapped = switchSessionExercise(moved, original.id, replacement)
    const edited = reorderSession(swapped, { index: 0, step: 1 })
    const restored = normalizeWorkoutSession(JSON.parse(JSON.stringify(edited)))
    expect(ids(restored)).toEqual(['push-up', replacement.id, 'leg-press'])
    expect(sessionExercises(restored).map(slot => slot.order)).toEqual([0, 1, 2])
    expect(ids(addSessionExercise(restored, exercises.find(e => e.id === 'sit-up')!))).toEqual([...ids(restored), 'sit-up'])
    expect(restored.plannedExercises).toEqual(first.plannedExercises)
    expect(first).toEqual(snapshot)
  })

  it('uses first-set order only on request, keeping unstarted movements stable', () => {
    const session = addSessionExercise(addSessionExercise(starter(), replacement), exercises.find(e => e.id === 'sit-up')!)
    session.sets = [replacement.id, original.id, replacement.id].map((exerciseId, i) => ({
      exerciseId, id: String(i), setType: 'working', weight: 70, reps: 8,
    }))
    const before = structuredClone(session)
    const sorted = reorderSession(session, 'logged')
    expect(ids(sorted)).toEqual([replacement.id, original.id, 'leg-press', 'sit-up'])
    expect(sorted.sets).toEqual(before.sets)
    expect(session).toEqual(before)
    expect(ids(session)).toEqual([original.id, 'leg-press', replacement.id, 'sit-up'])
  })

  it('ignores moves past either end and recovers missing or duplicated slots', () => {
    const session = starter()
    expect(reorderSession(session, { index: 0, step: -1 })).toBe(session)
    expect(reorderSession(session, { index: 1, step: 1 })).toBe(session)
    expect(ids({ ...session, exerciseOrder: [1, 1, -1, 7] })).toEqual(['leg-press', original.id])
  })
})

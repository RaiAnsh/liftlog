import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createBackup, parseBackup, restoreBackup } from '../backup/backup'
import { LiftLogDB } from '../db/db'
import { getSettings } from '../db/settings'
import { endLockIn, startLockIn, toggleMark } from './lockinStore'
import { buildExercise } from '../db/exercises'
import type { Exercise, LockIn, Workout, WorkoutSet } from '../types'
import { addKey, dateKey, daysBetween, loggedDays, lockInState, tipFor, TIPS, type Logged } from './lockin'

const none = (): Logged => ({ gym: new Set(), cardio: new Set() })
const at = (m: number, d: number, h = 12) => new Date(2026, m - 1, d, h).getTime()
const plan = (marks: LockIn['marks'] = {}): LockIn => ({ start: '2026-12-10', length: 90, marks })

describe('lock-in dates', () => {
  it('uses local calendar days, including late at night and across DST and new year', () => {
    expect(dateKey(at(12, 10, 23))).toBe('2026-12-10')
    expect(addKey('2026-12-31', 1)).toBe('2027-01-01')
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2)
    expect(addKey('2026-12-10', 89)).toBe('2027-03-09')
  })
})

describe('lock-in rule', () => {
  it('counts a day with any one of gym, cardio or deficit', () => {
    const logged = { gym: new Set(['2026-12-10']), cardio: new Set(['2026-12-11']) }
    const s = lockInState(plan({ '2026-12-12': { deficit: true } }), logged, at(12, 13))
    expect(s.dayNumber).toBe(4)
    expect(s.days.slice(0, 5).map((d) => d.status)).toEqual(['hit', 'hit', 'hit', 'today', 'future'])
    expect(s.streak).toBe(3)
    expect(s.lockBackIn).toBe(false)
  })

  it('misses a day with none of the three and asks you to lock back in the next day', () => {
    const s = lockInState(plan({ '2026-12-10': { gym: true } }), none(), at(12, 12))
    expect(s.days[1].status).toBe('missed')
    expect(s.lockBackIn).toBe(true)
    expect(s.streak).toBe(0)
    expect(s.missed).toBe(1)
    const after = lockInState(plan({ '2026-12-10': { gym: true }, '2026-12-12': { cardio: true } }), none(), at(12, 12))
    expect(after.streak).toBe(1)
  })

  it('handles before the start and after day 90', () => {
    const before = lockInState(plan(), none(), at(12, 8))
    expect(before.dayNumber).toBe(-1)
    expect(before.today).toBeNull()
    expect(before.missed).toBe(0)
    const over = lockInState(plan(), none(), new Date(2027, 2, 20, 12).getTime())
    expect(over.dayNumber).toBeGreaterThan(90)
    expect(over.today).toBeNull()
    expect(over.missed).toBe(90)
    expect(over.lockBackIn).toBe(false)
  })

  it('reads lifting and cardio from logged sets', () => {
    const lift = { ...buildExercise('Bench Press (Barbell)', 'lb'), id: 1 } as Exercise
    const run = { ...buildExercise('Treadmill', 'lb'), id: 2, cardio: true } as Exercise
    const w = (id: number, d: number): Workout => ({ id, routineId: null, name: 'W', startedAt: at(12, d), endedAt: null, notes: '', source: 'app' })
    const set = (workoutId: number, exerciseId: number, completed = true): WorkoutSet => ({ workoutId, exerciseId, order: 0, type: 'working', weightKg: 0, reps: 0, rpe: null, distance: 0, seconds: 600, notes: '', completed })
    const l = loggedDays({ workouts: [w(1, 10), w(2, 11), w(3, 12)], sets: [set(1, 1), set(2, 2), set(3, 1, false)], exercises: new Map([[1, lift], [2, run]]) })
    expect([...l.gym]).toEqual(['2026-12-10'])
    expect([...l.cardio]).toEqual(['2026-12-11'])
  })

  it('has a tip for every day', () => {
    expect(tipFor(1)).toBe(TIPS[0])
    for (let n = -2; n <= 90; n++) expect(tipFor(n)).toBeTruthy()
  })
})

describe('lock-in saving', () => {
  it('keeps both ticks from two quick taps, and survives a backup round trip', async () => {
    const d = new LiftLogDB('lockin-test')
    await startLockIn('2026-12-10', d)
    await Promise.all([toggleMark('2026-12-10', 'cardio', d), toggleMark('2026-12-10', 'deficit', d)])
    expect((await getSettings(d)).lockIn?.marks['2026-12-10']).toEqual({ cardio: true, deficit: true })

    const copy = new LiftLogDB('lockin-restore')
    const parsed = parseBackup(JSON.stringify(await createBackup(d)))
    if (!parsed.ok) throw new Error('backup did not parse')
    await restoreBackup(parsed.file, copy)
    expect((await getSettings(copy)).lockIn).toEqual((await getSettings(d)).lockIn)

    await endLockIn(d)
    expect((await getSettings(d)).lockIn).toBeNull()
  })
})

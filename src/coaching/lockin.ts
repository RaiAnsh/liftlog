// The "lock in" challenge. Rule: a day counts if you trained, OR did cardio, OR ate in a deficit.
// Miss all three and the next day is a "lock back in" day: normal effort again, never punishment.
import { isCardio } from '../db/exercises'
import type { LockIn, LockInHabit } from '../types'
import type { History } from './types'

export const LOCK_IN_DAYS = 90
export const HABITS: LockInHabit[] = ['gym', 'cardio', 'deficit']

/** Local calendar date as "YYYY-MM-DD" (not toISOString, which would use UTC and flip days in the evening). */
export function dateKey(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const parts = (key: string) => key.split('-').map(Number) as [number, number, number]

/** The date `n` days after `key`, by calendar (unaffected by daylight saving). */
export function addKey(key: string, n: number): string {
  const [y, m, d] = parts(key)
  return dateKey(new Date(y, m - 1, d + n, 12).getTime())
}

/** Whole calendar days from `a` to `b`. */
export function daysBetween(a: string, b: string): number {
  const utc = (k: string) => { const [y, m, d] = parts(k); return Date.UTC(y, m - 1, d) }
  return Math.round((utc(b) - utc(a)) / 86_400_000)
}

export interface Logged { gym: Set<string>; cardio: Set<string> }

/** Which dates have lifting and which have cardio, from the workouts you logged. */
export function loggedDays(h: Pick<History, 'sets' | 'workouts' | 'exercises'>): Logged {
  const when = new Map(h.workouts.map((w) => [w.id!, dateKey(w.startedAt)]))
  const out: Logged = { gym: new Set(), cardio: new Set() }
  for (const s of h.sets) {
    const day = when.get(s.workoutId)
    const e = h.exercises.get(s.exerciseId)
    if (!day || !e || !s.completed) continue
    out[isCardio(e) ? 'cardio' : 'gym'].add(day)
  }
  return out
}

export type DayStatus = 'hit' | 'missed' | 'today' | 'future'
export interface LockInDay {
  /** 1-based */
  n: number
  key: string
  status: DayStatus
  done: Record<LockInHabit, boolean>
  /** came from a logged workout, so it can't be un-ticked here */
  auto: Record<LockInHabit, boolean>
}

export interface LockInState {
  days: LockInDay[]
  /** day number for today: below 1 before the start, above `length` once it's over */
  dayNumber: number
  today: LockInDay | null
  hit: number
  missed: number
  /** days in a row that counted, up to today (an unfinished today doesn't break it) */
  streak: number
  /** yesterday had none of the three */
  lockBackIn: boolean
}

export function lockInState(l: LockIn, logged: Logged, now: number): LockInState {
  const todayKey = dateKey(now)
  const dayNumber = daysBetween(l.start, todayKey) + 1
  const days: LockInDay[] = Array.from({ length: l.length }, (_, i) => {
    const key = addKey(l.start, i)
    const auto = { gym: logged.gym.has(key), cardio: logged.cardio.has(key), deficit: false }
    const m = l.marks[key] ?? {}
    const done = { gym: auto.gym || !!m.gym, cardio: auto.cardio || !!m.cardio, deficit: !!m.deficit }
    const any = HABITS.some((h) => done[h])
    const status: DayStatus = key > todayKey ? 'future' : any ? 'hit' : key === todayKey ? 'today' : 'missed'
    return { n: i + 1, key, status, done, auto }
  })
  let streak = 0
  for (let i = Math.min(dayNumber, l.length) - 1; i >= 0; i--) {
    if (days[i].status === 'hit') streak++
    else if (days[i].status !== 'today') break
  }
  return {
    days, dayNumber, streak,
    today: days[dayNumber - 1] ?? null,
    hit: days.filter((d) => d.status === 'hit').length,
    missed: days.filter((d) => d.status === 'missed').length,
    lockBackIn: days[dayNumber - 2]?.status === 'missed',
  }
}

export const TIPS = [
  'Weight loss mostly comes from the deficit. Training helps you keep muscle, so aim for both when you can.',
  'Lift heavy while cutting. Keeping your weights the same counts as winning.',
  'Get protein in every meal. Around 1.6 to 2.2 g per kg of body weight a day helps you keep muscle.',
  'Aim to lose about 0.5 to 1% of your body weight a week. Much faster usually costs muscle.',
  'Weigh yourself in the morning and watch the weekly average, not one day.',
  'Sleep 7 to 9 hours. Short sleep makes hunger worse and training harder.',
  'A brisk walk counts as cardio, and it is easy to recover from.',
  'Pick high-volume foods: vegetables, fruit, potatoes, lean meat, Greek yogurt.',
  'Drinks are easy calories to miss. Water, diet soda and black coffee are close to zero.',
  'Cooking oil, sauces and snacks add up fast. Count them.',
  'Pack your gym bag the night before.',
  'No time? 20 minutes of cardio still counts. Showing up keeps the habit.',
  'Do not skip meals to "save up". It often ends in overeating at night.',
  'One big meal does not ruin a cut. Just make the next one normal.',
  'Plan tomorrow today: what time you train and what you will eat.',
  'Take a progress photo once a week, same spot, same light.',
  'Keep a high-protein snack around for when you get hungry.',
  'Warm up before heavy sets, especially when you are eating less.',
  'Daily steps matter. Walk after meals when you can.',
  'Rest days from lifting are fine. Use them for easy cardio or just stay on your food.',
  'Feeling dizzy, wiped out or weak every session? Your deficit is too big. Eat a bit more.',
  'Put the sweets out of sight and the fruit in front.',
  'Eating out? Choose your meal before you get hungry, with a protein first.',
  'Motivation comes and goes. The check-in is the same either way.',
]

export const tipFor = (dayNumber: number) => TIPS[(Math.max(1, dayNumber) - 1) % TIPS.length]

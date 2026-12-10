import { db, type LiftLogDB } from '../db/db'
import { getSettings, setSetting } from '../db/settings'
import type { LockInHabit } from '../types'
import { dateKey, LOCK_IN_DAYS } from './lockin'

export const startLockIn = (start: string = dateKey(Date.now()), d: LiftLogDB = db) =>
  setSetting('lockIn', { start, length: LOCK_IN_DAYS, marks: {} }, d)

export const endLockIn = (d: LiftLogDB = db) => setSetting('lockIn', null, d)

/** Ticks or un-ticks one habit on one day. Read and write together so quick taps can't overwrite each other. */
export function toggleMark(day: string, habit: LockInHabit, d: LiftLogDB = db) {
  return d.transaction('rw', d.settings, async () => {
    const { lockIn } = await getSettings(d)
    if (!lockIn) return
    const cur = lockIn.marks[day] ?? {}
    await setSetting('lockIn', { ...lockIn, marks: { ...lockIn.marks, [day]: { ...cur, [habit]: !cur[habit] } } }, d)
  })
}

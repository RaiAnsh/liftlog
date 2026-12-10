import { useMemo, useState } from 'react'
import { dateKey, daysBetween, HABITS, loggedDays, lockInState, LOCK_IN_DAYS, tipFor, type LockInDay, type LockInState } from '../coaching/lockin'
import { endLockIn, startLockIn, toggleMark } from '../coaching/lockinStore'
import type { History } from '../coaching/types'
import { setSetting } from '../db/settings'
import type { LockInHabit, Settings } from '../types'
import Sheet from './Sheet'

const HABIT: Record<LockInHabit, { icon: string; label: string }> = {
  gym: { icon: '🏋️', label: 'Gym' },
  cardio: { icon: '🏃', label: 'Cardio' },
  deficit: { icon: '🥗', label: 'Deficit' },
}

const longDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

function Checks({ day }: { day: LockInDay }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {HABITS.map((h) => (
        <button
          key={h} aria-pressed={day.done[h]} disabled={day.auto[h]} onClick={() => toggleMark(day.key, h)}
          className={`press flex min-h-[72px] flex-col items-center justify-center rounded-2xl text-sm font-bold ${day.done[h] ? 'bg-good/20 text-good ring-2 ring-good' : 'bg-card2 text-mute'}`}
        >
          <span className="text-2xl" aria-hidden>{day.done[h] ? <span className="pop">✅</span> : HABIT[h].icon}</span>
          {HABIT[h].label}
          {day.auto[h] && <span className="text-[10px] font-semibold opacity-70">from your log</span>}
        </button>
      ))}
    </div>
  )
}

function StartSheet({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const [start, setStart] = useState(() => dateKey(Date.now()))
  const [cut, setCut] = useState(true)
  return (
    <Sheet title={`${LOCK_IN_DAYS}-day lock in`} onClose={onClose}>
      <p className="mb-3 text-sm text-mute">Every day, get at least one: <b className="text-fg">gym</b>, <b className="text-fg">cardio</b> or a <b className="text-fg">calorie deficit</b>. Miss all three and you lock back in the next day.</p>
      <label className="mb-3 flex items-center justify-between gap-3">
        <span className="font-semibold">Day 1</span>
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="rounded-xl bg-card2 px-3 py-2 text-fg" />
      </label>
      {settings.phase !== 'cut' && (
        <label className="mb-3 flex items-center justify-between gap-3">
          <span><b className="block">Switch coach to cutting</b><span className="text-sm text-mute">Holding your weights counts as progress.</span></span>
          <input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} className="h-6 w-6 accent-[rgb(var(--accent))]" />
        </label>
      )}
      <button
        className="btn btn-primary press w-full" disabled={!start}
        onClick={async () => { await startLockIn(start); if (cut && settings.phase !== 'cut') await setSetting('phase', 'cut'); onClose() }}
      >
        Lock in 🔒
      </button>
    </Sheet>
  )
}

function CalendarSheet({ s, onClose }: { s: LockInState; onClose: () => void }) {
  const [picked, setPicked] = useState<number | null>(s.today?.n ?? null)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const day = picked ? s.days[picked - 1] : null
  const look: Record<LockInDay['status'], string> = {
    hit: 'bg-good/25 text-good', missed: 'bg-red-500/20 text-red-500', today: 'bg-accent/15 text-accent', future: 'bg-card2 text-mute/60',
  }
  return (
    <Sheet title="Your lock in" onClose={onClose}>
      <p className="mb-2 text-center text-sm text-mute"><b className="text-good">{s.hit}</b> days hit · <b className="text-red-500">{s.missed}</b> missed · tap a day to fix it</p>
      <div className="grid grid-cols-10 gap-1">
        {s.days.map((d) => (
          <button
            key={d.key} disabled={d.status === 'future'} onClick={() => setPicked(d.n)}
            aria-label={`Day ${d.n}, ${d.status}`}
            className={`aspect-square rounded-lg text-xs font-bold ${look[d.status]} ${picked === d.n ? 'ring-2 ring-accent' : ''}`}
          >
            {d.n}
          </button>
        ))}
      </div>
      {day && (
        <div className="mt-3 space-y-2">
          <div className="label">Day {day.n} · {longDate(day.key)}</div>
          <Checks day={day} />
        </div>
      )}
      <button
        className="btn btn-danger press mt-4 w-full"
        onClick={async () => { if (!confirmEnd) return setConfirmEnd(true); await endLockIn(); onClose() }}
      >
        {confirmEnd ? 'Tap again to end it and clear your days' : 'End challenge'}
      </button>
    </Sheet>
  )
}

/** The daily check-in on the Workout tab. */
export default function LockInCard({ h, settings, now }: { h: History; settings: Settings; now: number }) {
  const [starting, setStarting] = useState(false)
  const [calendar, setCalendar] = useState(false)
  const l = settings.lockIn
  const logged = useMemo(() => loggedDays(h), [h])
  const s = l ? lockInState(l, logged, now) : null

  let body: React.ReactNode
  if (!l || !s) {
    body = (
      <button onClick={() => setStarting(true)} className="rise press card flex w-full items-center gap-3 text-left">
        <span className="text-3xl" aria-hidden>🔒</span>
        <span className="min-w-0 flex-1"><b className="block">{LOCK_IN_DAYS}-day lock in</b><span className="text-sm text-mute">Gym, cardio or deficit, every day. Track it as day 1/{LOCK_IN_DAYS}.</span></span>
      </button>
    )
  } else if (s.dayNumber < 1) {
    const wait = daysBetween(dateKey(now), l.start)
    body = (
      <section className="rise card space-y-2">
        <div className="text-2xl font-extrabold tracking-tight">🔒 Starts {wait === 1 ? 'tomorrow' : `in ${wait} days`}</div>
        <div className="text-sm text-mute">Day 1 is {longDate(l.start)}.</div>
        <button className="btn press w-full" onClick={() => startLockIn()}>Start today instead</button>
      </section>
    )
  } else if (!s.today) {
    body = (
      <section className="rise card space-y-2">
        <div className="text-2xl font-extrabold tracking-tight">🏁 {l.length} days done</div>
        <div className="text-sm text-mute">You hit <b className="text-fg">{s.hit}</b> of {l.length}. Enjoy the vacation.</div>
        <button className="btn press w-full" onClick={() => setCalendar(true)}>See all days</button>
      </section>
    )
  } else {
    const done = s.today.status === 'hit'
    body = (
      <section className="rise card space-y-3" aria-label="Lock in check-in">
        <button onClick={() => setCalendar(true)} className="press flex w-full items-end justify-between text-left">
          <span>
            <span className="label block">Lock in</span>
            <span className="text-3xl font-extrabold tracking-tight">Day {s.dayNumber}<span className="text-mute">/{l.length}</span></span>
          </span>
          <span className="text-right text-sm">
            <b className="block">🔥 {s.streak} day streak</b>
            <span className="font-semibold text-accent">All days</span>
          </span>
        </button>
        <div className="h-2 overflow-hidden rounded-full bg-card2">
          <div className="h-full rounded-full bg-accent" style={{ width: `${(s.dayNumber / l.length) * 100}%` }} />
        </div>
        {s.lockBackIn && !done && (
          <div className="rounded-xl border border-warn/40 p-3">
            <div className="font-bold text-warn">Lock back in today</div>
            <div className="text-sm">Yesterday got away. Train or do cardio and stay on your food. No double sessions or starving to make up for it.</div>
          </div>
        )}
        <Checks day={s.today} />
        <div className="text-sm font-semibold">{done ? '✅ Today counts. Keep it going.' : 'Get at least one before midnight.'}</div>
        <div className="rounded-xl bg-card2 p-3 text-sm"><b>Tip:</b> {tipFor(s.dayNumber)}</div>
      </section>
    )
  }

  return (
    <>
      {body}
      {starting && <StartSheet settings={settings} onClose={() => setStarting(false)} />}
      {calendar && s && <CalendarSheet s={s} onClose={() => setCalendar(false)} />}
    </>
  )
}

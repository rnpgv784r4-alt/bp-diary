import { useState } from 'react'
import Fold from './Fold.jsx'
import { CheckIcon, MinusIcon, PlusIcon } from './Icons.jsx'
import { btnPrimary } from './ui.js'
import { dayKey, fmtDayShort, keyToDate } from '../lib/dates.js'
import {
  EX_GOAL_MIN, EX_KINDS, EX_MAX, EX_MIN, EX_START, EX_STEP, addSession, clampMin, exerciseOf, exerciseStats, kindLabel,
  removeSession, weekOf, weekSummary,
} from '../lib/exercise.js'

/**
 * Exercise on Today (Lee, Dec 22, 2026, after Mom's doctor visit): one tap logs a session ("I did 15 minutes"),
 * and the closed card shows the week so far. Starting goal: three 15-minute sessions a week; the long-term goal is
 * 150 minutes a week. Family devices see the same week, read-only.
 */
export default function ExerciseCard({ settings, setSettings, readOnly, who, now, toast, className = '' }) {
  const list = exerciseOf(settings)
  const { from, to } = weekOf(now)
  const week = exerciseStats(list, from, to)
  const today = dayKey(now)
  const [min, setMin] = useState(EX_START.min)
  const kind = EX_KINDS.some((k) => k.id === settings.exerciseKind) ? settings.exerciseKind : 'bike'
  const met = week.sessions >= EX_START.sessions

  const add = () => {
    setSettings((s) => ({ ...s, exercise: addSession(exerciseOf(s), { min, kind }, new Date()) }))
    toast?.(`Exercise saved: ${min} minutes`)
  }
  const undo = (id) => {
    setSettings((s) => ({ ...s, exercise: removeSession(exerciseOf(s), id) }))
    toast?.('Exercise removed')
  }
  const step = (d) => setMin((m) => clampMin(m + d))

  return (
    <Fold id="today-exercise" headingId="today-exercise-h" icon="🚲" title="Exercise" summary={weekSummary(list, now)}
      className={className} bodyClass="space-y-4 px-4 pb-5">
      {/* The week at a glance: one box per session of the starting goal */}
      <div className="flex items-center gap-2 pt-4" role="img" data-testid="exercise-week"
        aria-label={`${week.sessions} of ${EX_START.sessions} sessions done this week`}>
        {Array.from({ length: Math.max(EX_START.sessions, week.sessions) }).map((_, i) => (
          <span key={i} aria-hidden="true"
            className={`flex size-10 items-center justify-center rounded-xl border-[3px] ${i < week.sessions ? 'border-ok-bd bg-ok-bg text-ok-ink' : 'border-line-strong bg-card text-transparent'}`}>
            <CheckIcon size={22} />
          </span>
        ))}
        {met && <span className="ml-1 text-lg font-extrabold text-ok-ink">Goal met. Well done!</span>}
      </div>

      {!readOnly && (
        <>
          <div role="group" aria-label="What kind of exercise" className="grid grid-cols-3 gap-2">
            {EX_KINDS.map((k) => (
              <button key={k.id} type="button" aria-pressed={kind === k.id} data-testid={`exercise-kind-${k.id}`}
                onClick={() => setSettings((s) => ({ ...s, exerciseKind: k.id }))}
                className={`min-h-12 rounded-2xl border-[3px] text-[min(1.125rem,5vw)] font-extrabold ${kind === k.id ? 'border-brand-ink bg-brand text-on-brand' : 'border-line bg-card text-ink'}`}>
                {k.label}
              </button>
            ))}
          </div>
          {/* Sized to fit one line at big text on a narrow device (325 px): smaller buttons, the words shrink a little */}
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2" role="group" aria-label="How many minutes">
            <button type="button" aria-label={`${EX_STEP} minutes less`} disabled={min <= EX_MIN} onClick={() => step(-EX_STEP)} data-testid="exercise-less"
              className="flex size-12 items-center justify-center rounded-2xl border-2 border-line-strong bg-card text-ink disabled:opacity-40"><MinusIcon size={22} /></button>
            <span className="min-w-0 whitespace-nowrap text-center text-[min(1.5rem,5.4vw)] font-extrabold tabular-nums" aria-live="polite" data-testid="exercise-min">{min} minutes</span>
            <button type="button" aria-label={`${EX_STEP} minutes more`} disabled={min >= EX_MAX} onClick={() => step(EX_STEP)} data-testid="exercise-more"
              className="flex size-12 items-center justify-center rounded-2xl border-2 border-line-strong bg-card text-ink disabled:opacity-40"><PlusIcon size={22} /></button>
          </div>
          <button type="button" className={`${btnPrimary} min-h-16 text-[min(1.25rem,5.6vw)]`} onClick={add} data-testid="exercise-add">
            <CheckIcon size={24} /> I did {min} minutes
          </button>
        </>
      )}

      {week.list.length > 0 ? (
        <ul className="m-0 list-none space-y-2 p-0" data-testid="exercise-list">
          {[...week.list].reverse().map((e) => (
            <li key={e.id} className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-sunk px-4 py-2 text-lg">
              <span className="min-w-0"><b>{e.date === today ? 'Today' : fmtDayShort(keyToDate(e.date))}</b> · {kindLabel(e.kind)}, {e.min} minutes</span>
              {!readOnly && e.date === today && (
                <button type="button" onClick={() => undo(e.id)} className="min-h-12 shrink-0 px-1 font-bold text-brand-ink underline underline-offset-4">Undo</button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-lg text-ink-soft">{readOnly && who ? `${who} hasn’t logged exercise this week yet.` : 'No exercise logged this week yet.'}</p>
      )}

      <p className="m-0 text-base leading-snug text-ink-soft" data-testid="exercise-goal">
        Starting goal: {EX_START.sessions} sessions of {EX_START.min} minutes a week. Long-term goal: {EX_GOAL_MIN} minutes a week (30 minutes, 5 days), as the American Heart Association suggests. Pick something that is easy on the joints and safe from falls, like a stationary bike or swimming.
      </p>
    </Fold>
  )
}

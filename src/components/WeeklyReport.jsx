import { useMemo, useState } from 'react'
import { CheckIcon, MoonSolidIcon, PhoneIcon, SunriseIcon } from './Icons.jsx'
import { changeText, weeklyReport } from '../lib/weekly.js'
import { EX_START, cleanExercise, exerciseLine, exerciseStats } from '../lib/exercise.js'

// The verdict box takes the colors the app already uses for those blood pressure levels
const TONE = {
  today: 'bg-cr-bg text-cr-ink border-cr-bd', week: 'bg-s2-bg text-s2-ink border-s2-bd',
  visit: 'bg-s1-bg text-s1-ink border-s1-bd', ok: 'bg-ok-bg text-ok-ink border-ok-bd',
}
const DAY = (d) => d.toLocaleDateString('en-US', { weekday: 'short' })
const SEEN_KEY = 'bpdiary.weekly.seen'
const seenWeek = () => { try { return localStorage.getItem(SEEN_KEY) } catch { return null } }

/** Show the card on Today: Sundays, or any day when opened from the weekly notification (./?weekly=show), until "Done for this week". */
export function weeklyOnToday(now, rep) {
  if (!rep) return false
  const force = typeof location !== 'undefined' && new URLSearchParams(location.search).get('weekly') === 'show'
  return (force || now.getDay() === 0) && seenWeek() !== rep.key // "Done for this week" hides it either way
}

/**
 * The weekly report (Lee, Dec 13): last Sunday–Saturday in plain numbers, for her and everyone who follows her.
 * Facts only; it never diagnoses or suggests medicine changes. `self` = her own phone ("Your week", "your doctor").
 */
export default function WeeklyReport({ readings, now, name, self, target, exercise, onHistory, onDone, compact = false }) {
  const rep = useMemo(() => weeklyReport(readings, now, self ? target : null), [readings, now, self, target])
  const [, force] = useState(0)
  if (!rep) return null
  const who = self ? 'Your week' : `${name ? `${name}'s` : 'Her'} week`
  // Her own phone reads "your"; family phones read "her"
  const yours = (t) => (self ? t.replace(/\bher (doctor|target|plan|low|medicine|next)/g, 'your $1').replace(/\bshe felt\b/g, 'you felt').replace(/^She marked/, 'You marked').replace(/\bher averages\b/gi, 'Your averages').replace(/^Her averages/, 'Your averages') : t)
  const adv = rep.advice
  const change = changeText(rep.change)
  const done = () => { try { localStorage.setItem(SEEN_KEY, rep.key) } catch { /* private mode */ } force((n) => n + 1); onDone?.() }
  const when = (c) => `${DAY(c.day)} ${c.session === 'morning' ? 'morning' : 'evening'}`
  // Exercise that week (Dec 22), shown only when an exercise log is kept
  const ex = cleanExercise(exercise).length ? exerciseStats(exercise, rep.from, rep.to) : null

  return (
    <section aria-labelledby="weekly-h" data-testid="weekly-report" className="card-solid rounded-3xl bg-card p-4 elev">
      <h2 id="weekly-h" className="m-0 text-[min(1.5rem,6.6vw)] font-extrabold leading-tight">{who}</h2>
      <p className="m-0 mt-0.5 text-[min(1.05rem,4.5vw)] text-ink-soft">{rep.label} · {rep.slotsDone} of {rep.slotsTotal} checks done</p>

      {/* The verdict first: should she call her doctor? Fixed, sourced rules (lib/weekly.js), with the reasons under it */}
      <div data-testid="weekly-verdict" className={`mt-3 rounded-2xl border-2 p-3 ${TONE[adv.level]}`}>
        <p className="m-0 flex items-center gap-2 text-[min(1.35rem,5.9vw)] font-extrabold leading-tight">
          {adv.level === 'ok' ? <CheckIcon size={24} /> : <PhoneIcon size={24} />}{yours(adv.headline)}
        </p>
        <ul className="m-0 mt-2 list-disc space-y-1 pl-5 text-[min(1.05rem,4.5vw)] leading-snug">
          {adv.reasons.map((r) => <li key={r}>{yours(r)}</li>)}
        </ul>
      </div>
      {adv.questions.length > 0 && (
        <div className="mt-3">
          <h3 className="m-0 text-[min(1.1rem,4.7vw)] font-extrabold">Questions for {self ? 'your' : 'her'} doctor</h3>
          <ul className="m-0 mt-1 list-disc space-y-1 pl-5 text-[min(1.05rem,4.5vw)] leading-snug">
            {adv.questions.map((q) => <li key={q}>{yours(q)}</li>)}
          </ul>
        </div>
      )}

      <div className="mt-3 text-center" role="group" aria-label={`Average ${rep.week.sys} over ${rep.week.dia}${change ? `. ${change}` : ''}`}>
        <span className="block text-[min(1.05rem,4.5vw)] font-bold text-ink-soft" aria-hidden="true">Average</span>
        <span className="block whitespace-nowrap text-[min(2.6rem,11vw)] font-extrabold leading-none tabular-nums" aria-hidden="true">
          {rep.week.sys}/{rep.week.dia} <span className="text-[min(1.1rem,4.6vw)] font-bold text-ink-soft">mmHg</span>
        </span>
        {change && <span className="mt-1 block text-[min(1.05rem,4.5vw)] text-ink-soft" aria-hidden="true">{change}</span>}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {[['Morning', rep.am, SunriseIcon, 'text-sun'], ['Evening', rep.pm, MoonSolidIcon, 'text-moon']].map(([label, st, Icon, tint]) => (
          <div key={label} role="group" aria-label={st.n ? `${label} average ${st.sys} over ${st.dia}, from ${st.n} readings` : `${label}: not enough data`}
            className="flex flex-col items-center rounded-2xl bg-sunk px-2 py-2.5">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-[min(1rem,4.2vw)] font-bold text-ink-soft" aria-hidden="true">
              <span className={tint}><Icon size={20} /></span>{label}
            </span>
            {st.n ? (
              <span className="mt-0.5 whitespace-nowrap text-[min(1.75rem,7.6vw)] font-extrabold leading-tight tabular-nums" aria-hidden="true">{st.sys}/{st.dia}</span>
            ) : (
              <span className="mt-1 text-[min(1.05rem,4.5vw)] font-bold text-ink-soft" aria-hidden="true">Not enough data</span>
            )}
          </div>
        ))}
      </div>

      <dl className="m-0 mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[min(1.05rem,4.5vw)]">
        <div><dt className="text-ink-soft">Highest</dt><dd className="m-0 font-extrabold tabular-nums">{rep.highest.sys}/{rep.highest.dia} <span className="font-normal text-ink-soft">{when(rep.highest)}</span></dd></div>
        <div><dt className="text-ink-soft">Lowest</dt><dd className="m-0 font-extrabold tabular-nums">{rep.lowest.sys}/{rep.lowest.dia} <span className="font-normal text-ink-soft">{when(rep.lowest)}</span></dd></div>
      </dl>
      {ex && (
        <p className="m-0 mt-2 text-[min(1.05rem,4.5vw)]" data-testid="weekly-exercise">
          <span className="text-ink-soft">Exercise</span>{' '}
          <span className="font-extrabold">{exerciseLine(ex)}</span>{' '}
          <span className="text-ink-soft">(starting goal: {EX_START.sessions} sessions)</span>
        </p>
      )}

      <p className="m-0 mt-3 text-[min(0.95rem,4.1vw)] leading-snug text-ink-soft">
        Based on American Heart Association blood pressure ranges{self ? ' and your target' : ''}. Not a diagnosis; {self ? 'your' : 'her'} doctor decides on any medicine change.
      </p>
      <p className="m-0 mt-2 text-[min(1.05rem,4.5vw)] font-bold leading-snug">
        Call 911 right away for stroke or heart attack signs (face drooping, arm weakness, trouble speaking, chest pain), whatever the numbers.
      </p>

      {!compact && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={onHistory} className="min-h-12 rounded-2xl bg-sunk px-2 text-[min(1.05rem,4.5vw)] font-bold text-ink">See History</button>
          <button type="button" onClick={done} className="min-h-12 rounded-2xl bg-brand px-2 text-[min(1.05rem,4.5vw)] font-bold text-on-brand">Done for this week</button>
        </div>
      )}
    </section>
  )
}

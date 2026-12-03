import { addDays, dayKey, fmtLongDate } from '../lib/dates.js'
import { dayComplete } from '../lib/streak.js'
import { CheckIcon, ChevronIcon, FlameIcon, HeartIcon } from './Icons.jsx'

const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** Ring that fills as today's two readings are done (0, 1 or 2). */
function ProgressRing({ done }) {
  const r = 34
  const c = 2 * Math.PI * r
  const full = done >= 2
  return (
    <div className="relative size-20 shrink-0" role="img" aria-label={`${done} of 2 readings done today`}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--c-line-strong)" strokeWidth="8" opacity=".5" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={full ? 'var(--c-done)' : 'var(--c-accent)'} strokeWidth="8"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - done / 2)}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        {full ? (
          <span className="flex size-10 animate-pop items-center justify-center rounded-full bg-done text-white"><CheckIcon size={22} /></span>
        ) : (
          <>
            <span className="text-xl font-extrabold">{done}/2</span>

          </>
        )}
      </span>
    </div>
  )
}

export default function TodayHero({ greeting, name, now, readings, streak, best, favorites, doneToday, readOnly, verseUnlocked, onOpenVerse }) {
  const week = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6))

  const note = readOnly
    ? doneToday >= 2 ? 'Both of today’s readings are in.' : 'New readings appear here as soon as they’re logged.'
    : doneToday >= 2
    ? 'Lovely work. Rest easy tonight.'
    : streak > 0
      ? 'Log both to keep your streak going.'
      : best > 0
        ? `Your best streak is ${best} days.`
        : 'Log both to start a streak.'

  return (
    <section aria-labelledby="home-h" className="mb-6 rounded-[28px] border border-line bg-card p-5 elev">
      <p className="m-0 text-lg text-ink-soft">{fmtLongDate(now)}</p>
      <h1 id="home-h" tabIndex={-1} className="m-0 text-[2rem] font-extrabold leading-tight">
        {readOnly ? `${name || 'Family member'}’s readings` : <>{greeting}{name ? `, ${name}` : ''}</>}
      </h1>

      <div className="mt-4 flex items-center gap-4 rounded-2xl bg-sunk p-3">
        <ProgressRing done={doneToday} />
        <div className="min-w-0">
          <p className="m-0 text-lg font-extrabold leading-snug">
            {doneToday >= 2 ? 'All done for today' : `${doneToday} of 2 readings done`}
          </p>
          <p className="m-0 text-base text-ink-soft">{note}</p>
        </div>
      </div>

      {/* The nightly reward: a comforting Bible verse */}
      {!readOnly && (verseUnlocked ? (
        <button type="button" onClick={onOpenVerse}
          className="mt-3 flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 border-due bg-due-bg px-4 py-3 text-left text-due-ink transition active:scale-[.98]">
          <span className="text-3xl" aria-hidden="true">🌙</span>
          <span className="flex-1">
            <span className="block text-lg font-extrabold leading-snug">Tonight&rsquo;s Bible verse is ready</span>
            <span className="block text-base">Tap to read your reward</span>
          </span>
          <ChevronIcon size={24} className="shrink-0" />
        </button>
      ) : (
        <div className="mt-3 flex items-center gap-3 rounded-2xl border-2 border-dashed border-line-strong px-4 py-3">
          <span className="text-3xl" aria-hidden="true">📖</span>
          <p className="m-0 text-base">
            <b className="text-lg">Tonight&rsquo;s reward:</b> log both of today&rsquo;s readings to unlock a Bible verse.
          </p>
        </div>
      ))}

      <div className="mt-3 flex flex-wrap gap-2">
        <span role="status" className={`inline-flex min-h-12 items-center gap-2 rounded-full px-4 text-base font-bold ${
          streak > 0 ? 'bg-due-bg text-due-ink' : 'bg-sunk text-ink-soft'
        }`}>
          <FlameIcon size={22} className={streak > 0 ? 'text-due' : ''} />
          {streak}-day streak
        </span>
        {!readOnly && <span className="inline-flex min-h-12 items-center gap-2 rounded-full bg-sunk px-4 text-base font-bold text-ink">
          <HeartIcon size={20} className="text-heart" />
          {favorites} saved {favorites === 1 ? 'verse' : 'verses'}
        </span>}
      </div>

      {/* The last 7 days: a check means both readings were logged */}
      <ol aria-label="The last 7 days" className="m-0 mt-5 grid list-none grid-cols-7 gap-1 p-0">
        {week.map((d) => {
          const k = dayKey(d)
          const done = dayComplete(readings, k)
          const isToday = k === dayKey(now)
          return (
            <li key={k} className="flex flex-col items-center gap-1"
              aria-label={`${d.toLocaleDateString('en-US', { weekday: 'long' })}: ${done ? 'both readings done' : 'not complete'}`}>
              <span className={`text-sm font-bold ${isToday ? 'text-ink' : 'text-ink-soft'}`}>{DAY_LETTER[d.getDay()]}</span>
              <span className={`flex size-10 items-center justify-center rounded-full text-base font-bold ${
                done ? 'bg-done text-white' : isToday ? 'border-2 border-accent text-ink' : 'bg-sunk text-ink-soft'
              }`}>
                {done ? <CheckIcon size={18} /> : d.getDate()}
              </span>
            </li>
          )
        })}
      </ol>

    </section>
  )
}

import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import { addDays, dayKey, fmtClock, fmtDayShort, fmtFullDate, fmtTime, timeToday } from '../lib/dates.js'
import { tagLabel } from '../lib/summaryText.js'
import { AlarmIcon, CheckIcon, ChevronIcon, FlameIcon, PlusIcon, ShareIcon } from './Icons.jsx'
import InstallPrompt from './InstallPrompt.jsx'
import SceneArt from './SceneArt.jsx'
import SyncBadge from './SyncBadge.jsx'
import { btnPrimary } from './ui.js'

const SESSION = { morning: 'Morning', evening: 'Evening' }

/** "Morning · 8:05 AM", or "Yesterday, Tue, Dec 1 · Evening · 8:05 PM" when it isn't from today. */
function whenLabel(r, now) {
  const d = new Date(r.ts)
  const base = `${SESSION[r.session]} · ${fmtTime(d)}`
  if (r.date === dayKey(now)) return base
  if (r.date === dayKey(addDays(now, -1))) return `Yesterday, ${fmtDayShort(d)} · ${base}`
  return `${fmtDayShort(d)} · ${base}`
}

/** What's next today: pending readings with their reminder times, or "all done". */
function NextReading({ latest, reminders, now, readOnly, who }) {
  const pending = ['morning', 'evening'].filter((s) => !latest[s])
  if (!pending.length) {
    return (
      <section aria-labelledby="next-h" className="rounded-3xl bg-card p-5 elev">
        <h2 id="next-h" className="m-0 flex items-center gap-2 text-2xl font-extrabold">
          <span className="flex size-8 items-center justify-center rounded-full bg-done text-white" aria-hidden="true"><CheckIcon size={18} /></span>
          Both readings done today
        </h2>
        {!readOnly && (
          <p className="m-0 mt-1 text-lg text-ink-soft">Next: morning reading, around {fmtClock(reminders.morning)} tomorrow</p>
        )}
      </section>
    )
  }
  return (
    <section aria-labelledby="next-h" className="rounded-3xl bg-card p-5 elev">
      <h2 id="next-h" className="sr-only">Next reading</h2>
      <ul className="m-0 list-none space-y-3 p-0">
        {pending.map((s) => {
          const due = !readOnly && now >= timeToday(reminders[s])
          return (
            <li key={s}>
              <p className="m-0 text-2xl font-extrabold leading-tight">{SESSION[s]} reading</p>
              <p className="m-0 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-lg">
                <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 font-bold ${due ? 'bg-due-bg text-due-ink' : 'bg-sunk text-ink'}`}>
                  {due && <span className="size-2.5 animate-due rounded-full bg-due" aria-hidden="true" />}
                  {due ? 'Due now' : 'Pending'}
                </span>
                <span className="text-ink-soft">
                  {readOnly ? `Not logged by ${who || 'them'} yet` : `Around ${fmtClock(reminders[s])}`}
                </span>
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function TodayView({
  name, now, readings, latestToday, settings, dark, readOnly, fam, streak, verseUnlocked,
  onLog, onReminders, onShare, onAbout, onOpenVerse, onOpenReading,
}) {
  const last = readings.reduce((a, r) => (!a || r.ts > a.ts ? r : a), null)
  const cat = last && CATEGORIES[categorize(last.sys, last.dia)]
  const notes = (last?.tags || []).map(tagLabel)

  return (
    <section aria-labelledby="today-h" className="space-y-4">
      <div>
        <h1 id="today-h" tabIndex={-1} className="page-title m-0 font-extrabold leading-none tracking-tight">Today</h1>
        <p className="m-0 mt-2 text-xl text-ink">{fmtFullDate(now)}</p>
      </div>

      {readOnly && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-card p-3 elev">
          <span className="rounded-full bg-sunk px-3 py-1 text-lg font-bold">View only: {name || 'family member'}</span>
          <SyncBadge status={fam.status} />
        </div>
      )}

      {/* The answer to "What was my last reading?" */}
      {last ? (
        <button type="button" onClick={() => onOpenReading(last)}
          aria-label={`Latest reading: ${last.sys} over ${last.dia} millimeters of mercury, ${cat.label}, ${whenLabel(last, now)}. Show details.`}
          className="block w-full overflow-hidden rounded-[28px] bg-card text-left elev transition active:scale-[.99]">
          <div className="px-5 pt-5">
            <p className="m-0 text-2xl font-extrabold">Latest reading</p>
            <p className="m-0 text-lg text-ink-soft">{whenLabel(last, now)}</p>
            <p className="m-0 mt-2 flex flex-wrap items-baseline gap-x-3">
              <span className="bp-hero font-extrabold">{last.sys}/{last.dia}</span>
              <span className="text-xl font-semibold text-ink-soft">mmHg</span>
            </p>
            <p className="m-0 mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className={`rounded-full border px-4 py-1 text-xl font-extrabold ${cat.chip}`}>{cat.label}</span>
              <span className="text-xl">
                {last.pulse ? <>Pulse <b className="tabular-nums">{last.pulse}</b> bpm</> : <span className="text-ink-soft">Pulse not recorded</span>}
              </span>
            </p>
            <p className="m-0 mt-2 text-lg text-ink-soft">{notes.length ? notes.join(' · ') : 'No notes recorded'}</p>
          </div>
          <SceneArt dark={dark} />
        </button>
      ) : (
        <div className="overflow-hidden rounded-[28px] bg-card elev">
          <div className="px-5 pt-5">
            <p className="m-0 text-2xl font-extrabold">No readings yet</p>
            <p className="m-0 mt-1 text-xl">
              {readOnly ? 'Readings will appear here as soon as they’re logged.' : 'Log your first reading below. It will show up right here.'}
            </p>
          </div>
          <SceneArt dark={dark} />
        </div>
      )}

      {/* The answer to "When do I take the next one?" */}
      <NextReading latest={latestToday} reminders={settings.reminders} now={now} readOnly={readOnly} who={name} />

      {!readOnly && (
        <button type="button" className={`${btnPrimary} min-h-16 text-xl`} onClick={() => onLog()}>
          <PlusIcon size={26} /> Log a reading
        </button>
      )}

      {/* Reward + streak (kept short) */}
      {!readOnly && (verseUnlocked ? (
        <button type="button" onClick={onOpenVerse}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-card px-4 py-3 text-left elev transition active:scale-[.98]">
          <span className="text-2xl" aria-hidden="true">🌙</span>
          <span className="min-w-0 flex-1 text-lg font-bold">Tonight&rsquo;s Bible verse is ready</span>
          <ChevronIcon size={22} className="shrink-0 text-ink-soft" />
        </button>
      ) : (
        <p className="m-0 flex items-start gap-3 px-1 text-lg">
          <span className="text-2xl leading-none" aria-hidden="true">📖</span>
          <span className="min-w-0">Log both of today&rsquo;s readings to unlock tonight&rsquo;s Bible verse.</span>
        </p>
      ))}
      {!readOnly && streak > 0 && (
        <p className="m-0 flex items-center gap-2 px-1 text-lg font-bold">
          <FlameIcon size={22} className="text-due" /> {streak}-day streak
        </p>
      )}

      {/* Labeled shortcuts */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(7.5rem,100%),1fr))] gap-3">
        {!readOnly && (
          <button type="button" onClick={onReminders}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-line-strong/40 bg-card px-3 text-lg font-bold transition active:scale-[.97]">
            <AlarmIcon size={22} /> Reminders
          </button>
        )}
        <button type="button" onClick={onShare}
          className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-line-strong/40 bg-card px-3 text-lg font-bold transition active:scale-[.97]">
          <ShareIcon size={22} /> Share readings
        </button>
      </div>
      {!readOnly && fam.sharing && <SyncBadge status={fam.status} pending={fam.pending} />}

      <InstallPrompt />

      <button type="button" onClick={onAbout}
        className="flex min-h-12 items-center gap-1 px-1 text-lg font-semibold text-ink underline-offset-4 hover:underline">
        About this tracker <ChevronIcon size={18} />
      </button>
    </section>
  )
}

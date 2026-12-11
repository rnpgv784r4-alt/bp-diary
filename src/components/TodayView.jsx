import { useState } from 'react'
import { StatusIcon } from './StatusChip.jsx'
import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import { TRANSLATION, nkjvLink } from '../data/verses.js'
import { sharePassage } from '../lib/verseShare.js'
import { addDays, dayKey, fmtClock, fmtDayShort, fmtFullDate, fmtTime, keyToDate, timeToday } from '../lib/dates.js'
import { tagLabel } from '../lib/summaryText.js'
import { checkOf } from '../lib/checks.js'
import { SecondReadingNudge, SevereNow } from './SecondReading.jsx'
import { AlarmIcon, CheckIcon, ChevronIcon, FlameIcon, MoonSolidIcon, PencilIcon, PlusIcon, ShareIcon, SunSolidIcon } from './Icons.jsx'
import BreathingCard from './BreathingCard.jsx'
import Fold from './Fold.jsx'
import FamilyAlerts from './FamilyAlerts.jsx'
import { ReactionBar, ReactionChips } from './Reactions.jsx'
import InstallPrompt from './InstallPrompt.jsx'
import SyncBadge from './SyncBadge.jsx'
import { btnPrimary, btnSecondary } from './ui.js'

const SESSION = { morning: 'Morning', evening: 'Evening' }

/** "Morning · 8:05 AM", or "Yesterday, Tue, Dec 1 · Evening · 8:05 PM" when it isn't from today (spoken label). */
function whenLabel(r, now) {
  const d = new Date(r.ts)
  const base = `${SESSION[r.session]} · ${fmtTime(d)}`
  if (r.date === dayKey(now)) return base
  if (r.date === dayKey(addDays(now, -1))) return `Yesterday, ${fmtDayShort(d)} · ${base}`
  return `${fmtDayShort(d)} · ${base}`
}

/** Another day's reading, right of "Latest reading": "Yesterday", "3 days ago" (Lee, Dec 11). */
function daysAgo(r, now) {
  const n = Math.round((keyToDate(dayKey(now)) - keyToDate(r.date)) / 864e5)
  return n === 1 ? 'Yesterday' : `${n} days ago`
}

/** The line under it: day, date and time on ONE line, "Thu, Dec 10 · 9:49 PM" (Lee, Dec 11). */
function dayAndTime(r) {
  const d = new Date(r.ts)
  return `${fmtDayShort(d)} · ${fmtTime(d)}`
}
const isDaytime = (ts) => { const h = new Date(ts).getHours(); return h >= 5 && h < 17 }

/** Today's two readings: sun/moon icon, then a green "Done" or amber "Pending" pill. */
function NextReading({ latest, readings, reminders, now, readOnly, who, onLog, onEdit }) {
  const allDone = latest.morning && latest.evening
  const pill = 'inline-flex max-w-full items-center gap-1.5 rounded-full border-2 px-3 py-0.5 text-lg font-extrabold'
  return (
    <section aria-labelledby="next-h" className="rounded-3xl bg-card p-5 elev">
      <h2 id="next-h" className={allDone ? 'm-0 mb-3 text-2xl font-extrabold' : 'sr-only'}>
        {allDone ? 'Both of today’s readings are complete' : 'Today’s readings'}
      </h2>
      <ul className="m-0 list-none space-y-4 p-0">
        {['morning', 'evening'].map((s) => {
          const r = latest[s]
          const check = r ? checkOf(readings, r) : null
          const pair = check && check.readings.length > 1
          const due = !r && !readOnly && now >= timeToday(reminders[s])
          const Icon = s === 'morning' ? SunSolidIcon : MoonSolidIcon
          return (
            <li key={s} className="flex flex-wrap items-start gap-3">
              <span aria-hidden="true" className={`pt-0.5 ${s === 'morning' ? 'text-sun' : 'text-sage-ink'}`}>
                <Icon size={40} />
              </span>
              <div className="min-w-[min(7rem,100%)] flex-1">
                <p className="m-0 text-xl font-extrabold leading-tight">{SESSION[s]} reading</p>
                <p className="m-0 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-lg">
                  {r ? (
                    <span className={`${pill} border-ok-bd bg-ok-bg text-ok-ink`}>
                      <CheckIcon size={18} /> Done
                    </span>
                  ) : (
                    <span className={`${pill} border-el-bd bg-el-bg text-el-ink`}>
                      {due && <span className="size-2.5 rounded-full bg-due" aria-hidden="true" />}
                      {due ? 'Due now' : 'Pending'}
                    </span>
                  )}
                  {!readOnly && (
                    <button type="button" onClick={() => (r ? onEdit(r) : onLog(s))}
                      aria-label={r ? `Edit ${SESSION[s].toLowerCase()} reading` : `Log ${SESSION[s].toLowerCase()} reading`}
                      className="-my-2 flex size-12 shrink-0 items-center justify-center text-brand-ink transition active:scale-90">
                      {r ? <PencilIcon size={26} /> : <PlusIcon size={30} />}
                    </button>
                  )}
                </p>
                <p className="m-0 mt-1 text-lg text-ink-soft">
                  {r ? (pair ? `${check.sys}/${check.dia} · average of ${check.readings.length}` : `${r.sys}/${r.dia} at ${fmtTime(new Date(r.ts))}`)
                    : readOnly ? `Not logged by ${who || 'them'} yet` : `Around ${fmtClock(reminders[s])}`}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      {allDone && !readOnly && (
        <p className="m-0 mt-3 text-lg text-ink-soft">Next: morning reading, around {fmtClock(reminders.morning)} tomorrow</p>
      )}
    </section>
  )
}

export default function TodayView({
  name, now, readings, latestToday, settings, dark, readOnly, fam, streak, verseUnlocked,
  alertsKey, toast, onLog, onBegin, onEdit, onReminders, onShare, onAbout, onOpenVerse, onOpenReading, onRestPlan, rescueSlot,
}) {
  const last = readings.reduce((a, r) => (!a || r.ts > a.ts ? r : a), null)
  const cat = last && CATEGORIES[categorize(last.sys, last.dia)]
  const notes = (last?.tags || []).map(tagLabel)
  // Which reading is next: the morning one until 3 PM, then the evening one (same rule as the form).
  // After 3 PM a missed morning is not offered again, so a night reading is never filed as "Morning" (Lee, Dec 11).
  const nextSession = now.getHours() < 15
    ? (!latestToday.morning ? 'morning' : !latestToday.evening ? 'evening' : null)
    : (!latestToday.evening ? 'evening' : null)
  // The button brightens once the reading's reminder time has come (morning 8:00, evening 20:00 by default)
  const nextDue = !!nextSession && now >= timeToday(settings.reminders?.[nextSession] || (nextSession === 'morning' ? '08:00' : '20:00'))

  return (
    <section aria-labelledby="today-h" className="space-y-4">
      {/* No visible app name on Today: the painting and the reading speak for themselves (Lee, Dec 10). Screen readers still hear the date. */}
      {/* Keep the title's space so the reading stays below the moon, with open sky where the name was */}
      <div className="pt-1">
        <div aria-hidden="true" className="h-[min(2.3rem,11.5vw)]" />
        <h1 id="today-h" tabIndex={-1} className="sr-only">Today, {fmtFullDate(now)}</h1>
      </div>

      {/* Right after a reading (typed or from the cuff): get ready for the second one, then the average */}
      {!readOnly && settings.secondReading !== false && last && (
        <SecondReadingNudge last={last} check={checkOf(readings, last)} crisis={categorize(last.sys, last.dia) === 'crisis'} onLog={onLog}
          onSkip={(id) => fam.releaseAlerts?.([id])} familyNote={fam.sharing} />
      )}
      {readOnly && settings.familyVerses?.length > 0 && <FamilyVerses who={name} list={settings.familyVerses} toast={toast} />}

      {/* After taking a "take when high" medicine: when to check again (her phone only, Dec 11) */}
      {rescueSlot}

      {/* A very high reading in the last hour: 911 if symptoms, otherwise re-test (her phone only). */}
      {last && !readOnly && categorize(last.sys, last.dia) === 'crisis' && (
        <SevereNow last={last} onRetest={() => onLog(last.session)} />
      )}

      {/* The reading sits right on the painting where it fades out (no box around it):
          the reading, its status in plain words, and the one main button */}
      <div className="on-fade mt-[clamp(4rem,19svh,10rem)] px-2 pb-2 pt-2 max-[360px]:mt-[clamp(4rem,14svh,10rem)]" data-testid="reading-card">
        {/* Family view: sync status as a plain line (no pill) right above the reading (Lee, Dec 10) */}
        {readOnly && <div className="-mb-0.5 flex justify-start"><SyncBadge plain status={fam.status} /></div>}
        {last ? (
          <button type="button" onClick={() => onOpenReading(last)} data-testid="latest-reading"
            aria-label={`Latest reading: ${last.sys} over ${last.dia} millimeters of mercury, ${cat.label}, ${whenLabel(last, now)}. Show details.`}
            className="block w-full rounded-3xl text-center transition active:scale-[.99]">
            {/* Top row: "Latest reading", and on the right the time (today) or how long ago (another day: "Yesterday").
                Another day also gets one line under it with the day, date and time (Lee, Dec 11). */}
            <span className="flex items-center justify-between gap-3 text-left max-[360px]:gap-2">
              <span className="whitespace-nowrap text-lg font-bold text-ink-soft max-[360px]:text-[min(1.125rem,5.6vw)]">Latest reading</span>
              <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-lg font-semibold text-ink-soft max-[360px]:text-[min(1.125rem,5.6vw)]" data-testid="reading-ago">
                {last.date === dayKey(now) ? fmtTime(new Date(last.ts)) : daysAgo(last, now)}
                {/* Sun or moon by the clock time the reading was taken, not by which reading it was saved as (Lee, Dec 11):
                    sun from 5 AM to 4:59 PM, moon otherwise */}
                {isDaytime(last.ts) ? <SunSolidIcon size={20} className="text-sun" /> : <MoonSolidIcon size={20} />}
              </span>
            </span>
            {last.date !== dayKey(now) && (
              <span className="mt-1 block whitespace-nowrap text-center text-lg text-ink-soft max-[360px]:text-[min(1.125rem,5.8vw)]" data-testid="reading-when">
                {dayAndTime(last, now)}
              </span>
            )}
            <span className="bp-hero mt-2 block font-serif font-bold leading-none tabular-nums">{last.sys}<span className="font-normal text-ink-soft"> / </span>{last.dia}</span>
            {/* No "mmHg" under the reading (Lee, Dec 11): BP is always mmHg; the spoken label still says it */}
            <span className="reading-rule mx-auto mt-3 block h-0.5 w-4/5 bg-line" aria-hidden="true" />
            {/* One line: the status word (with its icon) in its own color, then plain guidance in the page color (Lee, Dec 11).
                The word and icon never split; the guidance wraps after them if the text is very large. */}
            <span className="mt-3 block text-lg leading-snug text-ink [text-wrap:balance] max-[360px]:mt-5 max-[360px]:text-[min(1.125rem,5.8vw)]" data-testid="status-line">
              <span className={`inline-flex items-center gap-1 whitespace-nowrap align-[-0.15em] font-extrabold ${cat.tint}`}>
                <StatusIcon name={cat.icon} size={20} />{cat.label}
              </span>
              {/* No dot and no period (Lee, Dec 11): the guidance always sits on its own line under the status word */}
              {cat.plain && <span className="block">{cat.plain}</span>}
            </span>
          </button>
        ) : (
          <div className="py-2 text-center">
            <p className="m-0 text-2xl font-extrabold">No readings yet</p>
            <p className="m-0 mt-1 text-xl">
              {readOnly ? 'Readings will appear here as soon as they’re logged.' : 'Log your first reading below. It will show up right here.'}
            </p>
          </div>
        )}

        {/* The one main action: rest first, then log the next reading.
            Sky-tinted glass, not a solid slab (Lee, Dec 10): quiet until the reading is due, then it brightens a little. */}
        {!readOnly && (nextSession ? (
          <div className="mt-4 [&>button]:[text-shadow:none]">
            {nextSession === 'evening' && latestToday.morning && (
              <p className="m-0 mb-2 flex items-center justify-center gap-1.5 whitespace-nowrap text-base font-semibold text-done" data-testid="session-done">
                <CheckIcon size={20} /> Morning reading done
              </p>
            )}
            <button type="button" data-testid="begin-reading" onClick={() => onBegin(nextSession)}
              className={`btn-glass ${nextDue ? 'is-due' : ''} flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl px-2 text-xl font-bold leading-tight transition active:scale-[.98] max-[360px]:min-h-14 max-[360px]:text-[min(1.25rem,6vw)]`}>
              {nextSession === 'morning' ? <SunSolidIcon size={20} className="shrink-0 text-sun" /> : <MoonSolidIcon size={20} className="shrink-0" />}
              {/* Small screens with big text: a touch smaller so it stays on one line, the icon beside it (Lee, Dec 11) */}
              <span className="whitespace-nowrap">Begin {SESSION[nextSession].toLowerCase()} reading</span>
            </button>
            <p className="m-0 mt-2 text-center text-lg text-ink-soft">
              {settings.restPlan === 'aha' ? 'Five' : 'Two'} quiet minutes of rest first.
            </p>
          </div>
        ) : (
          <p className="m-0 mt-4 flex items-center justify-center gap-1.5 text-center text-lg font-semibold text-done"><CheckIcon size={20} /> {latestToday.morning ? <>Both of today&rsquo;s readings are complete. Well done!</> : <>Evening reading done.</>}</p>
        ))}
      </div>

      {last && readOnly && fam.following && (
        <ReactionBar reading={last} who={name} mine={fam.myReactions[last.id] || null} onReact={fam.react} toast={toast} />
      )}

      {/* Everything else for today, tucked away so Today shows one reading, its status and one button */}
      <Fold id="today-more" headingId="today-more-h" title="More for today"
        summary={readOnly ? 'Next reading, reminders, about' : 'Morning and evening, log without resting, rest timer, reminders, streak'}
        className="mt-2" bodyClass="space-y-4 px-4 pb-5">
        {/* The answer to "When do I take the next one?" */}
        {readOnly && fam.sync?.code && alertsKey && (
          <FamilyAlerts code={fam.sync.code} storageKey={alertsKey} name={name} toast={toast} />
        )}

        <NextReading latest={latestToday} readings={readings} reminders={settings.reminders} now={now} readOnly={readOnly} who={name} onLog={onLog} onEdit={onEdit} />

        {!readOnly && (
          <button type="button" className={`${nextSession ? btnSecondary : btnPrimary} min-h-16 text-xl`} onClick={() => onLog()}>
            <PlusIcon size={26} /> Log a reading
          </button>
        )}

        {!readOnly && <BreathingCard plan={settings.restPlan} onPlan={onRestPlan} onLogRested={(rested) => onLog(undefined, rested)} />}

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
      </Fold>
    </section>
  )
}

/** Family phones: Bible passages she shared, newest first. */
function FamilyVerses({ who, list, toast }) {
  const [all, setAll] = useState(false)
  const shown = all ? list.slice(0, 10) : list.slice(0, 1)
  return (
    <section aria-labelledby="fam-verses-h" className="rounded-3xl border-2 border-line bg-card p-5 text-ink" data-testid="family-verses">
      <h2 id="fam-verses-h" className="m-0 text-xl font-extrabold text-sage-ink">💜 {who ? `${who} shared` : 'Shared'} {list.length === 1 ? 'a verse' : 'verses'} with you</h2>
      {shown.map((v) => (
        <figure key={v.ref} className="mx-0 mb-0 mt-3">
          {v.text && <blockquote className="m-0 font-serif text-xl leading-relaxed">&ldquo;{v.text}&rdquo;</blockquote>}
          <figcaption className="mt-2 text-lg font-bold text-sage-ink">{v.ref}{v.text ? ` (${TRANSLATION})` : ''}</figcaption>
          <span className="mt-2 flex gap-2">
            <a href={nkjvLink(v.ref)} target="_blank" rel="noopener noreferrer"
              className="flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-sage/40 bg-sunk px-3 text-base font-bold text-sage-ink no-underline">Read it ↗</a>
            <button type="button" onClick={() => sharePassage(v, toast)}
              className="flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-brand-ink bg-brand px-3 text-base font-bold text-white">Share or copy</button>
          </span>
        </figure>
      ))}
      {list.length > 1 && (
        <button type="button" onClick={() => setAll((a) => !a)} className="mt-3 min-h-12 w-full text-lg font-bold text-sage-ink underline underline-offset-4">
          {all ? 'Show just the newest' : `See all ${Math.min(list.length, 10)}`}
        </button>
      )}
    </section>
  )
}

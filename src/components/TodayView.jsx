import { useState } from 'react'
import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import { TRANSLATION, nkjvLink } from '../data/verses.js'
import { sharePassage } from '../lib/verseShare.js'
import { addDays, dayKey, fmtClock, fmtDayShort, fmtFullDate, fmtTime, timeToday } from '../lib/dates.js'
import { tagLabel } from '../lib/summaryText.js'
import { checkOf } from '../lib/checks.js'
import { SecondReadingNudge, SevereNow, TwoReadingsInfo } from './SecondReading.jsx'
import { AlarmIcon, CheckIcon, ChevronIcon, FlameIcon, MoonSolidIcon, PencilIcon, PlusIcon, ShareIcon, SunSolidIcon } from './Icons.jsx'
import BreathingCard from './BreathingCard.jsx'
import FamilyAlerts from './FamilyAlerts.jsx'
import { ReactionBar, ReactionChips } from './Reactions.jsx'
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

/** Today's two readings: sun/moon icon, then a green "Done" or amber "Pending" pill. */
function NextReading({ latest, readings, reminders, now, readOnly, who, onLog, onEdit }) {
  const allDone = latest.morning && latest.evening
  const pill = 'inline-flex max-w-full items-center gap-1.5 rounded-full border-2 px-3 py-0.5 text-lg font-extrabold'
  return (
    <section aria-labelledby="next-h" className="rounded-3xl bg-card p-5 elev">
      <h2 id="next-h" className={allDone ? 'm-0 mb-3 text-2xl font-extrabold' : 'sr-only'}>
        {allDone ? 'Both readings done today' : 'Today’s readings'}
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
              <span aria-hidden="true" className={`pt-0.5 ${s === 'morning' ? 'text-[#a86200]' : 'text-[#582248]'}`}>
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
                      {due && <span className="size-2.5 animate-due rounded-full bg-due" aria-hidden="true" />}
                      {due ? 'Due now' : 'Pending'}
                    </span>
                  )}
                  {!readOnly && (
                    <button type="button" onClick={() => (r ? onEdit(r) : onLog(s))}
                      aria-label={r ? `Edit ${SESSION[s].toLowerCase()} reading` : `Log ${SESSION[s].toLowerCase()} reading`}
                      className="-my-2 flex size-12 shrink-0 items-center justify-center text-brand transition active:scale-90">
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
  alertsKey, toast, onLog, onEdit, onReminders, onShare, onAbout, onOpenVerse, onOpenReading,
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
        <div className="flex flex-wrap items-center gap-2">
          <SyncBadge status={fam.status} />
        </div>
      )}

      {/* Right after a reading (typed or from the cuff): get ready for the second one, then the average */}
      {!readOnly && settings.secondReading !== false && last && (
        <SecondReadingNudge last={last} check={checkOf(readings, last)} crisis={categorize(last.sys, last.dia) === 'crisis'} onLog={onLog}
          onSkip={(id) => fam.releaseAlerts?.([id])} familyNote={fam.sharing} />
      )}
      {readOnly && <TwoReadingsInfo who={name} />}
      {readOnly && settings.familyVerses?.length > 0 && <FamilyVerses who={name} list={settings.familyVerses} toast={toast} />}

      {/* A very high reading in the last hour: 911 if symptoms, otherwise re-test (her phone only). */}
      {last && !readOnly && categorize(last.sys, last.dia) === 'crisis' && (
        <SevereNow last={last} onRetest={() => onLog(last.session)} />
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
            {fam.reactions?.[last.id]?.length > 0 && (
              <span className="mt-3 block">
                <span className="mb-1 block text-lg text-ink-soft">Family reactions</span>
                <ReactionChips list={fam.reactions[last.id]} />
              </span>
            )}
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

      {last && readOnly && fam.following && (
        <ReactionBar reading={last} who={name} mine={fam.myReactions[last.id] || null} onReact={fam.react} toast={toast} />
      )}

      {/* The answer to "When do I take the next one?" */}
      {readOnly && fam.sync?.code && alertsKey && (
        <FamilyAlerts code={fam.sync.code} storageKey={alertsKey} name={name} toast={toast} />
      )}

      <NextReading latest={latestToday} readings={readings} reminders={settings.reminders} now={now} readOnly={readOnly} who={name} onLog={onLog} onEdit={onEdit} />

      {!readOnly && (
        <button type="button" className={`${btnPrimary} min-h-16 text-xl`} onClick={() => onLog()}>
          <PlusIcon size={26} /> Log a reading
        </button>
      )}

      {!readOnly && <BreathingCard onLogRested={(rested) => onLog(undefined, rested)} />}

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

/** Family phones: Bible passages she shared, newest first. */
function FamilyVerses({ who, list, toast }) {
  const [all, setAll] = useState(false)
  const shown = all ? list.slice(0, 10) : list.slice(0, 1)
  return (
    <section aria-labelledby="fam-verses-h" className="rounded-3xl border-2 border-[#c9b3e3] bg-[#f4ecfb] p-5 text-[#361631]" data-testid="family-verses">
      <h2 id="fam-verses-h" className="m-0 text-xl font-extrabold text-[#582248]">💜 {who ? `${who} shared` : 'Shared'} {list.length === 1 ? 'a verse' : 'verses'} with you</h2>
      {shown.map((v) => (
        <figure key={v.ref} className="mx-0 mb-0 mt-3">
          {v.text && <blockquote className="m-0 font-serif text-xl leading-relaxed">&ldquo;{v.text}&rdquo;</blockquote>}
          <figcaption className="mt-2 text-lg font-bold text-[#582248]">{v.ref}{v.text ? ` (${TRANSLATION})` : ''}</figcaption>
          <span className="mt-2 flex gap-2">
            <a href={nkjvLink(v.ref)} target="_blank" rel="noopener noreferrer"
              className="flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-[#582248]/50 bg-white/60 px-3 text-base font-bold text-[#582248] no-underline">Read it ↗</a>
            <button type="button" onClick={() => sharePassage(v, toast)}
              className="flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-[#582248] bg-[#582248] px-3 text-base font-bold text-white">Share or copy</button>
          </span>
        </figure>
      ))}
      {list.length > 1 && (
        <button type="button" onClick={() => setAll((a) => !a)} className="mt-3 min-h-12 w-full text-lg font-bold text-[#582248] underline underline-offset-4">
          {all ? 'Show just the newest' : `See all ${Math.min(list.length, 10)}`}
        </button>
      )}
    </section>
  )
}

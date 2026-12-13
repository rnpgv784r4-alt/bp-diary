import WeeklyReport, { weeklyOnToday } from './WeeklyReport.jsx'
import { weeklyReport } from '../lib/weekly.js'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { StatusIcon } from './StatusChip.jsx'
import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import { TRANSLATION, nkjvLink } from '../data/verses.js'
import { sharePassage } from '../lib/verseShare.js'
import { addDays, dayKey, fmtClock, fmtDayShort, fmtFullDate, fmtTime, keyToDate, timeToday } from '../lib/dates.js'
import { tagLabel } from '../lib/summaryText.js'
import { checkOf } from '../lib/checks.js'
import { SecondReadingNudge, SevereNow } from './SecondReading.jsx'
import { AlarmIcon, BellIcon, BulbIcon, CheckIcon, ChevronIcon, FlameIcon, HeartIcon, MoonSolidIcon, PencilIcon, PlusIcon, ShareIcon, SunSolidIcon } from './Icons.jsx'
import { HowToSitSheet } from './HowToSit.jsx'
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
/* "Today's readings are complete. / Well done!" lands like one drop on calm water (Lee's brief, Dec 12):
   0.45–0.60 s  a tiny bright pinpoint flashes exactly where the check sits (the drop),
   0.48 s       three thin, close, concentric rings spread out from that point: the outer (first) ring is the
                strongest, the inner ones are softer and fade sooner; all fade out as they travel,
   0.50–1.10 s  the check and the words are revealed along the same round wave front: each piece appears when
                the front reaches it, floating up 5 px to 0, scale 0.97 to 1, and a 1.5 px blur that snaps sharp.
                The front reaches line 1 first and carries straight on down into "Well done!" (from its middle out),
                so it reads as one continuous ripple.
   Reveal by letter timing, not a mask: on iPhone a moving element inside a masked parent can freeze (Dec 10 lesson).
   Plays every time Today opens once both readings are in (Lee, Dec 12). Reduce Motion: everything just shows. */
function useDoneAnim(play) {
  // Every open of Today, all day, once both readings are in (Lee, Dec 12: "not just once")
  const [anim] = useState(() => !!play)
  return anim
}

// The wave: starts at the check at WAVE_START and slows as it spreads (ease-out quad, like a ripple on calm water).
// Line 1 is uncovered over RING_DUR; the same wave then rolls into "Well done!" and spreads from its middle over LINE2_DUR.
const WAVE_START = 0.5, RING_DUR = 1.3, LINE2_DUR = 0.6 // s: when the words start, how long line 1 takes, then "Well done!"
const easeInv = (f) => 1 - Math.sqrt(1 - Math.min(f, 0.999)) // when an ease-out-quad front reaches fraction f of its reach
// How far each ring spreads (x the check's size). The first three are yesterday's; the last three keep going out
// across the sentence as it is revealed (Lee, Dec 12: "more ripples and wider expansion").
const RING_SPREAD = [3.6, 4.6, 5.6] // the original three small rings (Lee, Dec 12: "keep the ripple smaller like it was before")
function DoneCheck({ anim, ringsOn, checkRef }) {
  // Every ring is different every time, like real water (Lee, Dec 11: "nature is random"): each ring is made of a few
  // broken, overlapping strokes with random lengths, gaps, strength and a slightly different oval, so it is strong
  // in some places and gone in others, with no pattern.
  const [rings] = useState(() => RING_SPREAD.map((spread) => {
    // thin, broken line (Lee liked how the thin ones worked with the thick ones: kept as they were)
    const dash = []
    let left = 100
    while (left > 0) {
      const on = Math.min(left, 2 + Math.random() ** 2 * 30); left -= on
      const off = Math.min(left, 4 + Math.random() ** 1.5 * 34); left -= off
      dash.push(on.toFixed(1), off.toFixed(1))
    }
    const rx = 10 + Math.random() * 2, ry = 9.4 + Math.random() * 2
    const thin = { dash: dash.join(' '), off: (Math.random() * 100).toFixed(1), o: (0.2 + Math.random() * 0.6).toFixed(2),
      rx: rx.toFixed(2), ry: ry.toFixed(2), rot: Math.round(Math.random() * 180), w: (0.7 + Math.random() * 0.7).toFixed(2) }
    // thick pieces that swell and then thin out to a fine point at each end, like a snake's tail (Lee, Dec 11):
    // the widest part sits off-center, so one end tapers long and the other short
    const tails = Array.from({ length: 2 + Math.floor(Math.random() * 3) }, () => {
      const a0 = Math.random() * Math.PI * 2, span = (0.35 + Math.random() * 1.2), wmax = (0.5 + Math.random() * 0.9) * Math.min(1, 5.6 / spread) // wide rings keep tails as fine as the small ones
      const k = 0.55 + Math.random() * 1.2, N = 24, out = [], inn = []
      for (let n = 0; n <= N; n++) {
        const t = n / N, th = a0 + span * t
        const w = wmax * Math.sin(Math.PI * t ** k) ** 1.4
        const x = rx * Math.cos(th), y = ry * Math.sin(th), r = Math.hypot(x, y)
        out.push(`${(x * (1 + w / 2 / r)).toFixed(2)} ${(y * (1 + w / 2 / r)).toFixed(2)}`)
        inn.push(`${(x * (1 - w / 2 / r)).toFixed(2)} ${(y * (1 - w / 2 / r)).toFixed(2)}`)
      }
      return { d: `M${out.join(' L')} L${inn.reverse().join(' L')}Z`, o: (0.45 + Math.random() * 0.55).toFixed(2) }
    })
    return { thin, tails }
  }))
  // each ring also spreads a little more or less, and starts turned its own way (picked once, so it never jumps)
  const [spin] = useState(() => RING_SPREAD.map(() => ({ '--jit': (0.85 + Math.random() * 0.3).toFixed(2), '--tilt': `${Math.round(Math.random() * 360)}deg` })))
  return (
    <span ref={checkRef} className={`done-check ${anim ? 'done-check-play' : ''}`} aria-hidden="true">
      {ringsOn && rings.map((layers, i) => (
        <span key={i} className="done-ring" style={spin[i]}>
          <svg viewBox="-12 -12 24 24" width="100%" height="100%" fill="none" stroke="currentColor" overflow="visible">
            <ellipse rx={layers.thin.rx} ry={layers.thin.ry} transform={`rotate(${layers.thin.rot})`} pathLength="100" strokeWidth={layers.thin.w}
              vectorEffect="non-scaling-stroke" strokeDasharray={layers.thin.dash} strokeDashoffset={layers.thin.off} strokeOpacity={layers.thin.o} strokeLinecap="round" />
            {layers.tails.map((t, j) => <path key={j} d={t.d} fill="currentColor" fillOpacity={t.o} stroke="none" />)}
          </svg>
        </span>
      ))}
      {ringsOn && <span className="done-drop" />}
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
        className="done-tick relative block overflow-visible">
        <path d="m5 12.5 4.5 4.5L19 7.5" pathLength="1" />
      </svg>
    </span>
  )
}

function DoneLine({ both, shift = 0 }) { // shift: seconds to wait first (Fishing trip: until the cards have appeared)
  const anim = useDoneAnim(both)
  // The drop and its rings play once a day, the first time the day's readings are complete; the words flow in on every
  // visit (Lee, Dec 12). Remembered on this phone.
  const [ringsOn] = useState(() => {
    if (!anim) return false
    const today = dayKey(new Date())
    try {
      if (localStorage.getItem('bpdiary.doneRings') === today) return false
      localStorage.setItem('bpdiary.doneRings', today)
    } catch { /* private mode: just play them */ }
    return true
  })
  const lineRef = useRef(null), checkRef = useRef(null)
  useLayoutEffect(() => {
    if (!anim || !lineRef.current || !checkRef.current) return
    const o = checkRef.current.getBoundingClientRect(), ox = o.left + o.width / 2, oy = o.top + o.height / 2
    const set = (el, t) => el.style.setProperty('--dl', `${t.toFixed(3)}s`)
    const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }
    const l1 = [...lineRef.current.querySelectorAll('[data-wave="1"]')].map((el) => { const [x, y] = mid(el); return { el, x, y, d: Math.hypot(x - ox, y - oy) } })
    // the reveal's reach: a little past the farthest letter, so the edge is still moving as it passes the full stop
    const reach = Math.max(160, ...l1.map((c) => c.d * 1.12))
    let end1 = WAVE_START + shift, y1 = oy
    for (const c of l1) { const t = WAVE_START + shift + RING_DUR * easeInv(c.d / reach); set(c.el, t); end1 = Math.max(end1, t); y1 = c.y }
    const l2 = [...lineRef.current.querySelectorAll('[data-wave="2"]')]
    if (l2.length) {
      // the same wave rolls on down: it reaches the middle of "Well done!" just before line 1 settles, then spreads both ways
      const a = l2[0].getBoundingClientRect(), z = l2[l2.length - 1].getBoundingClientRect(), mx = (a.left + z.right) / 2
      const pts = l2.map((el) => { const [x, y] = mid(el); return { el, d: Math.hypot(x - mx, y - y1) } })
      const reach2 = Math.max(...pts.map((c) => c.d)) * 1.15
      for (const c of pts) set(c.el, end1 - 0.15 + LINE2_DUR * easeInv(c.d / reach2))
    }
  }, [anim, shift])
  const letters = (text, line) => anim
    ? <><span className="sr-only">{text}</span><span aria-hidden="true">{[...text].map((c, i) => <span key={i} className="rip-ch" data-wave={line}>{c}</span>)}</span></>
    : text
  return (
    <p ref={lineRef} className={`m-0 mt-4 text-center text-[min(1.125rem,5.2vw)] font-semibold text-done ${anim ? 'done-play' : ''}`} data-testid="done-line"
      style={shift ? { '--done-shift': `${shift}s` } : undefined}>
      {/* The words sit on the center line (so "Well done!" lines up under them); the check hangs to their left */}
      <span className="relative inline-block whitespace-nowrap">
        <span className="absolute bottom-0 right-full top-0 mr-1.5 flex items-center"><DoneCheck anim={anim} ringsOn={ringsOn} checkRef={checkRef} /></span>
        <span>{both ? letters('Today’s readings are complete.', '1') : <>Evening reading done.</>}</span></span>
      {both && <span className="block">{letters('Well done!', '2')}</span>}
    </p>
  )
}

const isDaytime = (ts) => { const h = new Date(ts).getHours(); return h >= 5 && h < 17 }

/** Today's two readings: sun/moon icon, then a green "Done" or amber "Pending" pill. */
function NextReading({ latest, readings, reminders, now, readOnly, who, onLog, onEdit }) {
  const allDone = latest.morning && latest.evening
  const pill = 'inline-flex max-w-full items-center gap-1.5 rounded-full border-2 px-3 py-0.5 text-lg font-extrabold'
  return (
    <section aria-labelledby="next-h" className="rounded-3xl bg-card p-5 elev">
      <h2 id="next-h" className={allDone ? 'm-0 mb-3 text-2xl font-extrabold' : 'sr-only'}>
        {allDone ? 'Today’s readings are complete' : 'Today’s readings'}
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

/** The top row of the latest reading, the same in every look (Lee, Dec 12: "the same wording and format across all views"):
 *  "Latest reading" on the left, the time (or "Yesterday") and a sun or moon on the right, on one line; another day adds
 *  one centered line under it with the day, date and time. */
function LatestRow({ last, now }) {
  return (
    <>
      <span className="flex items-center justify-between gap-3 text-left max-[360px]:gap-2">
        <span className="whitespace-nowrap text-lg font-bold text-ink-soft max-[360px]:text-[min(1.125rem,5.6vw)]">Latest reading</span>
        <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-lg font-semibold text-ink-soft max-[360px]:text-[min(1.125rem,5.6vw)]" data-testid="reading-ago">
          {last.date === dayKey(now) ? fmtTime(new Date(last.ts)) : daysAgo(last, now)}
          {isDaytime(last.ts) ? <SunSolidIcon size={20} className="text-sun" /> : <MoonSolidIcon size={20} />}
        </span>
      </span>
      {last.date !== dayKey(now) && (
        <span className="mt-1 block whitespace-nowrap text-center text-lg text-ink-soft max-[360px]:text-[min(1.125rem,5.8vw)]" data-testid="reading-when">
          {dayAndTime(last, now)}
        </span>
      )}
    </>
  )
}

/** Rose / Slate Today (Lee's video, Dec 12): "LATEST READING", the big number with mmHg, the status in a colored box,
 *  the one main button, then three big shortcut tiles. Everything else stays in "More for today" below. */
function SimpleReading({ last, cat, now, readOnly, fam, nextSession, latestToday, nextDue, restPlan, onBegin, onOpenReading, onTab, onReminders, onShare }) {
  const [sit, setSit] = useState(false)
  return (
    <div className="space-y-4" data-testid="reading-card">
      {readOnly && <div className="flex justify-center"><SyncBadge plain status={fam.status} /></div>}
      {last ? (
        <button type="button" onClick={() => onOpenReading(last)} data-testid="latest-reading"
          aria-label={`Latest reading: ${last.sys} over ${last.dia} millimeters of mercury, ${cat.label}, ${whenLabel(last, now)}. Show details.`}
          className="block w-full rounded-3xl text-center transition active:scale-[.99]">
          <LatestRow last={last} now={now} />
          <span className="look-hero mt-1 block font-extrabold leading-none tabular-nums">{last.sys} / {last.dia}</span>
          <span className="-mt-0.5 block pr-[8%] text-right text-lg font-semibold text-ink-soft">mmHg</span>
          {/* The status in a soft colored box: icon in a circle, the word, and the plain line under it */}
          <span className={`mt-3 flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left ${cat.card}`} data-testid="status-line">
            <span className="look-status-dot flex size-12 shrink-0 items-center justify-center rounded-full"><StatusIcon name={cat.icon} size={28} /></span>
            <span className="min-w-0">
              <span className="block text-xl font-extrabold leading-tight">{cat.label}</span>
              {cat.plain && <span className="block text-lg leading-snug">{cat.plain}</span>}
            </span>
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

      {!readOnly && (nextSession ? (
        <div>
          {nextSession === 'evening' && latestToday.morning && (
            <p className="m-0 mb-2 flex items-center justify-center gap-1.5 whitespace-nowrap text-base font-semibold text-done" data-testid="session-done">
              <CheckIcon size={20} /> Morning reading done
            </p>
          )}
          <button type="button" data-testid="begin-reading" onClick={() => onBegin(nextSession)}
            className={`look-cta ${nextDue ? 'is-due' : ''} flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl px-2 text-xl font-extrabold leading-tight transition active:scale-[.98] max-[360px]:text-[min(1.25rem,6vw)]`}>
            {nextSession === 'morning' ? <SunSolidIcon size={22} className="shrink-0" /> : <MoonSolidIcon size={22} className="shrink-0" />}
            <span className="whitespace-nowrap">Begin {SESSION[nextSession].toLowerCase()} reading</span>
          </button>
          <p className="m-0 mt-2 text-center text-lg text-ink-soft">{restPlan === 'aha' ? 'Five' : 'Two'} quiet minutes of rest first.</p>
        </div>
      ) : (
        <DoneLine both={!!latestToday.morning} />
      ))}

      <SimpleTiles readOnly={readOnly} onTab={onTab} onReminders={onReminders} onShare={onShare} onTips={() => setSit(true)} />
      {sit && <HowToSitSheet onClose={() => setSit(false)} />}
    </div>
  )
}

/** The three big shortcut tiles (History, Tips: how to sit, Reminders; family phones: Share).
 *  Shared by both simple styles so their buttons stay the same (Lee, Dec 12: "I don't want too much variation"). */
function SimpleTiles({ readOnly, onTab, onReminders, onShare, onTips, glass }) {
  // Nature: see-through glass tiles, like the cards, so the painting stays calm (Lee, Dec 12)
  const tile = `flex min-h-[7.5rem] min-w-0 flex-col items-center justify-start gap-1 rounded-2xl border-2 border-line px-1 pb-2.5 pt-3.5 text-center transition active:scale-[.97] ${glass ? 'tile-glass' : 'bg-card'}`
  return (
    <>{/* Three big shortcuts, as in the video: History, How to sit (tips), Reminders (family phones: Share) */}
      <div className="grid grid-cols-3 gap-2.5 max-[360px]:gap-2" data-testid="simple-tiles">
        <button type="button" className={tile} onClick={() => onTab?.('history')}>
          <HeartIcon size={32} stroke={1.8} className="text-ink" />
          <span className="text-[min(1.125rem,4.5vw)] font-extrabold leading-tight">History</span>
          <span className="text-[min(0.875rem,3.8vw)] leading-tight text-ink-soft">Past readings</span>
        </button>
        <button type="button" className={tile} onClick={onTips}>
          <BulbIcon size={32} stroke={1.8} className="text-ink" />
          <span className="text-[min(1.125rem,4.5vw)] font-extrabold leading-tight">Tips</span>
          <span className="text-[min(0.875rem,3.8vw)] leading-tight text-ink-soft">How to sit</span>
        </button>
        {readOnly ? (
          <button type="button" className={tile} onClick={onShare}>
            <ShareIcon size={32} stroke={1.8} className="text-ink" />
            <span className="text-[min(1.125rem,4.5vw)] font-extrabold leading-tight">Share</span>
            <span className="text-[min(0.875rem,3.8vw)] leading-tight text-ink-soft">Send readings</span>
          </button>
        ) : (
          <button type="button" className={tile} onClick={onReminders}>
            <BellIcon size={32} stroke={1.8} className="text-ink" />
            <span className="text-[min(1.125rem,4.5vw)] font-extrabold leading-tight">Reminders</span>
            <span className="text-[min(0.875rem,3.8vw)] leading-tight text-ink-soft">Morning, evening</span>
          </button>
        )}
      </div></>
  )
}

const greeting = (now) => { const h = now.getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }

/** Fishing trip Today (Lee's third video, Dec 12): one white "Blood Pressure" card on the painting (the time, the big
 *  navy number, mmHg, the status word in its color with its icon, and the plain line), then the same main button
 *  and three tiles as every other look. */
function FishingReading({ last, cat, now, readOnly, fam, nextSession, latestToday, nextDue, restPlan, onBegin, onOpenReading, onTab, onReminders, onShare }) {
  const [sit, setSit] = useState(false)
  return (
    <div className="space-y-3.5" data-testid="reading-card">
      {readOnly && <div className="flex justify-center"><SyncBadge plain status={fam.status} /></div>}
      {/* No box: the reading sits right on the painting, with a soft halo so it stays easy to read (Lee, Dec 12) */}
      <div className="fish-on-art fish-open fish-scrim">
        {last ? (
          <button type="button" onClick={() => onOpenReading(last)} data-testid="latest-reading"
            aria-label={`Latest reading: ${last.sys} over ${last.dia} millimeters of mercury, ${cat.label}, ${whenLabel(last, now)}. Show details.`}
            className="block w-full rounded-3xl px-4 pb-4 pt-3.5 text-center transition active:scale-[.99]">
            <LatestRow last={last} now={now} />
            <span className="look-hero mt-2 block font-extrabold leading-none tabular-nums">{last.sys} / {last.dia}</span>
            <span className="mt-2.5 block text-lg font-semibold leading-none text-ink-soft">mmHg</span>
            <span className="fish-status mt-2 block" data-testid="status-line">
              {/* The word itself sits on the center line; its icon hangs beside it without pushing it over (Lee, Dec 12: balance) */}
              <span className={`relative inline-block text-[min(1.75rem,8vw)] font-extrabold leading-tight ${cat.tint}`}>
                {cat.label}<span className="absolute bottom-0 left-full top-0 ml-1.5 flex items-center"><StatusIcon name={cat.icon} size={26} /></span>
              </span>
              {cat.plain && <span className="mt-0.5 block text-lg text-ink-soft">{cat.plain}</span>}
            </span>
          </button>
        ) : (
          <div className="px-4 py-5 text-center">
            <p className="m-0 text-2xl font-extrabold">No readings yet</p>
            <p className="m-0 mt-1 text-xl">{readOnly ? 'Readings will appear here as soon as they’re logged.' : 'Log your first reading below. It will show up right here.'}</p>
          </div>
        )}
      </div>

      {!readOnly && (nextSession ? (
        <div>
          {nextSession === 'evening' && latestToday.morning && (
            <p className="fish-on-art m-0 mb-2 flex items-center justify-center gap-1.5 whitespace-nowrap text-base font-semibold text-done" data-testid="session-done">
              <CheckIcon size={20} /> Morning reading done
            </p>
          )}
          <button type="button" data-testid="begin-reading" onClick={() => onBegin(nextSession)}
            className={`look-cta ${nextDue ? 'is-due' : ''} flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl px-2 text-xl font-extrabold leading-tight transition active:scale-[.98] max-[360px]:text-[min(1.25rem,6vw)]`}>
            {nextSession === 'morning' ? <SunSolidIcon size={22} className="shrink-0" /> : <MoonSolidIcon size={22} className="shrink-0" />}
            <span className="whitespace-nowrap">Begin {SESSION[nextSession].toLowerCase()} reading</span>
          </button>
          <p className="fish-on-art m-0 mt-2 text-center text-lg font-semibold text-ink">{restPlan === 'aha' ? 'Five' : 'Two'} quiet minutes of rest first.</p>
        </div>
      ) : (
        <div className="fish-on-art fish-open fish-scrim px-3 pb-3"><DoneLine both={!!latestToday.morning} shift={2.6} /></div>
      ))}

      <div className="fish-later"><SimpleTiles readOnly={readOnly} onTab={onTab} onReminders={onReminders} onShare={onShare} onTips={() => setSit(true)} /></div>
      {sit && <HowToSitSheet onClose={() => setSit(false)} />}
    </div>
  )
}

/** Simple blue Today (Lee's second video, Dec 12): one "Latest Reading" card (number, mmHg | date • time, then the
 *  status row), then the same main button and three tiles as Simple lavender (Lee: "I don't want too much variation").
 *  Everything else stays in "More for today" below. */
function SlateReading({ last, cat, now, readOnly, fam, nextSession, latestToday, nextDue, restPlan, onBegin, onOpenReading, onTab, onReminders, onShare }) {
  const [sit, setSit] = useState(false)
  return (
    <div className="space-y-3.5" data-testid="reading-card">
      {readOnly && <div className="flex"><SyncBadge plain status={fam.status} /></div>}
      <div className="slate-card rounded-3xl border border-line bg-card elev">
        {last ? (
          <button type="button" onClick={() => onOpenReading(last)} data-testid="latest-reading"
            aria-label={`Latest reading: ${last.sys} over ${last.dia} millimeters of mercury, ${cat.label}, ${whenLabel(last, now)}. Show details.`}
            className="block w-full rounded-3xl px-4 pb-4 pt-3.5 text-left transition active:scale-[.99]">
            <LatestRow last={last} now={now} />
            <span className="look-hero mt-1 block text-center font-extrabold leading-none tabular-nums">{last.sys} / {last.dia}</span>
            <span className="mt-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-base font-semibold text-ink-soft" data-testid="reading-ago">
              <span className="whitespace-nowrap">mmHg</span>
            </span>
            <span className="mt-3.5 block h-px bg-line" aria-hidden="true" />
            <span className="slate-status mt-3.5 flex items-center gap-3" data-testid="status-line">
              <span className={`slate-dot flex size-11 shrink-0 items-center justify-center rounded-full ${cat.card}`}><StatusIcon name={cat.icon} size={24} /></span>
              <span className="min-w-0">
                <span className={`block text-lg font-extrabold leading-snug ${cat.tint}`}>{cat.label}{cat.plain && <span className="font-bold"> — {cat.plain}</span>}</span>
              </span>
            </span>
          </button>
        ) : (
          <div className="px-4 py-5 text-center">
            <p className="m-0 text-2xl font-extrabold">No readings yet</p>
            <p className="m-0 mt-1 text-xl">{readOnly ? 'Readings will appear here as soon as they’re logged.' : 'Log your first reading below. It will show up right here.'}</p>
          </div>
        )}
      </div>

      {!readOnly && (nextSession ? (
        <div>
          {nextSession === 'evening' && latestToday.morning && (
            <p className="m-0 mb-2 flex items-center justify-center gap-1.5 whitespace-nowrap text-base font-semibold text-done" data-testid="session-done">
              <CheckIcon size={20} /> Morning reading done
            </p>
          )}
          <button type="button" data-testid="begin-reading" onClick={() => onBegin(nextSession)}
            className={`look-cta ${nextDue ? 'is-due' : ''} flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl px-2 text-xl font-extrabold leading-tight transition active:scale-[.98] max-[360px]:text-[min(1.25rem,6vw)]`}>
            {nextSession === 'morning' ? <SunSolidIcon size={22} className="shrink-0" /> : <MoonSolidIcon size={22} className="shrink-0" />}
            <span className="whitespace-nowrap">Begin {SESSION[nextSession].toLowerCase()} reading</span>
          </button>
          <p className="m-0 mt-2 text-center text-lg text-ink-soft">{restPlan === 'aha' ? 'Five' : 'Two'} quiet minutes of rest first.</p>
        </div>
      ) : (
        <DoneLine both={!!latestToday.morning} />
      ))}
      <SimpleTiles readOnly={readOnly} onTab={onTab} onReminders={onReminders} onShare={onShare} onTips={() => setSit(true)} />
      {sit && <HowToSitSheet onClose={() => setSit(false)} />}
    </div>
  )
}

export default function TodayView({
  name, now, readings, latestToday, settings, dark, readOnly, fam, streak, verseUnlocked,
  alertsKey, toast, onLog, onBegin, onEdit, onReminders, onShare, onAbout, onOpenVerse, onOpenReading, onRestPlan, rescueSlot,
  simple, look, onTab,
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
  const [sit, setSit] = useState(false) // Nature: the Tips tile opens How to sit
  const nextDue = !!nextSession && now >= timeToday(settings.reminders?.[nextSession] || (nextSession === 'morning' ? '08:00' : '20:00'))

  // Fishing trip: the cards under the reading slide softly into place as they scroll into view (Lee, Dec 12)
  const todayRef = useRef(null)
  useEffect(() => {
    if (look !== 'fishing' || !todayRef.current) return undefined
    const els = [...todayRef.current.querySelectorAll('.fish-later')]
    if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('is-in')); return undefined }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) }
    }), { rootMargin: '0px 0px -12% 0px', threshold: 0.12 })
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [look])

  // Sunday: last week's report sits at the top of Today until "Done for this week" (Lee, Dec 13)
  const [weeklyTick, setWeeklyTick] = useState(0)
  const showWeekly = useMemo(() => weeklyOnToday(now, weeklyReport(readings, now)), [now, readings, weeklyTick]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    // Fishing trip and Sky paintings: the painting shows alone for 0.7 s, then everything on Today fades in over 2.6 s,
    // every visit (Lee, Dec 12). The simple looks have no painting, so they show at once.
    <section ref={todayRef} aria-labelledby="today-h" className={`space-y-4 ${look === 'fishing' || !simple ? 'today-reveal' : ''}`}>
      {/* No visible app name on Today: the painting and the reading speak for themselves (Lee, Dec 10). Screen readers still hear the date. */}
      {/* Keep the title's space so the reading stays below the moon, with open sky where the name was */}
      {look === 'fishing' ? (
        // Fishing trip (Lee's third video, Dec 12): a greeting on the painting, centered
        <div className="fish-scrim pt-1 text-center">
          <h1 id="today-h" tabIndex={-1} className="fish-on-art m-0 font-sans text-[min(1.75rem,8vw)] font-extrabold leading-tight">
            <span className="sr-only">Today, {fmtFullDate(now)}. </span>{greeting(now)}{name ? `, ${name}` : ''}
          </h1>
          <p className="fish-on-art m-0 mt-0.5 text-lg font-semibold text-ink-soft">Here’s your overview for today</p>
        </div>
      ) : simple && look === 'slate' ? (
        // Simple blue (Lee's second video, Dec 12): the title on the left with a short line under it
        <div className="pt-1">
          <h1 id="today-h" tabIndex={-1} className="look-title m-0 font-extrabold leading-tight"><span className="sr-only">Today, {fmtFullDate(now)}</span><span aria-hidden="true">Today</span></h1>
          <p className="m-0 mt-0.5 text-lg text-ink-soft" aria-hidden="true">Your blood pressure overview</p>
        </div>
      ) : simple ? (
        // Simple lavender (Lee's video, Dec 12): a plain title, and the date under it (orientation for a senior)
        <div className="pt-1 text-center">
          <h1 id="today-h" tabIndex={-1} className="look-title m-0 font-extrabold leading-tight"><span className="sr-only">Today, {fmtFullDate(now)}</span><span aria-hidden="true">Today</span></h1>
          <p className="m-0 mt-0.5 text-lg text-ink-soft" aria-hidden="true">{fmtFullDate(now)}</p>
        </div>
      ) : (
        <div className="pt-1">
          <div aria-hidden="true" className="h-[min(2.3rem,11.5vw)]" />
          <h1 id="today-h" tabIndex={-1} className="sr-only">Today, {fmtFullDate(now)}</h1>
        </div>
      )}

      {showWeekly && (
        <WeeklyReport readings={readings} now={now} name={name} self={!readOnly} target={settings.target}
          onHistory={() => onTab?.('history')} onDone={() => setWeeklyTick((n) => n + 1)} />
      )}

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

      {look === 'fishing' ? (
        <FishingReading last={last} cat={cat} now={now} readOnly={readOnly} fam={fam} nextSession={nextSession} latestToday={latestToday}
          nextDue={nextDue} restPlan={settings.restPlan} onBegin={onBegin} onOpenReading={onOpenReading}
          onTab={onTab} onReminders={onReminders} onShare={onShare} />
      ) : simple && look === 'slate' ? (
        <SlateReading last={last} cat={cat} now={now} readOnly={readOnly} fam={fam} nextSession={nextSession} latestToday={latestToday}
          nextDue={nextDue} restPlan={settings.restPlan}
          onBegin={onBegin} onOpenReading={onOpenReading} onTab={onTab} onReminders={onReminders} onShare={onShare} />
      ) : simple ? (
        <SimpleReading last={last} cat={cat} now={now} readOnly={readOnly} fam={fam} nextSession={nextSession} latestToday={latestToday}
          nextDue={nextDue} restPlan={settings.restPlan} onBegin={onBegin} onOpenReading={onOpenReading}
          onTab={onTab} onReminders={onReminders} onShare={onShare} />
      ) : (<>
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
              <span className={`relative inline-block whitespace-nowrap font-extrabold ${cat.tint}`}>
                <span className="absolute bottom-0 right-full top-0 mr-1 flex items-center"><StatusIcon name={cat.icon} size={20} /></span>{cat.label}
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
          // Two lines (Lee, Dec 11): "✓ Today's readings are complete." then "Well done!", the check level with "Today"
          <DoneLine both={!!latestToday.morning} shift={2.6} />
        ))}
      </div>

      </>)}

      {/* Nature gets the same three tiles as the simple styles, under the main button (Lee, Dec 12: same buttons everywhere) */}
      {!simple && (
        <>
          <SimpleTiles glass readOnly={readOnly} onTab={onTab} onReminders={onReminders} onShare={onShare} onTips={() => setSit(true)} />
          {sit && <HowToSitSheet onClose={() => setSit(false)} />}
        </>
      )}

      {last && readOnly && fam.following && (
        <ReactionBar reading={last} who={name} mine={fam.myReactions[last.id] || null} onReact={fam.react} toast={toast} />
      )}

      {/* Everything else for today, tucked away so Today shows one reading, its status and one button */}
      <Fold id="today-more" headingId="today-more-h" title="More for today"
        summary={readOnly ? 'Next reading, reminders, about' : 'Morning and evening, log without resting, rest timer, reminders, streak'}
        className={`mt-2 ${look === 'fishing' ? 'fish-later' : ''}`} bodyClass="space-y-4 px-4 pb-5">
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

      {/* Simple styles: a warm word to finish, as in Lee's video (with her streak when she has one) */}
      {simple && look === 'rose' && (
        <p className="m-0 pt-1 text-center text-lg leading-snug" data-testid="simple-cheer">
          <span className="font-bold"><HeartIcon size={20} className="look-heart mr-1.5 inline-block align-[-0.2em] text-brand" />Small steps. Big difference.</span>
          <span className="block text-ink-soft">{streak > 1 ? `${streak} days in a row. You’re doing great.` : 'You’re doing great.'}</span>
        </p>
      )}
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

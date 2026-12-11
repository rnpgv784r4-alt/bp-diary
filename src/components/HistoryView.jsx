import { EMOJI, ReactionChips } from './Reactions.jsx'
import StatusChip from './StatusChip.jsx'
import { useMemo, useState } from 'react'
import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import { addDays, fmtFullDate, fmtMonthDay, fmtTime, keyToDate, startOfDay } from '../lib/dates.js'
import { tagLabel } from '../lib/summaryText.js'
import BpChart, { BottomMark, TopMark } from './BpChart.jsx'
import { ChevronIcon, MoonSolidIcon, SunSolidIcon } from './Icons.jsx'
import { bestStreak } from '../lib/streak.js'
import { checkAvg } from '../lib/checks.js'

/** Stops on the zoom dial: slide or tap − / + to show fewer or more days. */
const RANGES = [
  { id: 'd3', label: '3 days', days: 3 },
  { id: 'week', label: '7 days', days: 7 },
  { id: 'd14', label: '2 weeks', days: 14 },
  { id: 'month', label: 'Month', days: 30 },
  { id: 'd90', label: '3 months', days: 90 },
  { id: 'd180', label: '6 months', days: 180 },
  { id: 'year', label: 'Year', days: 365 },
]
const AVG_WORD = { d3: '3-day', week: 'Weekly', d14: '2-week', month: 'Monthly', d90: '3-month', d180: '6-month', year: 'Yearly' }
const DAY = 86400000
const SESSION = { morning: 'Morning', evening: 'Evening' }

function rangeText(start, end) {
  const sameYear = start.getFullYear() === end.getFullYear()
  const a = start.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })
  const b = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return `${a} – ${b}`
}

function Stars() {
  // Night only: a few static, decorative stars, kept clear of text and the graph
  return (
    <svg aria-hidden="true" width="72" height="44" viewBox="0 0 72 44" className="hidden shrink-0 dark:block">
      {[[14, 26, 3.2], [40, 10, 4], [62, 30, 2.6]].map(([x, y, r]) => (
        <path key={x} fill="#fff6d8" d={`M${x} ${y - r * 2} L${x + r * .5} ${y - r * .5} L${x + r * 2} ${y} L${x + r * .5} ${y + r * .5} L${x} ${y + r * 2} L${x - r * .5} ${y + r * .5} L${x - r * 2} ${y} L${x - r * .5} ${y - r * .5} Z`} />
      ))}
    </svg>
  )
}

export default function HistoryView({ readings, now, onOpenReading, reactions = {}, myReactions = {}, target }) {
  const best = useMemo(() => bestStreak(readings), [readings])
  const [rangeId, setRangeId] = useState('week')
  const [selected, setSelected] = useState(null)
  const range = RANGES.find((r) => r.id === rangeId)

  const start = startOfDay(addDays(now, -(range.days - 1)))
  const end = new Date(startOfDay(addDays(now, 1)).getTime() - 1)

  // One filtered list drives the chart, the average and the log, so they always agree.
  const list = useMemo(
    () => readings
      .filter((r) => { const t = Date.parse(r.ts); return t >= start.getTime() && t <= end.getTime() })
      .sort((a, b) => a.ts.localeCompare(b.ts)),
    [readings, start.getTime(), end.getTime()], // eslint-disable-line react-hooks/exhaustive-deps
  )

  // One point per day (up to 3 months), or per week beyond that, so the chart stays readable
  // at any zoom. Each point is the average of that day's checks (two readings a minute apart count once).
  const aggregated = range.days > 90
  const points = useMemo(() => {
    const buckets = new Map()
    for (const r of list) {
      const i = aggregated ? Math.floor((Date.parse(r.ts) - start.getTime()) / (7 * DAY)) : r.date
      if (!buckets.has(i)) buckets.set(i, [])
      buckets.get(i).push(r)
    }
    return [...buckets.entries()].map(([i, rs]) => {
      const from = aggregated ? new Date(start.getTime() + i * 7 * DAY) : keyToDate(i)
      const to = aggregated ? new Date(Math.min(from.getTime() + 6 * DAY, end.getTime())) : from
      return {
        key: aggregated ? `w${i}` : `d${i}`, t: from.getTime() + (aggregated ? 3.5 : 0.5) * DAY,
        sys: checkAvg(rs, 'sys'), dia: checkAvg(rs, 'dia'), n: rs.length, from, to, readings: rs,
      }
    }).sort((a, b) => a.t - b.t)
  }, [list, aggregated]) // eslint-disable-line react-hooks/exhaustive-deps

  // Lowest and highest reading in view (by the top number)
  const lowest = list.reduce((m, r) => (!m || r.sys < m.sys ? r : m), null)
  const highest = list.reduce((m, r) => (!m || r.sys > m.sys ? r : m), null)
  const rangeIndex = RANGES.findIndex((r) => r.id === rangeId)
  const setRangeAt = (i) => { const r = RANGES[Math.max(0, Math.min(RANGES.length - 1, i))]; setRangeId(r.id); setSelected(null) }
  const sel = points.find((p) => p.key === selected)

  // Log: grouped by full date, newest first
  const days = useMemo(() => {
    const by = new Map()
    ;[...list].reverse().forEach((r) => { if (!by.has(r.date)) by.set(r.date, []); by.get(r.date).push(r) })
    return [...by.entries()]
  }, [list])

  const summary = list.length
    ? `Blood pressure chart, ${rangeText(start, end)}. ${list.length} readings. Average ${checkAvg(list, 'sys')} over ${checkAvg(list, 'dia')}. ` +
      'Each reading is also listed below.'
    : `No readings between ${rangeText(start, end)}.`

  return (
    <section aria-labelledby="hist-h" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 id="hist-h" tabIndex={-1} className="m-0 min-w-0 text-2xl font-extrabold">History</h1>
        <Stars />
      </div>

      {/* Zoom dial: − shows fewer days, + shows more. Same for anyone viewing a shared diary. */}
      <div className="rounded-2xl bg-card p-3 elev">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setRangeAt(rangeIndex - 1)} disabled={rangeIndex === 0}
            aria-label="Show fewer days"
            className="flex size-[min(3.5rem,15vw)] shrink-0 items-center justify-center rounded-xl border-2 border-line-strong text-3xl font-extrabold text-ink transition active:scale-95 disabled:opacity-35">−</button>
          <div className="min-w-0 flex-1 text-center">
            <p className="m-0 text-[min(0.85rem,4vw)] font-bold uppercase tracking-wide text-ink-soft">Showing</p>
            <p className="m-0 whitespace-nowrap text-[min(1.5rem,7vw)] font-extrabold" aria-live="polite">{range.label}</p>
          </div>
          <button type="button" onClick={() => setRangeAt(rangeIndex + 1)} disabled={rangeIndex === RANGES.length - 1}
            aria-label="Show more days"
            className="flex size-[min(3.5rem,15vw)] shrink-0 items-center justify-center rounded-xl border-2 border-line-strong text-3xl font-extrabold text-ink transition active:scale-95 disabled:opacity-35">+</button>
        </div>
        <input type="range" min="0" max={RANGES.length - 1} step="1" value={rangeIndex}
          onChange={(e) => setRangeAt(Number(e.target.value))}
          aria-label="Time range" aria-valuetext={range.label}
          className="zoom-dial mt-3 w-full" />
        <div className="mt-1 flex justify-between text-sm font-bold text-ink-soft" aria-hidden="true">
          <span>3 days</span><span>Month</span><span>Year</span>
        </div>
      </div>

      <div className="text-center">
        <h2 className="m-0 text-2xl font-extrabold">{rangeText(start, end)}</h2>
        {list.length > 0 && (
          <>
            <p className="m-0 mt-1 text-base text-ink-soft">
              {AVG_WORD[rangeId]} Average:{' '}
              <span className="whitespace-nowrap"><b className="tabular-nums text-ink">{checkAvg(list, 'sys')} / {checkAvg(list, 'dia')}</b> mmHg</span>
            </p>
            {/* Lowest, average and highest at a glance */}
            <div className="mt-2 grid grid-cols-3 gap-2">
              {[['Lowest', lowest.sys, lowest.dia], ['Average', checkAvg(list, 'sys'), checkAvg(list, 'dia')], ['Highest', highest.sys, highest.dia]].map(([l, a, b]) => (
                <div key={l} className="rounded-2xl bg-card px-1 py-2 elev">
                  <span className="block text-sm font-bold text-ink-soft">{l}</span>
                  <span className="block text-[min(1.5rem,6vw)] font-extrabold tabular-nums">{a}/{b}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {list.length === 0 ? (
        <div className="rounded-3xl bg-card p-5 text-lg elev">
          {readings.length ? 'No readings in this period. Tap + to show more days.' : 'No readings yet. Your readings will appear here after you log them.'}
        </div>
      ) : (
        <>
        {/* One clean chart card: chart, one-row legend and the tap-to-inspect strip, all on one screen */}
        <div className="rounded-3xl bg-card px-3 pb-3 pt-2 elev">
          {aggregated && (
            <p className="m-0 mb-1 text-base text-ink-soft">Each point is a <b>weekly average</b>. Every reading is listed below.</p>
          )}
          {!aggregated && <p className="m-0 mb-1 text-base text-ink-soft">Each point is <b>that day's average</b>.</p>}
          <BpChart points={points} start={start.getTime()} end={end.getTime()}
            selectedKey={selected} onSelect={setSelected} ariaLabel={summary} />
          {/* legend: shape tells top from bottom, color tells how it compares */}
          <p className="m-0 mt-1 flex flex-nowrap items-center justify-center gap-x-4 whitespace-nowrap text-[min(0.8rem,3.9vw)] font-bold text-ink">
            <span className="inline-flex items-center gap-1.5"><TopMark size={13} />Top number</span>
            <span className="inline-flex items-center gap-1.5"><BottomMark size={13} />Bottom number</span>
          </p>
          <p className="m-0 mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[min(0.8rem,3.9vw)] font-bold text-ink-soft">
            <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-5 rounded-sm border border-line bg-[var(--c-chart-band)]" />Normal zone</span>
            {[['ok', 'Normal'], ['el', 'Elevated'], ['s1', 'High 1'], ['s2', 'High 2']].map(([k, l]) => (
              <span key={k} className="inline-flex items-center gap-1"><span className="inline-block size-3 rounded-full" style={{ background: `var(--c-pt-${k})` }} />{l}</span>
            ))}
          </p>

          {/* selection details: the day (or week) picked, with each reading to open */}
          <div className="mt-2 min-h-11 rounded-2xl bg-paper/60 px-3 py-2" aria-live="polite">
            {sel ? (
              <>
                <p className="m-0 text-lg">
                  <b>{aggregated
                    ? `${fmtMonthDay(sel.from)} – ${fmtMonthDay(sel.to)}`
                    : sel.from.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</b>
                  {' — '}<span className="text-xl font-extrabold tabular-nums">{sel.sys} / {sel.dia}</span> mmHg
                  {sel.n > 1 && <span className="text-base text-ink-soft"> · average of {sel.n} readings</span>}
                </p>
                {!aggregated && (
                  <ul className="m-0 mt-1 list-none space-y-1 p-0">
                    {sel.readings.map((r) => (
                      <li key={r.id}>
                        <button type="button" onClick={() => onOpenReading(r)}
                          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2 text-left text-lg active:bg-sunk">
                          <span>{fmtTime(new Date(r.ts))} · <b className="tabular-nums">{r.sys}/{r.dia}</b>
                            <span className="text-base text-ink-soft">{r.pulse ? ` · Pulse ${r.pulse}` : ' · Pulse not recorded'}</span></span>
                          <span className="shrink-0 text-base font-bold text-brand-ink">Details</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="m-0 py-1 text-base text-ink-soft">Tap a point to see detailed stats and time.</p>
            )}
          </div>
        </div>

        {/* Averages, morning vs evening, target and best streak: their own card under the chart */}
        <div className="rounded-3xl bg-card p-4 elev">
          <p className="m-0 text-lg">
            Average: <b className="tabular-nums">{checkAvg(list, 'sys')}/{checkAvg(list, 'dia')}</b> mmHg from {list.length} {list.length === 1 ? 'reading' : 'readings'}
          </p>
          {/* Morning vs evening averages, target and best streak (restored from the first version) */}
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-3">
            {[['morning', SunSolidIcon, 'Morning'], ['evening', MoonSolidIcon, 'Evening']].map(([s, Icon, label]) => {
              const part = list.filter((r) => r.session === s)
              return (
                <div key={s} className="rounded-2xl border-2 border-line bg-paper p-3">
                  <span className="flex items-center gap-1.5 text-base font-bold">
                    <span aria-hidden="true" className={s === 'morning' ? 'text-sun' : 'text-sage-ink'}><Icon size={20} /></span>
                    {label} avg
                  </span>
                  <span className="block whitespace-nowrap text-[min(1.75rem,7vw)] font-extrabold tabular-nums">
                    {part.length ? `${checkAvg(part, 'sys')}/${checkAvg(part, 'dia')}` : '–'}
                  </span>
                </div>
              )
            })}
          </div>
          <p className="m-0 mt-3 text-base text-ink-soft">
            Target: under {target?.sys ?? 120}/{target?.dia ?? 80} · Best streak: {best} {best === 1 ? 'day' : 'days'}
          </p>
        </div>
        </>
      )}

      {/* The dated log (same readings as the chart) */}
      {days.map(([k, rs], i) => {
        const m = rs.some((r) => r.session === 'morning')
        const e = rs.some((r) => r.session === 'evening')
        const status = m && e ? 'Both done' : m ? 'Morning only' : 'Evening only'
        return (
          <DayGroup key={k} k={k} first={i === 0} title={fmtFullDate(keyToDate(k))}
            status={<span className={`text-lg font-bold ${m && e ? 'text-done-ink' : 'text-ink-soft'}`}>{m && e ? '✓ ' : ''}{status}</span>}
            summary={`${rs.length} ${rs.length === 1 ? 'reading' : 'readings'} · average ${checkAvg(rs, 'sys')}/${checkAvg(rs, 'dia')}`}>
            <ul className="m-0 list-none space-y-3 p-0">
              {rs.map((r) => {
                const c = CATEGORIES[categorize(r.sys, r.dia)]
                const notes = (r.tags || []).map(tagLabel)
                return (
                  <li key={r.id}>
                    <button type="button" onClick={() => onOpenReading(r)}
                      aria-label={`${SESSION[r.session]}, ${fmtTime(new Date(r.ts))}: ${r.sys} over ${r.dia}, ${c.label}${r.pulse ? `, pulse ${r.pulse}` : ''}. Show details.`}
                      className={`block w-full rounded-3xl bg-card p-[min(1.25rem,5vw)] text-left elev transition active:scale-[.99] ${
                        selected === r.id ? 'ring-4 ring-accent/40' : ''
                      }`}>
                      <span className="block">
                        <span className="flex items-start justify-between gap-2 text-lg text-ink-soft">
                          <span className="min-w-0">{SESSION[r.session]} · {fmtTime(new Date(r.ts))}</span>
                          <ChevronIcon size={24} className="mt-0.5 shrink-0" />
                        </span>
                        <span className="mt-1 flex flex-wrap items-baseline gap-x-2">
                          <span className="list-bp font-extrabold leading-none tabular-nums">{r.sys}/{r.dia}</span>
                          <span className="text-lg text-ink-soft">mmHg</span>
                        </span>
                        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg">
                          <StatusChip cat={c} size={18} className="px-3 font-bold" />
                          <span>{r.pulse ? <>Pulse <b>{r.pulse}</b> bpm</> : <span className="text-ink-soft">Pulse not recorded</span>}</span>
                        </span>
                        <span className="mt-1 block text-lg text-ink-soft">{notes.length ? notes.join(' · ') : 'No notes recorded'}</span>
                        <ReactionChips list={reactions[r.id]} className="mt-2" />
                        {myReactions[r.id] && (
                          <span className="mt-2 block text-lg font-bold">You reacted {EMOJI[myReactions[r.id]]}</span>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </DayGroup>
        )
      })}
    </section>
  )
}

/** One day in the log: tap the date to open or close it. The newest day starts open. */
function DayGroup({ k, first, title, status, summary, children }) {
  const [open, setOpen] = useState(first)
  const bodyId = `day-${k}`
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="m-0">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={bodyId}
          className="flex min-h-16 w-full items-center gap-3 rounded-3xl bg-card/70 px-4 py-3 text-left elev transition active:scale-[.99]">
          <span className="min-w-0 flex-1">
            <span className="block text-xl font-extrabold">{title}</span>
            <span className="mt-0.5 flex flex-wrap gap-x-3 text-lg font-normal">{status}<span className="text-ink-soft">{summary}</span></span>
          </span>
          <span aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}><ChevronIcon size={26} /></span>
        </button>
      </h2>
      {open && <div id={bodyId}>{children}</div>}
    </section>
  )
}

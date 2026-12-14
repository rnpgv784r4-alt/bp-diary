import { EMOJI, ReactionChips } from './Reactions.jsx'
import StatusChip from './StatusChip.jsx'
import { useMemo, useState } from 'react'
import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import { addDays, fmtFullDate, fmtMonthDay, fmtTime, keyToDate, startOfDay } from '../lib/dates.js'
import { tagLabel } from '../lib/summaryText.js'
import BpChart, { BottomMark, TopMark } from './BpChart.jsx'
import { ChevronIcon, MoonSolidIcon, SunriseIcon } from './Icons.jsx'
import { bestStreak } from '../lib/streak.js'
import { checkAvg } from '../lib/checks.js'
import { periodStats, readingsIn } from '../lib/periods.js'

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
/** The graph's filter (Dec 13): all readings, or only morning or only evening ones. */
const PARTS = [['all', 'All readings'], ['morning', 'Morning'], ['evening', 'Evening']]

function rangeText(start, end) {
  const sameYear = start.getFullYear() === end.getFullYear()
  const a = start.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })
  const b = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return `${a} – ${b}`
}

export default function HistoryView({ readings, now, onOpenReading, reactions = {}, myReactions = {}, target }) {
  const best = useMemo(() => bestStreak(readings), [readings])
  const [rangeId, setRangeId] = useState('week')
  const [selected, setSelected] = useState(null)
  const [part, setPart] = useState('all') // the graph's filter: all readings, morning or evening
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
  // The graph shows all readings, or only the morning or evening ones (its filter); the cards above always use all.
  const chartList = useMemo(() => (part === 'all' ? list : readingsIn(list, part)), [list, part])
  const am = useMemo(() => periodStats(list, 'morning'), [list])
  const pm = useMemo(() => periodStats(list, 'evening'), [list])
  const points = useMemo(() => {
    const buckets = new Map()
    for (const r of chartList) {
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
  }, [chartList, aggregated]) // eslint-disable-line react-hooks/exhaustive-deps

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

  const partWord = part === 'all' ? '' : `${SESSION[part].toLowerCase()} `
  const summary = chartList.length
    ? `Blood pressure chart${part === 'all' ? '' : `, ${partWord}readings only`}, ${rangeText(start, end)}. ${chartList.length} readings. Average ${checkAvg(chartList, 'sys')} over ${checkAvg(chartList, 'dia')}. ` +
      'Each reading is also listed below.'
    : `No ${partWord}readings between ${rangeText(start, end)}.`
  const pickPart = (p) => { setPart(p); setSelected(null) }

  return (
    <section aria-labelledby="hist-h" className="space-y-4">
      {/* No visible page title: the tab bar already says where she is (Lee, Dec 10). Screen readers still hear it. */}
      <h1 id="hist-h" tabIndex={-1} className="sr-only">History</h1>

      <div className="text-center">
        {/* The dates; the average line moved under the time slider so it stays in view while sliding (Lee, Dec 14) */}
        <div className="hist-head">
          <h2 className="intro-ink m-0 text-2xl font-extrabold" aria-live="polite">{rangeText(start, end)}</h2>
        </div>
        {list.length > 0 && (
          <>
            {/* Lowest, average and highest at a glance */}
            <div className="mt-2 grid grid-cols-3 gap-2">
              {[['Lowest', lowest.sys, lowest.dia], ['Average', checkAvg(list, 'sys'), checkAvg(list, 'dia')], ['Highest', highest.sys, highest.dia]].map(([l, a, b]) => (
                <div key={l} className="card-solid rounded-2xl bg-card px-1 py-2 elev">
                  <span className="stat-label block whitespace-nowrap text-[min(0.875rem,3.7vw)] font-bold text-ink-soft">{l}</span>
                  <span className="block whitespace-nowrap text-[min(1.5rem,5.2vw)] font-extrabold tabular-nums">{a}/{b}</span>
                </div>
              ))}
            </div>
            {/* Morning and evening averages side by side (Dec 13), for the same days as everything above.
                A period with no readings says so; it is never shown as 0. */}
            <div className="mt-2 grid grid-cols-2 gap-2">
              {[['morning', 'Morning', am, SunriseIcon, 'text-sun'], ['evening', 'Evening', pm, MoonSolidIcon, 'text-moon']].map(([k, label, st, Icon, tint]) => (
                <div key={k} role="group" data-testid={`avg-${k}`}
                  aria-label={st.n ? `${label} average ${st.sys} over ${st.dia}, from ${st.n} ${st.n === 1 ? 'reading' : 'readings'}` : `${label} average: not enough data`}
                  className="card-solid flex flex-col items-center rounded-2xl bg-card px-2 py-3 elev">
                  <span className="stat-label flex items-center gap-1.5 whitespace-nowrap text-[min(1rem,4.2vw)] font-bold text-ink-soft" aria-hidden="true">
                    <span className={tint}><Icon size={22} /></span>{label} average
                  </span>
                  {st.n ? (
                    <>
                      <span className="mt-1 block whitespace-nowrap text-[min(2rem,8.4vw)] font-extrabold leading-tight tabular-nums" aria-hidden="true">{st.sys}/{st.dia}</span>
                      <span className="block text-[min(1rem,4.3vw)] text-ink-soft" aria-hidden="true">{st.n} {st.n === 1 ? 'reading' : 'readings'}</span>
                    </>
                  ) : (
                    <span className="mt-2 block text-[min(1.125rem,4.6vw)] font-bold leading-snug text-ink-soft" aria-hidden="true">Not enough data</span>
                  )}
                </div>
              ))}
            </div>
            <p className="intro-ink m-0 mt-2 text-[min(0.95rem,4vw)] leading-snug text-ink-soft">
              Comparing morning and evening readings may help your healthcare provider better understand your blood pressure patterns.
            </p>
          </>
        )}
      </div>

      {/* Time slider, just above the graph: slide left for fewer days, right for more.
          The dates above and the average below it change as it moves. Same for anyone viewing a shared diary. */}
      <div className="px-1">
        <input type="range" min="0" max={RANGES.length - 1} step="1" value={rangeIndex}
          onChange={(e) => setRangeAt(Number(e.target.value))}
          aria-label="Time range" aria-valuetext={range.label}
          className="zoom-dial w-full" />
        <div className="mt-1 flex justify-between text-base font-bold text-ink-soft" aria-hidden="true">
          <span>3 days</span><span>Month</span><span>Year</span>
        </div>
        {/* "Weekly Average: 138 / 85 mmHg" right under the slider, so the period and its average show while sliding (Lee, Dec 14) */}
        {list.length > 0 && (
          <div className="mt-2 text-center">
            {/* plain page text here, not the painting style: below the slider it sits on the page, where the mist color was too faint */}
            <p className="m-0 text-base text-ink-soft" aria-live="polite">
              {AVG_WORD[rangeId]} Average:{' '}
              <span className="whitespace-nowrap"><b className="tabular-nums text-ink">{checkAvg(list, 'sys')} / {checkAvg(list, 'dia')}</b> mmHg</span>
            </p>
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <div className="rounded-3xl bg-card p-5 text-lg elev">
          {readings.length ? 'No readings in this period. Slide right to show more days.' : 'No readings yet. Your readings will appear here after you log them.'}
        </div>
      ) : (
        <>
        {/* One clean chart card: chart, one-row legend and the tap-to-inspect strip, all on one screen */}
        <div className="card-solid rounded-3xl bg-card px-3 pb-3 pt-3 elev">
          {/* Which readings the graph shows (Dec 13): all, only morning or only evening */}
          <div role="group" aria-label="Show on the graph" className="mb-2 grid grid-cols-3 gap-1 rounded-2xl bg-sunk p-1">
            {PARTS.map(([k, l]) => (
              <button key={k} type="button" aria-pressed={part === k} onClick={() => pickPart(k)}
                className={`min-h-11 rounded-xl px-1 text-[min(1.05rem,4.4vw)] font-bold leading-tight transition ${part === k ? 'bg-brand text-on-brand' : 'text-ink'}`}>
                {l}
              </button>
            ))}
          </div>
          {chartList.length ? (
            <BpChart points={points} start={start.getTime()} end={end.getTime()}
              selectedKey={selected} onSelect={setSelected} ariaLabel={summary} />
          ) : (
            <p className="m-0 flex min-h-40 items-center justify-center px-4 text-center text-lg font-bold text-ink-soft" aria-live="polite">
              No {partWord}readings in these days.
            </p>
          )}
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

          <p className="m-0 mt-1 text-center text-[min(0.875rem,3.9vw)] text-ink-soft">
            {aggregated ? <>Each point is a <b>weekly {partWord}average</b>. Every reading is listed below.</> : <>Each point is <b>that day's {partWord}average</b>.</>}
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
        <div className="card-solid rounded-3xl bg-card p-4 elev">
          <p className="m-0 text-lg">
            Average: <b className="tabular-nums">{checkAvg(list, 'sys')}/{checkAvg(list, 'dia')}</b> mmHg from {list.length} {list.length === 1 ? 'reading' : 'readings'}
          </p>
          {/* Morning and evening averages moved up beside the lowest/average/highest cards (Dec 13) */}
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
                      className={`card-solid block w-full rounded-3xl bg-card p-[min(1.25rem,5vw)] text-left elev transition active:scale-[.99] ${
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

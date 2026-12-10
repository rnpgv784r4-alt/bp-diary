import { EMOJI, ReactionChips } from './Reactions.jsx'
import StatusChip from './StatusChip.jsx'
import { useMemo, useState } from 'react'
import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import { addDays, dayKey, fmtFullDate, fmtMonthDay, fmtTime, keyToDate, startOfDay } from '../lib/dates.js'
import { tagLabel } from '../lib/summaryText.js'
import BpChart, { BottomMark, TopMark } from './BpChart.jsx'
import { ChevronIcon, MoonSolidIcon, SunSolidIcon } from './Icons.jsx'
import { bestStreak } from '../lib/streak.js'
import { checkAvg } from '../lib/checks.js'

const RANGES = [
  { id: 'week', label: '7 days', days: 7 },
  { id: 'month', label: 'Month', days: 30 },
  { id: 'year', label: 'Year', days: 365 },
]
const DAY = 86400000
const SESSION = { morning: 'Morning', evening: 'Evening' }
const avg = (l, f) => Math.round(l.reduce((a, r) => a + r[f], 0) / l.length)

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

  // Year view with lots of readings: plot weekly averages so the lines stay readable.
  const aggregated = rangeId === 'year' && list.length > 60
  const points = useMemo(() => {
    if (!aggregated) return list.map((r) => ({ key: r.id, t: Date.parse(r.ts), sys: r.sys, dia: r.dia, reading: r }))
    const buckets = new Map()
    for (const r of list) {
      const i = Math.floor((Date.parse(r.ts) - start.getTime()) / (7 * DAY))
      if (!buckets.has(i)) buckets.set(i, [])
      buckets.get(i).push(r)
    }
    return [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([i, rs]) => {
      const from = new Date(start.getTime() + i * 7 * DAY)
      const to = new Date(Math.min(from.getTime() + 6 * DAY, end.getTime()))
      return { key: `w${i}`, t: from.getTime() + 3.5 * DAY, sys: avg(rs, 'sys'), dia: avg(rs, 'dia'), n: rs.length, from, to }
    })
  }, [list, aggregated]) // eslint-disable-line react-hooks/exhaustive-deps

  const gapMs = aggregated ? 10 * DAY : 30 * 3600000 // a missing day (or week) breaks the line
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
        <h1 id="hist-h" tabIndex={-1} className="page-title m-0 min-w-0 font-extrabold leading-none tracking-tight">History</h1>
        <Stars />
      </div>

      <div role="tablist" aria-label="Time range" className="grid grid-cols-[repeat(auto-fit,minmax(min(4.5rem,100%),1fr))] gap-1 rounded-2xl bg-card p-1.5 elev">
        {RANGES.map((r) => (
          <button key={r.id} type="button" role="tab" aria-selected={rangeId === r.id}
            onClick={() => { setRangeId(r.id); setSelected(null) }}
            className={`min-h-14 rounded-xl px-2 text-lg transition active:scale-[.97] ${
              rangeId === r.id ? 'bg-brand font-extrabold text-on-brand' : 'font-semibold text-ink'
            }`}>
            {r.label}
          </button>
        ))}
      </div>

      <h2 className="m-0 text-2xl font-extrabold">{rangeText(start, end)}</h2>

      {list.length === 0 ? (
        <div className="rounded-3xl bg-card p-5 text-lg elev">
          {readings.length ? 'No readings in this period. Try Month or Year.' : 'No readings yet. Your readings will appear here after you log them.'}
        </div>
      ) : (
        <div className="rounded-3xl bg-card p-4 elev">
          <p className="m-0 mb-2 flex flex-wrap gap-x-5 gap-y-1 text-lg font-bold">
            <span className="inline-flex max-w-full items-center gap-2 text-[var(--c-chart-top)]"><TopMark /><span className="min-w-0">Top number (systolic)</span></span>
            <span className="inline-flex max-w-full items-center gap-2 text-[var(--c-chart-bottom)]"><BottomMark /><span className="min-w-0">Bottom number (diastolic)</span></span>
          </p>
          {aggregated && (
            <p className="m-0 mb-2 text-base text-ink-soft">Each point is a <b>weekly average</b>. Every reading is listed below.</p>
          )}
          <BpChart points={points} start={start.getTime()} end={end.getTime()} gapMs={gapMs}
            selectedKey={selected} onSelect={setSelected} ariaLabel={summary} />

          {/* selection details */}
          <div className="mt-2 min-h-14 rounded-2xl bg-paper/60 px-4 py-3" aria-live="polite">
            {sel ? (
              sel.reading ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="m-0 text-lg">
                    <b>{fmtFullDate(new Date(sel.t))}</b>, {fmtTime(new Date(sel.t))}<br />
                    <span className="text-2xl font-extrabold tabular-nums">{sel.sys}/{sel.dia}</span> mmHg
                    {sel.reading.pulse ? <> · Pulse <b>{sel.reading.pulse}</b> bpm</> : ' · Pulse not recorded'}
                  </p>
                  <button type="button" onClick={() => onOpenReading(sel.reading)}
                    className="min-h-12 rounded-xl bg-brand px-4 text-lg font-bold text-on-brand">Details</button>
                </div>
              ) : (
                <p className="m-0 text-lg">
                  <b>{fmtMonthDay(sel.from)} – {fmtMonthDay(sel.to)}</b>: weekly average{' '}
                  <span className="text-2xl font-extrabold tabular-nums">{sel.sys}/{sel.dia}</span> mmHg ({sel.n} {sel.n === 1 ? 'reading' : 'readings'})
                </p>
              )
            ) : (
              <p className="m-0 text-lg text-ink-soft">Tap a point to see that reading.</p>
            )}
          </div>
          <p className="m-0 mt-3 text-lg">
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

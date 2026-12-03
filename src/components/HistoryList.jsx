import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import { addDays, dayKey, fmtShortDate, fmtTime, keyToDate } from '../lib/dates.js'
import { bestStreak, dayComplete } from '../lib/streak.js'
import { tagLabel } from '../lib/summaryText.js'
import { card } from './ui.js'

const avg = (l, f) => Math.round(l.reduce((a, r) => a + r[f], 0) / l.length)
const bp = (l) => (l.length ? `${avg(l, 'sys')}/${avg(l, 'dia')}` : '–')

export default function HistoryList({ readings, target, onDelete }) {
  const since = dayKey(addDays(new Date(), -6))
  const week = readings.filter((r) => r.date >= since)

  const byDay = {}
  ;[...readings].sort((a, b) => b.ts.localeCompare(a.ts)).forEach((r) => (byDay[r.date] ||= []).push(r))
  const days = Object.keys(byDay).sort().reverse()

  return (
    <section aria-labelledby="hist-h">
      <h1 id="hist-h" tabIndex={-1} className="mb-4 text-2xl font-extrabold">History</h1>

      <div className={`${card} mb-5`}>
        <h2 className="mb-3 text-lg font-extrabold">Last 7 days: average</h2>
        <div className="grid grid-cols-2 gap-3">
          {[['☀️ Morning', 'morning'], ['🌙 Evening', 'evening']].map(([label, s]) => (
            <div key={s} className="rounded-2xl border-2 border-brand-line bg-brand-soft p-3">
              <span className="block text-base font-bold">{label}</span>
              <span className="block text-3xl font-extrabold">{bp(week.filter((r) => r.session === s))}</span>
            </div>
          ))}
        </div>
        <p className="mb-0 mt-3 text-base text-ink-soft">
          Target: under {target.sys}/{target.dia} · Best streak: {bestStreak(readings)} days
        </p>
      </div>

      {!days.length && (
        <div className="py-10 text-center text-ink-soft">
          <div className="text-5xl" aria-hidden="true">📋</div>
          <p>No readings yet.<br />Your saved readings will appear here.</p>
        </div>
      )}

      {days.map((k) => (
        <div key={k} className="mb-5">
          <h3 className="mb-1 border-b-2 border-line pb-1 text-lg font-bold text-ink-soft">
            {fmtShortDate(keyToDate(k))}
            {dayComplete(readings, k) && <span className="text-ok-ink"> · ✓ both done</span>}
          </h3>
          {byDay[k].map((r) => {
            const c = CATEGORIES[categorize(r.sys, r.dia)]
            const extra = [r.pulse && `Pulse ${r.pulse}`, ...(r.tags || []).map(tagLabel)].filter(Boolean).join(' · ')
            return (
              <div key={r.id} className="border-b border-line py-3">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <span className="block text-base font-bold text-ink-soft">
                      {r.session === 'morning' ? '☀️ Morning' : '🌙 Evening'} · {fmtTime(new Date(r.ts))}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-3xl font-extrabold whitespace-nowrap">{r.sys}/{r.dia}</span>
                      <span className={`rounded-full border-2 px-2.5 py-0.5 text-sm font-extrabold whitespace-nowrap ${c.chip}`}>{c.short}</span>
                    </span>
                  </div>
                  {onDelete && <button type="button" onClick={() => onDelete(r)}
                    aria-label={`Delete reading ${r.sys} over ${r.dia} from ${fmtShortDate(new Date(r.ts))}`}
                    className="flex size-12 shrink-0 items-center justify-center rounded-xl border-2 border-line bg-card text-xl">
                    🗑️
                  </button>}
                </div>
                {extra && <span className="mt-1 block text-base text-ink-soft">{extra}</span>}
              </div>
            )
          })}
        </div>
      ))}
    </section>
  )
}

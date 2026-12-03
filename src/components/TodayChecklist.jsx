import { categorize, CATEGORIES } from '../lib/bpCategories.js'
import { fmtClock, fmtTime } from '../lib/dates.js'
import { CheckIcon, ChevronIcon, MoonIcon, SunIcon } from './Icons.jsx'

const ITEMS = [
  { session: 'morning', title: 'Morning reading', Icon: SunIcon, tile: 'bg-due-bg text-due-ink' },
  { session: 'evening', title: 'Evening reading', Icon: MoonIcon, tile: 'bg-lo-bg text-lo-ink' },
]

export default function TodayChecklist({ latest, due, reminders, onLog, readOnly }) {
  return (
    <section aria-labelledby="today-h" className="mb-3">
      <h2 id="today-h" className="mb-3 text-xl font-extrabold">Today&rsquo;s readings</h2>
      {ITEMS.map(({ session, title, Icon, tile }) => {
        const Card = readOnly ? 'div' : 'button'
        const r = latest[session]
        const isDue = !r && due.includes(session)
        const cat = r && CATEGORIES[categorize(r.sys, r.dia)]
        return (
          <Card
            key={session}
            {...(readOnly ? { role: 'group' } : { type: 'button', onClick: () => onLog(session) })}
            aria-label={r
              ? `${title} done: ${r.sys} over ${r.dia} at ${fmtTime(new Date(r.ts))}. Tap to add another.`
              : `${title} ${isDue ? 'is due now' : 'not done yet'}.${readOnly ? '' : ' Tap to log it.'}`}
            className={`group relative mb-3 flex min-h-28 w-full items-center gap-4 overflow-hidden rounded-3xl border-2 bg-card p-4 pl-5 text-left elev
              transition duration-150 ease-out ${readOnly ? '' : 'active:scale-[.98]'} ${
              r ? 'border-done/60' : isDue ? 'border-due' : 'border-line'
            }`}
          >
            {/* status stripe */}
            <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${r ? 'bg-done' : isDue ? 'bg-due' : 'bg-line-strong'}`} />

            <span className={`flex size-14 shrink-0 items-center justify-center rounded-2xl ${tile}`}>
              <Icon size={30} stroke={2.2} />
            </span>

            <span className="min-w-0 flex-1">
              <span className="block text-xl font-extrabold leading-tight">{title}</span>
              {r ? (
                <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-done-bg py-0.5 pl-1 pr-3 text-base font-bold text-done-ink">
                    <span className="flex size-6 animate-pop items-center justify-center rounded-full bg-done text-white">
                      <CheckIcon size={15} />
                    </span>
                    Completed
                  </span>
                  <span className="text-xl font-extrabold">{r.sys}/{r.dia}</span>
                  <span className={`rounded-full border px-2 text-sm font-bold ${cat.chip}`}>{cat.short}</span>
                </span>
              ) : (
                <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={`inline-flex items-center gap-2 rounded-full px-3 py-0.5 text-base font-bold ${
                    isDue ? 'bg-due-bg text-due-ink' : 'bg-sunk text-ink-soft'
                  }`}>
                    <span className={`size-2.5 rounded-full ${isDue ? 'animate-due bg-due' : 'bg-ink-soft/60'}`} />
                    Pending
                  </span>
                  <span className={`text-base font-semibold ${isDue ? 'text-due-ink' : 'text-ink-soft'}`}>
                    {isDue ? 'Due now' : `Around ${fmtClock(reminders[session])}`}
                  </span>
                </span>
              )}
            </span>

            {!readOnly && <ChevronIcon size={26} className="shrink-0 text-ink-soft transition-transform group-active:translate-x-1" />}
          </Card>
        )
      })}
    </section>
  )
}

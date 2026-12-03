import { fmtTime } from '../lib/dates.js'

const ITEMS = [
  { session: 'morning', title: 'Morning Reading', icon: '☀️' },
  { session: 'evening', title: 'Evening Reading', icon: '🌙' },
]

export default function TodayChecklist({ latest, onLog }) {
  return (
    <section aria-labelledby="today-h">
      <h2 id="today-h" className="mb-3 text-xl font-extrabold">Today&rsquo;s readings</h2>
      {ITEMS.map(({ session, title, icon }) => {
        const r = latest[session]
        return (
          <button
            key={session}
            type="button"
            onClick={() => onLog(session)}
            aria-label={r ? `${title} completed, ${r.sys} over ${r.dia}. Tap to add another.` : `${title} pending. Tap to log.`}
            className={`mb-3 flex min-h-24 w-full items-center gap-4 rounded-3xl border-[3px] p-4 text-left ${
              r ? 'border-ok-bd bg-ok-bg' : 'border-line bg-card'
            }`}
          >
            <span className="text-4xl" aria-hidden="true">{icon}</span>
            <span className="flex-1">
              <span className="block text-xl font-extrabold">{title}</span>
              {r ? (
                <span className="block font-bold text-ok-ink">
                  ✓ Completed: {r.sys}/{r.dia} at {fmtTime(new Date(r.ts))}
                </span>
              ) : (
                <span className="block font-bold text-[#8a4b00]">Pending: tap to log</span>
              )}
            </span>
            <span className="text-3xl text-ink-soft" aria-hidden="true">›</span>
          </button>
        )
      })}
    </section>
  )
}

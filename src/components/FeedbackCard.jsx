import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import { tagLabel } from '../lib/summaryText.js'
import Rich from './Rich.jsx'
import { LowExtra } from './LowReading.jsx'

export default function FeedbackCard({ reading, target, familyTold = false }) {
  const key = categorize(reading.sys, reading.dia)
  const c = CATEGORIES[key]
  const crisis = key === 'crisis'
  const tile = crisis ? 'border-white/40 bg-white/15' : 'border-current/20 bg-card/60'
  const sysOk = reading.sys < target.sys
  const diaOk = reading.dia < target.dia

  return (
    <div role="status" aria-live="polite" className={`mb-4 rounded-3xl border-4 p-5 ${c.card}`}>
      <span className={`inline-block rounded-full border-2 px-4 py-1 text-base font-extrabold ${c.badge}`}>{c.label}</span>
      {/* Severe: 911 right under "Severe: Act Now" (Lee, Dec 7), worded the AHA way: a very high number with
          symptoms is a 911 call; without symptoms, re-test in 1 minute and call the doctor if it's still high. */}
      {crisis && (
        <>
          <a href="tel:911" aria-label="Having symptoms? Call 911"
            className="mt-3 flex min-h-16 w-full flex-col items-center justify-center rounded-2xl bg-white px-5 py-2 leading-tight text-cr-bg no-underline elev">
            <span className="text-lg font-bold">Having symptoms?</span>
            <span className="text-2xl font-extrabold">📞 Call 911</span>
          </a>
          <p className="m-0 mt-2 text-lg font-semibold">
            Chest pain, shortness of breath, back pain, numbness or weakness, vision changes, or trouble speaking.
          </p>
        </>
      )}
      <p className="mb-0 mt-3 text-5xl font-extrabold tracking-tight">
        {reading.sys}/{reading.dia} <span className="text-lg font-semibold">mmHg</span>
      </p>
      {reading.pulse && <p className="m-0 font-bold">Pulse: {reading.pulse} bpm</p>}
      {reading.tags?.length > 0 && <p className="m-0 font-semibold">Noted: {reading.tags.map(tagLabel).join(', ')}</p>}

      <div className="my-4 grid grid-cols-2 gap-3">
        {[
          ['Top number', reading.sys, sysOk, target.sys],
          ['Bottom number', reading.dia, diaOk, target.dia],
        ].map(([label, val, ok, t]) => (
          <div key={label} className={`rounded-2xl border p-3 ${tile}`}>
            <span className="block text-base font-bold">{label}</span>
            <span className="block text-3xl font-extrabold">{val} {ok && '✓'}</span>
            <span className="block text-base font-semibold">Target: under {t}</span>
          </div>
        ))}
      </div>

      <h2 className="mb-2 text-xl font-extrabold">{c.title}</h2>
      <ul className="m-0 list-disc space-y-1.5 pl-6">
        {c.body.map((b) => (
          <li key={b}><Rich text={b} /></li>
        ))}
      </ul>
      {/* Top number under 90 or bottom number under 60 (her doctor, Dec 22): what to do, and that family is told */}
      <LowExtra reading={reading} isLowGroup={key === 'low'} familyTold={familyTold} />
    </div>
  )
}

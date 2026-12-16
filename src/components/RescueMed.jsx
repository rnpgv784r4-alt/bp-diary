import { useEffect, useState } from 'react'
import { doctorsOf, telHref } from '../lib/doctors.js'
import { levelText, medLevel, takeIfLine } from '../lib/meds.js'
import { fmtTime } from '../lib/dates.js'
import { btnCall, btnPrimary } from './ui.js'

/*
 * "Take only when high" medicine (Dec 11, Lee: Mom takes a medicine only when her top number hits 170).
 * The person sets the level on the medicine (Doctor tab > medications). When a reading reaches it:
 *   1. Symptoms first (the American Heart Association's crisis signs): yes means call 911.
 *   2. No symptoms: the medicine, the doctor's words, and "I took it", which starts a recheck time.
 *   3. The recheck: still at or above the level means call the doctor (911 if over 180 or symptoms).
 * The app never suggests a medicine or a number: it only repeats what the person typed in.
 */

export const SYMPTOMS = 'Chest pain, shortness of breath, back pain, numbness or weakness, vision changes, or trouble speaking'
const RECHECK_WINDOW_MS = 6 * 60 * 60 * 1000 // a pending recheck is shown for up to 6 hours

/** The doctor to call for this medicine: the prescriber if they're in the list with a phone, else the first doctor with one. */
export function doctorFor(settings, med) {
  const list = doctorsOf(settings).filter((d) => telHref(d.phone))
  return list.find((d) => med?.prescriber && d.name && d.name.toLowerCase() === med.prescriber.toLowerCase()) || list[0] || null
}

/** A pending recheck that is still worth showing (not too old). */
export function activeRecheck(rescue, now = Date.now()) {
  if (!rescue?.tookAt) return null
  return now - Date.parse(rescue.tookAt) < RECHECK_WINDOW_MS ? rescue : null
}

function CallDoctor({ doctor, label = 'Call' }) {
  if (!doctor) return null
  return (
    <a href={telHref(doctor.phone)} className={`${btnCall} mt-3`}>📞 {label} {doctor.name || 'my doctor'}</a>
  )
}

function Call911({ big }) {
  return (
    <a href="tel:911" aria-label="Call 911"
      className={`flex w-full items-center justify-center rounded-2xl bg-white px-5 text-cr-bg no-underline elev ${big ? 'min-h-16 text-2xl' : 'min-h-14 text-xl'} font-extrabold`}>
      📞 Call 911
    </a>
  )
}

/** Result screen: a reading reached a "take when high" medicine's level. */
export default function RescueMed({ reading, med, settings, onTook }) {
  const [step, setStep] = useState('ask') // 'ask' | 'symptoms' | 'med' | 'took'
  const [tookAt, setTookAt] = useState(null)
  const doctor = doctorFor(settings, med)
  const name = [med.name, med.strength].filter(Boolean).join(' ')
  const by = med.prescriber ? `${med.prescriber} said to` : 'Your doctor said to'

  return (
    <section aria-labelledby="rescue-h" data-testid="rescue-med"
      className="mb-4 rounded-3xl border-4 border-cr-bd bg-cr-bg p-5 text-white elev">
      <h2 id="rescue-h" className="m-0 text-2xl font-extrabold">
        Your top number is {reading.sys}
      </h2>
      <p className="m-0 mt-1 text-xl font-semibold">
        That&rsquo;s at the level for your {med.name || 'medicine'} ({levelText(medLevel(med))}).
      </p>

      {step === 'ask' && (
        <>
          <p className="m-0 mt-4 text-xl font-extrabold">First: do you have any of these right now?</p>
          <p className="m-0 mt-1 text-lg">{SYMPTOMS}.</p>
          <div className="mt-4 space-y-3">
            <button type="button" onClick={() => setStep('symptoms')}
              className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-white px-5 text-xl font-extrabold text-cr-bg elev">
              Yes, I have one
            </button>
            <button type="button" onClick={() => setStep('med')}
              className="flex min-h-14 w-full items-center justify-center rounded-2xl border-[3px] border-white px-5 text-xl font-extrabold text-white">
              No, none of these
            </button>
          </div>
        </>
      )}

      {step === 'symptoms' && (
        <div className="mt-4" role="alert">
          <p className="m-0 mb-3 text-xl font-extrabold">Call 911 now. Don&rsquo;t drive yourself.</p>
          <Call911 big />
          <p className="m-0 mt-3 text-lg">Tell them your blood pressure is {reading.sys}/{reading.dia} and which medicines you take.</p>
        </div>
      )}

      {step === 'med' && (
        <div className="mt-4">
          <div className="rounded-2xl bg-white p-4 text-ink">
            <p className="m-0 text-base font-bold text-ink-soft">{by} take</p>
            <p className="m-0 text-2xl font-extrabold [overflow-wrap:anywhere]">{name || 'your medicine'}</p>
            {med.directions && <p className="m-0 mt-1 text-lg">{med.directions}</p>}
          </div>
          <button type="button" className={`${btnPrimary} mt-3`} data-testid="rescue-took"
            onClick={() => { const at = new Date().toISOString(); setTookAt(at); setStep('took'); onTook(med, at) }}>
            I took it
          </button>
          <CallDoctor doctor={doctor} label="Questions? Call" />
          <p className="m-0 mt-3 text-lg">If any of the signs above start, call 911.</p>
          <div className="mt-2"><Call911 /></div>
        </div>
      )}

      {step === 'took' && (
        <div className="mt-4" role="status">
          <p className="m-0 text-xl font-extrabold">Saved: you took {med.name || 'it'} at {fmtTime(new Date(tookAt))}.</p>
          <p className="m-0 mt-1 text-lg">
            {med.recheckMin
              ? <>Rest, then check your blood pressure again at <b>{fmtTime(new Date(Date.parse(tookAt) + med.recheckMin * 60000))}</b>. Today will remind you.</>
              : <>Check your blood pressure again when your doctor said to. Today will remind you.</>}
          </p>
          <p className="m-0 mt-3 text-lg">If any of the signs above start, call 911.</p>
          <div className="mt-2"><Call911 /></div>
        </div>
      )}
    </section>
  )
}

/** Today: after taking it, a card with the recheck time (her phone only). */
export function RecheckCard({ rescue, onLog, onDismiss }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  const due = rescue.recheckAt ? Date.parse(rescue.recheckAt) : null
  const ready = !due || now >= due
  return (
    <section aria-labelledby="recheck-h" data-testid="recheck-card" className="rounded-3xl border-4 border-due bg-due-bg p-5 text-due-ink elev">
      <h2 id="recheck-h" className="m-0 text-2xl font-extrabold">
        {ready ? 'Time to check again' : `Check again at ${fmtTime(new Date(due))}`}
      </h2>
      <p className="m-0 mt-1 text-lg">
        You took {rescue.medName || 'your medicine'} at {fmtTime(new Date(rescue.tookAt))} for a top number of {rescue.sys}.
      </p>
      <button type="button" className={`${btnPrimary} mt-3`} onClick={onLog}>Log my recheck</button>
      <button type="button" onClick={onDismiss} className="mt-2 min-h-12 w-full text-lg font-bold underline underline-offset-4">
        I don&rsquo;t need a recheck
      </button>
    </section>
  )
}

/** Result screen: the recheck after taking the medicine. */
export function RecheckResult({ reading, rescue, settings, med }) {
  const still = reading.sys >= rescue.level
  const doctor = doctorFor(settings, med)
  if (!still) {
    return (
      <section data-testid="recheck-result" className="mb-4 rounded-3xl border-4 border-line bg-card p-5 elev">
        <h2 className="m-0 text-2xl font-extrabold">Down to {reading.sys} from {rescue.sys}</h2>
        <p className="m-0 mt-1 text-lg">It&rsquo;s {rescue.strict ? `${rescue.level - 1} or lower` : `below ${rescue.level}`} now. Keep resting, and call your doctor if it climbs again or you feel unwell.</p>
      </section>
    )
  }
  return (
    <section data-testid="recheck-result" className="mb-4 rounded-3xl border-4 border-cr-bd bg-cr-bg p-5 text-white elev" role="alert">
      <h2 className="m-0 text-2xl font-extrabold">Still {reading.sys} after your medicine</h2>
      <p className="m-0 mt-1 text-xl font-semibold">
        {reading.sys > 180 ? 'Call 911 now.' : 'Call your doctor now.'} If you have any of these, call 911: {SYMPTOMS.toLowerCase()}.
      </p>
      {/* Over 180: 911 first. Otherwise the doctor first, 911 under it. */}
      {reading.sys > 180 ? (
        <>
          <div className="mt-3"><Call911 big /></div>
          <CallDoctor doctor={doctor} />
        </>
      ) : (
        <>
          <CallDoctor doctor={doctor} />
          <div className="mt-3"><Call911 /></div>
        </>
      )}
    </section>
  )
}

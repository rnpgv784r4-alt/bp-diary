import { useEffect, useRef, useState } from 'react'
import { btnPrimary, card } from './ui.js'

/**
 * Shown after a first reading is saved: the American Heart Association suggests a second
 * reading one minute later. The countdown starts on its own; Skip is always there.
 */
const FAMILY_NOTE = 'Your family gets one update with the average after your second reading.'

export default function SecondReading({ onLog, onSkip, familyNote }) {
  const [left, setLeft] = useState(60)
  const ends = useRef(Date.now() + 60000)

  // Counts from a fixed end time, so it stays right even if the phone's screen dims for a moment.
  useEffect(() => {
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((ends.current - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) clearInterval(t)
    }, 250)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (left === 0) {
      try { navigator.vibrate?.([200, 100, 200]) } catch { /* not supported */ }
    }
  }, [left])

  const ready = left <= 0
  return (
    <div className={card} id="second-reading">
      <h2 className="m-0 mb-1 text-xl font-extrabold">{ready ? 'Time for your second reading' : 'One more reading in 1 minute'}</h2>
      {!ready && (
        <>
          <p className="m-0 text-lg">
            The American Heart Association suggests a second reading, 1 minute apart. It gives your doctor a truer number.
          </p>
          <p className="my-3 text-center text-5xl font-extrabold tabular-nums" aria-live="polite" aria-label={`${left} seconds left`}>
            0:{String(left).padStart(2, '0')}
          </p>
          <p className="m-0 text-center text-lg text-ink-soft">Stay seated and relaxed. Keep the cuff on.</p>
        </>
      )}
      {familyNote && <p className="m-0 mt-2 text-base text-ink-soft">{FAMILY_NOTE}</p>}
      {ready && (
        <button type="button" className={`${btnPrimary} mt-2`} onClick={onLog}>Log my second reading</button>
      )}
      <button type="button" onClick={onSkip} className="mt-2 min-h-12 w-full text-lg font-bold text-brand-ink underline underline-offset-4">
        Skip for now
      </button>
    </div>
  )
}

const DISMISSED_KEY = 'bpdiary.secondReading.dismissed'
export const dismissSecond = (id) => { try { localStorage.setItem(DISMISSED_KEY, id) } catch { /* private mode */ } }
const isDismissed = (id) => { try { return localStorage.getItem(DISMISSED_KEY) === id } catch { return false } }

/**
 * On Today, right after a reading (typed or from the cuff): get ready for the second reading,
 * then show the average once both are in. Cuff readings arrive through Apple Health, so for
 * those the steps say to press Start on the cuff, not to type the numbers.
 */
export function SecondReadingNudge({ last, check, crisis, onLog, onSkip, familyNote }) {
  const [now, setNow] = useState(() => Date.now())
  const [, force] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  if (!last || !check) return null
  const taken = Date.parse(last.ts)
  if (now - taken > 10 * 60 * 1000 || isDismissed(last.id)) return null // a check closes after 10 minutes
  const fromCuff = typeof last.id === 'string' && last.id.startsWith('hk-')
  const close = () => { dismissSecond(last.id); force((n) => n + 1) }
  const skip = () => { onSkip?.(last.id); close() }
  const box = 'rounded-3xl border-[3px] border-brand-ink bg-card p-5 elev'

  if (check.readings.length > 1) {
    return (
      <section className={box} aria-live="polite" id="second-reading-today">
        <h2 className="m-0 text-2xl font-extrabold">Both readings saved ✓</h2>
        <p className="m-0 mt-2 text-xl">
          Average of your {check.readings.length} readings: <b className="tabular-nums">{check.sys}/{check.dia}</b>
        </p>
        <p className="m-0 mt-1 text-lg text-ink-soft">This average is what your doctor report uses.</p>
        <button type="button" onClick={close} className={`${btnPrimary} mt-3`}>OK</button>
      </section>
    )
  }
  if (crisis) return null // the crisis steps come first

  const left = Math.max(0, Math.ceil((taken + 60000 - now) / 1000))
  return (
    <section className={box} aria-live="polite" id="second-reading-today">
      {left > 0 ? (
        <>
          <h2 className="m-0 text-2xl font-extrabold">{fromCuff ? 'Cuff reading saved' : 'Reading saved'}: <span className="tabular-nums">{last.sys}/{last.dia}</span></h2>
          <p className="m-0 mt-2 text-xl font-bold">Get ready for your second reading.</p>
          <p className="m-0 mt-1 text-lg">Stay seated, keep the cuff on, and stay quiet.</p>
          <p className="my-3 text-center text-5xl font-extrabold tabular-nums" aria-label={`${left} seconds left`}>0:{String(left).padStart(2, '0')}</p>
        </>
      ) : (
        <>
          <h2 className="m-0 text-2xl font-extrabold">Time for your second reading</h2>
          {fromCuff ? (
            <ol className="m-0 mt-2 list-decimal space-y-1 pl-6 text-xl">
              <li>Press <b>Start</b> on your cuff.</li>
              <li>When it&rsquo;s done, open the OMRON app, let it sync, then close it.</li>
              <li>Come back here. The reading shows up on its own.</li>
            </ol>
          ) : (
            <button type="button" className={`${btnPrimary} mt-3`} onClick={() => onLog(last.session)}>Log my second reading</button>
          )}
        </>
      )}
      <p className="m-0 mt-2 text-base text-ink-soft">The American Heart Association suggests two readings, 1 minute apart. The two are averaged.</p>
      {familyNote && <p className="m-0 mt-1 text-base text-ink-soft">{FAMILY_NOTE}</p>}
      {fromCuff && left === 0 && (
        <button type="button" onClick={() => onLog(last.session)} className="mt-2 min-h-12 w-full text-lg font-bold text-brand-ink underline underline-offset-4">
          Type it in instead
        </button>
      )}
      <button type="button" onClick={skip} className="mt-1 min-h-12 w-full text-lg font-bold text-brand-ink underline underline-offset-4">
        Skip for now
      </button>
    </section>
  )
}

const FAMILY_INFO_KEY = 'bpdiary.twoReadings.infoSeen'

/** On family phones: how alerts work now. Shown until they tap Got it. */
export function TwoReadingsInfo({ who }) {
  const [seen, setSeen] = useState(() => { try { return localStorage.getItem(FAMILY_INFO_KEY) === '1' } catch { return false } })
  if (seen) return null
  const name = who || 'Your family member'
  return (
    <section className="rounded-3xl border-2 border-line bg-card p-5 elev">
      <h2 className="m-0 text-xl font-extrabold">💙 {name} now takes 2 readings</h2>
      <p className="m-0 mt-2 text-lg">
        {name} takes two readings a minute apart, as the American Heart Association suggests. You&rsquo;ll get one update
        with the average a few minutes after her readings. Very high readings still come right away.
      </p>
      <button type="button" className={`${btnPrimary} mt-3`}
        onClick={() => { try { localStorage.setItem(FAMILY_INFO_KEY, '1') } catch { /* private mode */ } setSeen(true) }}>
        Got it
      </button>
    </section>
  )
}

/**
 * On Today, for an hour after a very high reading: the same first step as the result screen,
 * so it's there even after an edit or when she comes back to the app.
 */
export function SevereNow({ last, onRetest }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  const when = Date.parse(last?.editedAt || last?.ts || '')
  if (!last || !(now - when < 60 * 60 * 1000)) return null
  return (
    <section className="rounded-3xl border-4 border-cr-bd bg-cr-bg p-5 text-white elev" aria-labelledby="severe-now-h">
      <h2 id="severe-now-h" className="m-0 text-2xl font-extrabold">Very high reading: {last.sys}/{last.dia}</h2>
      <a href="tel:911" aria-label="Having symptoms? Call 911"
        className="mt-3 flex min-h-16 w-full flex-col items-center justify-center rounded-2xl bg-white px-5 py-2 leading-tight text-cr-bg no-underline elev">
        <span className="text-lg font-bold">Having symptoms?</span>
        <span className="text-2xl font-extrabold">📞 Call 911</span>
      </a>
      <p className="m-0 mt-2 text-lg font-semibold">
        Chest pain, shortness of breath, back pain, numbness or weakness, vision changes, or trouble speaking.
      </p>
      <p className="m-0 mt-3 text-lg">No symptoms? Sit quietly, wait 1 minute and test again. If it&rsquo;s still that high, call your doctor right away.</p>
      <button type="button" onClick={onRetest}
        className="mt-3 flex min-h-14 w-full items-center justify-center rounded-2xl border-[3px] border-white px-5 text-xl font-extrabold text-white">
        Log my re-test
      </button>
    </section>
  )
}

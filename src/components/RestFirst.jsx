import { useEffect, useRef, useState } from 'react'
import HowToSit from './HowToSit.jsx'
import { btnPrimary, btnSecondary } from './ui.js'

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * Guided reading flow, step 1 (from "Begin morning/evening reading" on Today):
 * "Sit quietly for 2 minutes" with a large countdown and slow breathing.
 * "I'm ready" turns on when the time is up, then the reading form opens with "Rested" ticked.
 */
export default function RestFirst({ session, minutes = 2, onReady, onCancel }) {
  const total = minutes * 60
  const [left, setLeft] = useState(total)
  const [inhale, setInhale] = useState(true)
  const ends = useRef(Date.now() + total * 1000)

  useEffect(() => {
    const tick = setInterval(() => {
      const s = Math.max(0, Math.round((ends.current - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) {
        clearInterval(tick)
        try { navigator.vibrate?.([200, 100, 200]) } catch { /* not supported */ }
      }
    }, 500)
    let t
    const breathe = (inNow) => { setInhale(inNow); t = setTimeout(() => breathe(!inNow), inNow ? 4000 : 6000) }
    breathe(true)
    return () => { clearInterval(tick); clearTimeout(t) }
  }, [])

  const done = left === 0
  const word = minutes === 1 ? 'minute' : 'minutes'
  return (
    <section aria-labelledby="rest-h" className="space-y-5" data-testid="rest-first">
      <div>
        <p className="m-0 text-lg font-bold text-sage-ink">Your {session} reading · Step 1 of 2</p>
        <h1 id="rest-h" tabIndex={-1} className="page-title m-0 mt-1 leading-tight">Sit quietly for {minutes} {word}</h1>
        <p className="m-0 mt-2 text-xl text-ink-soft">Feet flat, back supported, arm resting at heart level. No talking.</p>
      </div>

      <div className="flex flex-col items-center rounded-3xl bg-card px-5 py-5 elev">
        <p className="m-0 text-[min(4.4rem,22vw)] font-extrabold leading-none tabular-nums" role="timer" aria-live="off"
          aria-label={done ? 'Time is up' : `${fmt(left)} left`}>
          {fmt(left)}
        </p>
        <div aria-hidden="true"
          className={`breath breath-day ${done ? '' : inhale ? 'in' : 'out'} mt-4 flex size-32 items-center justify-center rounded-full border-[3px] border-sage/40 text-lg font-extrabold text-ink`}>
          {done ? 'All set' : inhale ? 'Breathe in…' : 'Breathe out…'}
        </div>
        <p className="m-0 mt-2 text-lg text-ink-soft" aria-live="polite">
          {done ? 'Rest is done. Take your reading now.' : 'The button below turns on when the time is up.'}
        </p>
      </div>

      <button type="button" className={btnPrimary + ' min-h-16 text-xl'} disabled={!done} onClick={onReady} data-testid="im-ready">
        I&rsquo;m ready
      </button>
      <HowToSit />
      <button type="button" className={btnSecondary} onClick={onCancel}>Not now</button>
    </section>
  )
}

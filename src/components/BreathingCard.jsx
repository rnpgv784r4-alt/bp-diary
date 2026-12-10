import { useEffect, useRef, useState } from 'react'
import HowToSit from './HowToSit.jsx'

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * Rest before a reading: guided slow breathing (in 4 s, out 6 s) with a countdown.
 * Two ways (her choice, also under Me): 'doctor' = rest 2 minutes, one reading (the default);
 * 'aha' = rest 5 minutes, then a 1-minute timer for a second reading. Tapping the circle starts
 * the rest too. Finishing offers to log with "Rested 2 min" / "Rested 5 min" already ticked.
 */
export default function BreathingCard({ onLogRested, plan = 'doctor', onPlan }) {
  const aha = plan === 'aha'
  const restSec = aha ? 300 : 120
  const [left, setLeft] = useState(0) // seconds remaining; 0 = not running
  const [total, setTotal] = useState(300)
  const [phase, setPhase] = useState('ready') // ready | in | out | done
  const tick = useRef(null)
  const breath = useRef(null)

  const stopTimers = () => {
    clearInterval(tick.current)
    clearTimeout(breath.current)
  }
  useEffect(() => stopTimers, [])

  const breatheIn = () => {
    setPhase('in')
    breath.current = setTimeout(() => {
      setPhase('out')
      breath.current = setTimeout(breatheIn, 6000)
    }, 4000)
  }

  function start(seconds) {
    stopTimers()
    setTotal(seconds)
    setLeft(seconds)
    breatheIn()
    const ends = Date.now() + seconds * 1000
    tick.current = setInterval(() => {
      const s = Math.max(0, Math.round((ends - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) {
        stopTimers()
        setPhase('done')
        try { navigator.vibrate?.([200, 100, 200]) } catch { /* not supported */ }
      }
    }, 500)
  }

  function stop() {
    stopTimers()
    setLeft(0)
    setPhase('ready')
  }

  const running = phase === 'in' || phase === 'out'
  const label = { ready: 'Ready', in: 'Breathe in…', out: 'Breathe out…', done: 'All set' }[phase]

  return (
    <section aria-labelledby="breathe-h" className="rounded-3xl bg-card p-5 elev">
      <h2 id="breathe-h" className="m-0 text-xl font-extrabold">Rest before your reading</h2>
      <p className="m-0 mt-1 text-lg text-ink-soft">
        Sit quietly with your feet flat and your arm resting at heart level. {aha ? 'Five' : 'Two'} calm minutes give a truer reading.
      </p>
      <HowToSit />

      <div className="flex flex-col items-center py-4">
        {phase === 'ready' ? (
          <button type="button" onClick={() => start(restSec)} aria-label={`Start resting, ${aha ? 5 : 2} minutes`} data-testid="breath-circle"
            className="breath breath-day flex size-40 flex-col items-center justify-center rounded-full border-[3px] border-brand/40 bg-transparent text-center text-lg font-extrabold text-ink">
            {label}
            <span className="mt-1 text-base font-bold text-ink-soft">Tap to start</span>
          </button>
        ) : (
          <div aria-live="polite"
            className={`breath breath-day ${phase === 'in' ? 'in' : ''} ${phase === 'out' ? 'out' : ''} flex size-40 items-center justify-center rounded-full border-[3px] border-brand/40 text-center text-lg font-extrabold text-ink`}>
            {label}
          </div>
        )}
        {running && (
          <p className="m-0 mt-3 text-2xl font-extrabold tabular-nums" aria-label={`${fmt(left)} left`}>
            {fmt(left)} <span className="text-lg font-bold text-ink-soft">left</span>
          </p>
        )}
      </div>

      {phase === 'done' ? (
        <div className="space-y-3">
          <p className="m-0 text-center text-lg font-bold">
            {total >= 300 ? 'Five minutes done. Take your reading now.' : total >= 120 ? 'Two minutes done. Take your reading now.' : 'One minute is up. Time for your second reading.'}
          </p>
          <button type="button" onClick={() => onLogRested(total >= 300 ? 5 : total >= 120 ? 2 : false)}
            className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-brand px-5 text-xl font-extrabold text-on-brand">
            {total >= 120 ? 'Log a reading now' : 'Log my second reading'}
          </button>
          <button type="button" onClick={stop} className="min-h-11 w-full text-lg font-bold text-brand-ink underline underline-offset-4">
            Breathe again
          </button>
        </div>
      ) : running ? (
        <button type="button" onClick={stop}
          className="flex min-h-14 w-full items-center justify-center rounded-2xl border-[3px] border-brand-ink px-5 text-xl font-extrabold text-brand-ink">
          Stop
        </button>
      ) : aha ? (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => start(300)} aria-label="Start 5 minutes, AHA recommended"
            className="flex min-h-16 w-full flex-col items-center justify-center rounded-2xl bg-brand px-5 py-2 text-xl font-extrabold leading-tight text-on-brand">
            <span>Start 5 minutes</span>
            <span className="text-base font-bold opacity-90">AHA recommended</span>
          </button>
          {/* The wait between the two readings (AHA: two readings, 1 minute apart). */}
          <button type="button" onClick={() => start(60)}
            className="flex min-h-14 w-full items-center justify-center rounded-2xl border-[3px] border-brand-ink px-4 text-lg font-extrabold text-brand-ink">
            1-minute timer for 2nd reading
          </button>
          {onPlan && (
            <button type="button" onClick={() => onPlan('doctor')} className="min-h-12 w-full text-lg font-bold text-brand-ink underline underline-offset-4">
              Switch to 2 minutes, one reading
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => start(120)} aria-label="Start 2 minutes"
            className="flex min-h-16 w-full items-center justify-center rounded-2xl bg-brand px-5 py-2 text-xl font-extrabold text-on-brand">
            Start 2 minutes
          </button>
          {onPlan && (
            <button type="button" onClick={() => onPlan('aha')}
              className="flex min-h-14 w-full flex-col items-center justify-center rounded-2xl border-[3px] border-brand-ink px-4 py-2 text-lg font-extrabold leading-tight text-brand-ink">
              <span>Use the AHA way instead</span>
              <span className="text-base font-bold">5 minutes, then a 2nd reading</span>
            </button>
          )}
        </div>
      )}
    </section>
  )
}

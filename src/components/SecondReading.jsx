import { useEffect, useRef, useState } from 'react'
import { btnPrimary, card } from './ui.js'

/**
 * Shown after a first reading is saved: the American Heart Association suggests a second
 * reading one minute later. The countdown starts on its own; Skip is always there.
 */
export default function SecondReading({ onLog, onSkip }) {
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
      {ready && (
        <button type="button" className={`${btnPrimary} mt-2`} onClick={onLog}>Log my second reading</button>
      )}
      <button type="button" onClick={onSkip} className="mt-2 min-h-12 w-full text-lg font-bold text-brand underline underline-offset-4">
        Skip for now
      </button>
    </div>
  )
}

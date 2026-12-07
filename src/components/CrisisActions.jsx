import { useEffect, useState } from 'react'
import HeartAttackSigns from './HeartAttackSigns.jsx'
import { btnCall, btnPrimary, card } from './ui.js'

export default function CrisisActions({ settings, onRetest }) {
  const [left, setLeft] = useState(null) // null = not started

  useEffect(() => {
    if (left === null || left <= 0) return
    const t = setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [left])

  useEffect(() => {
    if (left === 0) navigator.vibrate?.([200, 100, 200])
  }, [left])

  const phone = settings.doctorPhone?.replace(/[^\d+]/g, '')

  return (
    <div className="space-y-3">
      <div className={card}>
        <h2 className="mb-1 text-xl font-extrabold">Re-test in 1 minute</h2>
        <p className="my-2 text-center text-5xl font-extrabold tabular-nums" aria-live="polite">
          {left === null ? '1:00' : left > 0 ? `0:${String(left).padStart(2, '0')}` : 'Time to re-test'}
        </p>
        {left === null && (
          <button type="button" className={btnPrimary} onClick={() => setLeft(60)}>Start 1-minute timer</button>
        )}
        {left > 0 && <p className="m-0 text-center font-bold">Sit quietly and breathe slowly…</p>}
        {left === 0 && (
          <button type="button" className={btnPrimary} onClick={onRetest}>Log my new reading</button>
        )}
      </div>
      {/* The 911 button is at the top of the result now, right under "Severe: Act Now". */}
      {phone && (
        <a href={`tel:${phone}`} className={btnCall}>📞 Call {settings.doctorName || 'my doctor'}</a>
      )}
      <HeartAttackSigns folded />
    </div>
  )
}

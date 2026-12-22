import { useEffect, useState } from 'react'
import { LOW_CARD_MS, LOW_STEPS, lowOf, lowWords } from '../lib/lowReading.js'
import Rich from './Rich.jsx'

const FAMILY_NOTE = 'Family members who follow you are told, so they can check in.'

/** What to do after a low reading: her doctor's steps (Dec 22, 2026). */
export function LowSteps() {
  return (
    <ul className="m-0 list-disc space-y-1.5 pl-6" data-testid="low-steps">
      {LOW_STEPS.map((b) => <li key={b}><Rich text={b} /></li>)}
    </ul>
  )
}

/**
 * On the "Reading saved" card. A reading whose group is already "Low" shows the steps as its own advice, so this adds
 * only the family line. When one number is low but the other puts the reading in a higher group (135/58), this adds
 * a box that says which number is low and what to do.
 */
export function LowExtra({ reading, isLowGroup, familyTold }) {
  const low = lowOf(reading.sys, reading.dia)
  if (!low) return null
  if (isLowGroup) return familyTold ? <p className="mb-0 mt-3 font-semibold" data-testid="low-family">{FAMILY_NOTE}</p> : null
  return (
    <div className="mt-4 rounded-2xl border-2 border-lo-bd bg-lo-bg p-4 text-lo-ink" data-testid="low-extra">
      <h3 className="m-0 mb-2 text-xl font-extrabold">{lowWords(low)}</h3>
      <LowSteps />
      {familyTold && <p className="mb-0 mt-3 font-semibold" data-testid="low-family">{FAMILY_NOTE}</p>}
    </div>
  )
}

/** Top of Today for two hours after a low reading (her own device): the same steps, so a cuff reading gets them too. */
export function LowNow({ last, familyTold }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  const low = last && lowOf(last.sys, last.dia)
  const when = Date.parse(last?.editedAt || last?.ts || '')
  if (!low || !(now - when < LOW_CARD_MS)) return null
  return (
    <section className="rounded-3xl border-4 border-lo-bd bg-lo-bg p-5 text-lo-ink elev" aria-labelledby="low-now-h" data-testid="low-now">
      <h2 id="low-now-h" className="m-0 text-2xl font-extrabold">Low reading: {last.sys}/{last.dia}</h2>
      <p className="m-0 mb-3 mt-1 text-lg font-semibold">{lowWords(low)}</p>
      <LowSteps />
      {familyTold && <p className="mb-0 mt-3 font-semibold">{FAMILY_NOTE}</p>}
    </section>
  )
}

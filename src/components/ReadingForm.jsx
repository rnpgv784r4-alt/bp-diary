import { useRef, useState } from 'react'
import { fmtTime } from '../lib/dates.js'
import { TAGS } from '../lib/summaryText.js'
import BpGauge from './BpGauge.jsx'
import { CheckIcon, CloseIcon, MoonIcon, SunIcon } from './Icons.jsx'
import NumberField from './NumberField.jsx'
import TipsCard from './TipsCard.jsx'
import { btnPrimary, btnSecondary, card, iconBtn } from './ui.js'

/**
 * Returns { block, warn, field } or null.
 * "block" problems can't be saved; "warn" problems can be saved after a second tap.
 */
function check(sys, dia, pulse) {
  if (!Number.isFinite(sys)) return { block: 'Please enter the top number (systolic).', field: 'sys' }
  if (!Number.isFinite(dia)) return { block: 'Please enter the bottom number (diastolic).', field: 'dia' }
  if (dia >= sys) return { block: 'The bottom number is higher than the top number. Did they get swapped?', field: 'dia' }
  // Outside what any home monitor can show: almost certainly a typo, so it can't be saved.
  if (sys < 40 || sys > 300) return { block: `A top number of ${sys} isn’t possible. Please check your monitor and fix it.`, field: 'sys' }
  if (dia < 20 || dia > 200) return { block: `A bottom number of ${dia} isn’t possible. Please check your monitor and fix it.`, field: 'dia' }
  if (pulse !== null && (!Number.isFinite(pulse) || pulse < 25 || pulse > 250))
    return { block: 'That pulse isn’t possible. Please fix it, or clear it.', field: 'pulse' }
  // Possible but very unusual: ask her to double-check, then allow "Save anyway".
  if (sys < 50 || sys > 260 || dia < 30 || dia > 160) {
    if (sys < 50 || sys > 260) return { warn: `A top number of ${sys} is very unusual. Please double-check it.`, field: 'sys' }
    return { warn: `A bottom number of ${dia} is very unusual. Please double-check it.`, field: 'dia' }
  }
  if (pulse !== null && (pulse < 30 || pulse > 220))
    return { warn: 'That pulse looks unusual. Please double-check it, or clear it.', field: 'pulse' }
  return null
}

// Per-number color feedback under each big number
const Z = {
  low: { label: 'Low', bar: 'bg-lo-bd', text: 'text-lo-ink' },
  normal: { label: 'Normal', bar: 'bg-ok-bd', text: 'text-ok-ink' },
  elevated: { label: 'A bit high', bar: 'bg-el-bd', text: 'text-el-ink' },
  stage1: { label: 'High', bar: 'bg-s1-bd', text: 'text-s1-ink' },
  stage2: { label: 'High', bar: 'bg-s2-bd', text: 'text-s2-ink' },
  crisis: { label: 'Very high', bar: 'bg-cr-bg', text: 'text-cr-bg' },
}
const sysZone = (v) => v == null ? null : v < 90 ? Z.low : v < 120 ? Z.normal : v < 130 ? Z.elevated : v < 140 ? Z.stage1 : v <= 180 ? Z.stage2 : Z.crisis
const diaZone = (v) => v == null ? null : v < 60 ? Z.low : v < 80 ? Z.normal : v < 90 ? Z.stage1 : v <= 120 ? Z.stage2 : Z.crisis
const pulseZone = (v) => v == null ? null : v < 50 ? { ...Z.low, label: 'Slow' } : v <= 100 ? { ...Z.normal, label: 'Typical' } : { ...Z.stage1, label: 'Fast' }

export default function ReadingForm({ initialSession, lastReading, editing, initialTags, onSave, onCancel }) {
  const [session, setSession] = useState(editing?.session || initialSession)
  // Boxes start empty so an old number can't be saved by mistake.
  const [sys, setSys] = useState(editing?.sys ?? null)
  const [dia, setDia] = useState(editing?.dia ?? null)
  const [pulse, setPulse] = useState(editing?.pulse ?? null)
  const [tags, setTags] = useState(editing?.tags || initialTags || [])
  const [problem, setProblem] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const refs = { sys: useRef(null), dia: useRef(null), pulse: useRef(null) }

  const edited = (setter) => (v) => {
    setter(v)
    setProblem(null)
    setConfirmed(false)
  }
  const toggleTag = (id) => setTags((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))

  function submit(e) {
    e.preventDefault()
    const s = sys ?? NaN
    const d = dia ?? NaN
    const found = check(s, d, pulse)
    if (found && (found.block || !confirmed)) {
      setProblem(found)
      setConfirmed(!!found.warn) // the next tap on "Save anyway" goes through
      refs[found.field].current?.focus()
      return
    }
    onSave({ session, sys: s, dia: d, pulse, tags })
  }

  return (
    <section aria-labelledby="log-h">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 id="log-h" tabIndex={-1} className="m-0 text-[1.75rem] font-extrabold">{editing ? 'Edit reading' : 'New reading'}</h1>
        <button type="button" onClick={onCancel} aria-label="Close without saving" className={iconBtn}>
          <CloseIcon size={24} />
        </button>
      </div>

      <form onSubmit={submit} noValidate>
        {/* Morning / Evening segmented control */}
        <div role="group" aria-label="Which reading is this?"
          className="relative mb-5 grid grid-cols-2 rounded-full border border-line-strong bg-sunk p-1.5">
          <span aria-hidden="true"
            className={`absolute inset-y-1.5 left-1.5 w-[calc(50%-6px)] rounded-full bg-brand elev
              transition-transform duration-300 ease-out ${session === 'evening' ? 'translate-x-full' : ''}`} />
          {[['morning', 'Morning', SunIcon], ['evening', 'Evening', MoonIcon]].map(([s, label, Icon]) => (
            <button key={s} type="button" aria-pressed={session === s} onClick={() => setSession(s)}
              className={`relative z-10 flex min-h-14 items-center justify-center gap-2 rounded-full text-lg font-bold transition-colors duration-300 ${
                session === s ? 'text-on-brand' : 'text-ink-soft'
              }`}>
              <Icon size={22} /> {label}
            </button>
          ))}
        </div>

        {/* The dial + numbers */}
        <div className={`${card} mb-5`}>
          <BpGauge sys={sys} dia={dia} />
          <div className="mt-4 space-y-5 border-t border-line pt-5">
            <NumberField id="sys" inputRef={refs.sys} nextRef={refs.dia} label="Top number" hint="Systolic, the larger number"
              value={sys} onChange={edited(setSys)} unit="mmHg"
              zone={sysZone(sys)} invalid={problem?.field === 'sys'} />
            <NumberField id="dia" inputRef={refs.dia} nextRef={refs.pulse} label="Bottom number" hint="Diastolic, the smaller number"
              value={dia} onChange={edited(setDia)} unit="mmHg"
              zone={diaZone(dia)} invalid={problem?.field === 'dia'} />
          </div>
          <p className="mb-0 mt-4 rounded-2xl bg-sunk px-4 py-3 text-base text-ink-soft">
            Tap a box and type the number from your monitor.
            {lastReading && <> Last time: <strong className="text-ink">{lastReading.sys}/{lastReading.dia}</strong>.</>}
          </p>
        </div>

        <div className={`${card} mb-5`}>
          <NumberField id="pulse" inputRef={refs.pulse} label="Pulse (optional)" hint="Heartbeats per minute"
            value={pulse} onChange={edited(setPulse)} unit="bpm"
            zone={pulseZone(pulse)} invalid={problem?.field === 'pulse'} />
          {pulse != null && (
            <button type="button" onClick={() => edited(setPulse)(null)}
              className="mx-auto mt-1 block min-h-14 px-4 text-lg font-bold text-accent underline underline-offset-4">
              Clear pulse
            </button>
          )}
        </div>

        <fieldset className="mb-5">
          <legend className="mb-2 text-xl font-extrabold">
            Anything to note? <span className="font-medium text-ink-soft">(optional)</span>
          </legend>
          <div className="flex flex-wrap gap-2.5">
            {TAGS.map((t) => {
              const on = tags.includes(t.id)
              return (
                <button key={t.id} type="button" aria-pressed={on} onClick={() => toggleTag(t.id)}
                  className={`inline-flex min-h-14 items-center gap-2 rounded-full border-2 px-5 text-lg font-bold transition duration-200 ease-out active:scale-95 ${
                    on
                      ? 'border-brand-ink bg-brand text-on-brand ring-4 ring-accent/25'
                      : 'border-line-strong bg-card text-ink'
                  }`}>
                  <span aria-hidden="true" className="flex size-6 items-center justify-center">
                    {on ? <CheckIcon size={18} className="animate-pop" /> : t.emoji}
                  </span>
                  {t.label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <TipsCard />

        {problem && (
          <p role="alert" className={`mb-4 rounded-2xl border-2 p-4 font-bold ${
            problem.block ? 'border-s2-bd bg-s2-bg text-s2-ink' : 'border-el-bd bg-el-bg text-el-ink'
          }`}>
            {problem.block || problem.warn}
            {problem.warn && <span className="mt-1 block font-semibold">If it&rsquo;s correct, tap &ldquo;Save anyway.&rdquo;</span>}
          </p>
        )}

        <div className="space-y-3">
          <button type="submit" className={btnPrimary}>{problem?.warn && confirmed ? 'Save anyway' : editing ? 'Save changes' : 'Save reading'}</button>
          <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>
        </div>
        <p className="mt-3 text-center text-base text-ink-soft">{editing
            ? <>Keeps its original time ({fmtTime(new Date(editing.ts))})</>
            : <>Saved with today&rsquo;s date and time ({fmtTime(new Date())})</>}</p>
      </form>
    </section>
  )
}

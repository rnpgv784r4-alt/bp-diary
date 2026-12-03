import { useEffect, useRef, useState } from 'react'
import { fmtTime } from '../lib/dates.js'
import { TAGS } from '../lib/summaryText.js'
import TipsCard from './TipsCard.jsx'
import { btnPrimary, btnSecondary, iconBtn } from './ui.js'

const inputCls =
  'h-20 w-full rounded-2xl border-[3px] border-[#8b8473] bg-white px-3 text-center text-4xl font-extrabold text-ink ' +
  'focus:border-focus focus:outline-none focus:ring-4 focus:ring-focus/25 aria-[invalid=true]:border-cr-bg'

/**
 * Returns { block, warn, field } or null.
 * "block" problems can't be saved; "warn" problems can be saved after a second tap.
 */
function check(sys, dia, pulse) {
  if (!Number.isFinite(sys)) return { block: 'Please enter the top number (systolic).', field: 'sys' }
  if (!Number.isFinite(dia)) return { block: 'Please enter the bottom number (diastolic).', field: 'dia' }
  if (dia >= sys) return { block: 'The bottom number is higher than the top number. Did they get swapped?', field: 'dia' }
  if (sys < 50 || sys > 260) return { warn: `A top number of ${sys} is very unusual. Please double-check it.`, field: 'sys' }
  if (dia < 30 || dia > 160) return { warn: `A bottom number of ${dia} is very unusual. Please double-check it.`, field: 'dia' }
  if (pulse !== null && (!Number.isFinite(pulse) || pulse < 30 || pulse > 220))
    return { warn: 'That pulse looks unusual. Please double-check it, or leave it blank.', field: 'pulse' }
  return null
}

export default function ReadingForm({ initialSession, onSave, onCancel }) {
  const [session, setSession] = useState(initialSession)
  const [sys, setSys] = useState('')
  const [dia, setDia] = useState('')
  const [pulse, setPulse] = useState('')
  const [tags, setTags] = useState([])
  const [problem, setProblem] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const refs = { sys: useRef(null), dia: useRef(null), pulse: useRef(null) }

  useEffect(() => {
    const t = setTimeout(() => refs.sys.current?.focus(), 200)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Any edit means a fresh check.
  const edit = (setter) => (e) => {
    setter(e.target.value.replace(/\D/g, '').slice(0, 3))
    setProblem(null)
    setConfirmed(false)
  }

  const toggleTag = (id) => setTags((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))

  function submit(e) {
    e.preventDefault()
    const s = sys === '' ? NaN : Number(sys)
    const d = dia === '' ? NaN : Number(dia)
    const p = pulse === '' ? null : Number(pulse)
    const found = check(s, d, p)
    if (found && (found.block || !confirmed)) {
      setProblem(found)
      setConfirmed(!!found.warn) // next tap on "Save anyway" goes through
      refs[found.field].current?.focus()
      return
    }
    onSave({ session, sys: s, dia: d, pulse: p, tags })
  }

  return (
    <section aria-labelledby="log-h">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 id="log-h" tabIndex={-1} className="m-0 text-2xl font-extrabold">New Reading</h1>
        <button type="button" onClick={onCancel} aria-label="Close without saving" className={iconBtn}>✕</button>
      </div>

      <TipsCard />

      <form onSubmit={submit} noValidate>
        <div role="group" aria-label="Which reading is this?" className="mb-5 grid grid-cols-2 gap-3">
          {[['morning', '☀️ Morning'], ['evening', '🌙 Evening']].map(([s, label]) => (
            <button
              key={s}
              type="button"
              aria-pressed={session === s}
              onClick={() => setSession(s)}
              className={`min-h-12 rounded-2xl border-[3px] font-extrabold ${
                session === s ? 'border-brand bg-brand text-white' : 'border-line bg-card text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div>
            <label htmlFor="sys" className="block text-lg font-extrabold">Systolic</label>
            <span className="mb-1 block text-base text-ink-soft">Top number</span>
            <input id="sys" ref={refs.sys} className={inputCls} type="text" inputMode="numeric" pattern="[0-9]*"
              placeholder="120" autoComplete="off" value={sys}
              aria-invalid={problem?.field === 'sys'}
              onChange={(e) => {
                edit(setSys)(e)
                if (e.target.value.length >= 3) refs.dia.current?.focus()
              }} />
          </div>
          <span className="pb-4 text-5xl font-light text-ink-soft" aria-hidden="true">/</span>
          <div>
            <label htmlFor="dia" className="block text-lg font-extrabold">Diastolic</label>
            <span className="mb-1 block text-base text-ink-soft">Bottom number</span>
            <input id="dia" ref={refs.dia} className={inputCls} type="text" inputMode="numeric" pattern="[0-9]*"
              placeholder="80" autoComplete="off" value={dia}
              aria-invalid={problem?.field === 'dia'} onChange={edit(setDia)} />
          </div>
        </div>

        <div className="mt-5">
          <label htmlFor="pulse" className="block text-lg font-extrabold">
            Pulse <span className="font-semibold text-ink-soft">(optional)</span>
          </label>
          <span className="mb-1 block text-base text-ink-soft">Heartbeats per minute</span>
          <input id="pulse" ref={refs.pulse} className={inputCls} type="text" inputMode="numeric" pattern="[0-9]*"
            placeholder="70" autoComplete="off" value={pulse}
            aria-invalid={problem?.field === 'pulse'} onChange={edit(setPulse)} />
        </div>

        <fieldset className="mt-5">
          <legend className="mb-2 text-lg font-extrabold">
            Anything to note? <span className="font-semibold text-ink-soft">(optional)</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {TAGS.map((t) => {
              const on = tags.includes(t.id)
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleTag(t.id)}
                  className={`min-h-12 rounded-full border-[3px] px-4 font-bold ${
                    on ? 'border-brand bg-brand text-white' : 'border-line bg-card text-ink'
                  }`}
                >
                  <span aria-hidden="true">{on ? '✓ ' : `${t.emoji} `}</span>
                  {t.label}
                </button>
              )
            })}
          </div>
        </fieldset>

        {problem && (
          <p role="alert" className={`mt-5 rounded-2xl border-2 p-4 font-bold ${
            problem.block ? 'border-cr-bg bg-[#fde8ea] text-cr-bg' : 'border-el-bd bg-el-bg text-el-ink'
          }`}>
            {problem.block || problem.warn}
            {problem.warn && <span className="mt-1 block font-semibold">If it&rsquo;s correct, tap &ldquo;Save anyway.&rdquo;</span>}
          </p>
        )}

        <p className="my-4 text-base text-ink-soft">
          Saved with today&rsquo;s date and the current time ({fmtTime(new Date())}).
        </p>

        <div className="space-y-3">
          <button type="submit" className={btnPrimary}>{problem?.warn && confirmed ? 'Save anyway' : 'Save Reading'}</button>
          <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>
        </div>
      </form>
    </section>
  )
}

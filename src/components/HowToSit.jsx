import { useEffect, useState } from 'react'
import Sheet from './Sheet.jsx'
import { btnPrimary, btnSecondary } from './ui.js'

/**
 * "How to sit for an accurate reading": a button on the Rest card that opens a picture guide.
 * American Heart Association positioning, plus detail from a retired RN in the family (Dec 2026).
 * The picture has no text in it; the numbers, heart-level line and step circles are drawn on top,
 * so the wording can change without redrawing the picture.
 *
 * Keep this guide free of anything about the phone sensing the rest (patent pending).
 */

export const BEFORE = [
  'Use the bathroom first.',
  'No caffeine, smoking or exercise for 30 minutes.',
  'Sit and rest quietly for 5 minutes.',
]

export const STEPS = [
  'Sit with your back supported and your feet flat on the floor. Don’t cross your legs.',
  'Rest your whole forearm on a sturdy table. Use a pillow under your arm if you need to.',
  'Keep the middle of the cuff level with your heart.',
  'Let your elbow bend naturally. Keep your arm relaxed.',
  'Lay your hand palm up with your fingers relaxed. Don’t make a fist.',
  'Put the cuff on bare skin, with its bottom edge just above the bend of your elbow.',
  'Stay still. Don’t talk or use your phone.',
]

// Where each step sits on the picture (picture is 1374 × 1145).
const MARKS = [
  { halos: [['e', 200, 520, 70, 230], ['e', 655, 1075, 140, 50]], nums: [[70, 540], [815, 1100]] },
  { halos: [['e', 680, 505, 240, 62]], nums: [[600, 655]] },
  { halos: [['e', 468, 442, 80, 72]], nums: [[1290, 420]] },
  { halos: [['c', 532, 490, 55]], nums: [[410, 585]] },
  { halos: [['e', 815, 485, 90, 50]], nums: [[860, 420]] },
  { halos: [['e', 465, 440, 85, 80]], nums: [[530, 355]] },
  { halos: [['c', 370, 185, 125]], nums: [[520, 150]] },
]

const STEP_MS = 6000

function Picture({ step }) {
  const all = step === null
  const src = `${import.meta.env.BASE_URL || './'}how-to-sit.jpg`
  return (
    <div className="relative overflow-hidden rounded-3xl bg-[#fdf3e8]">
      <img src={src} alt="A woman sitting correctly for a blood pressure reading: back against the chair, feet flat, forearm resting on a cushion on the table, palm up, with the cuff on her bare upper arm."
        width="1100" height="917" className="block h-auto w-full" />
      <svg viewBox="0 0 1374 1145" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {(all || step === 2) && (
          <g>
            <path d="M300 462 l-18 -18 a13 13 0 0 1 18 -15 a13 13 0 0 1 18 15 z" fill="#C7362E" />
            <line x1="322" y1="445" x2="1330" y2="445" stroke="#C7362E" strokeWidth="7" strokeDasharray="22 16" />
          </g>
        )}
        {MARKS.map((m, i) => (all || step === i) && (
          <g key={i}>
            {!all && m.halos.map((h, j) => (h[0] === 'c'
              ? <circle key={j} cx={h[1]} cy={h[2]} r={h[3]} fill="none" stroke="#E07B00" strokeWidth="12" />
              : <ellipse key={j} cx={h[1]} cy={h[2]} rx={h[3]} ry={h[4]} fill="none" stroke="#E07B00" strokeWidth="12" />))}
            {m.nums.map(([x, y], j) => (
              <text key={j} x={x} y={y} fontSize="80" fontWeight="800" fill="#582248" stroke="#FFF7F0" strokeWidth="16"
                paintOrder="stroke" strokeLinejoin="round">{i + 1}</text>
            ))}
          </g>
        ))}
      </svg>
    </div>
  )
}

export function HowToSitSheet({ onClose }) {
  const [step, setStep] = useState(null) // null = the whole picture with every number
  const [playing, setPlaying] = useState(false)

  const startSteps = () => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    setStep(0)
    setPlaying(!calm) // with reduced motion, she moves on with Next herself
  }

  useEffect(() => {
    if (step === null || !playing) return
    const t = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), STEP_MS)
    return () => clearTimeout(t)
  }, [step, playing])

  const go = (d) => {
    setPlaying(false)
    setStep((s) => (s + d + STEPS.length) % STEPS.length)
  }

  return (
    <Sheet title="How to sit for an accurate reading" onClose={onClose} labelId="howtosit-h">
      <Picture step={step} />
      {step === null ? (
        <>
          <button type="button" onClick={startSteps} className={`${btnPrimary} mt-4`}>Show me step by step</button>
          <h3 className="m-0 mt-5 text-xl font-extrabold">Before you start</h3>
          <ul className="m-0 mt-2 list-disc space-y-1 pl-6 text-lg">
            {BEFORE.map((t) => <li key={t}>{t}</li>)}
          </ul>
          <h3 className="m-0 mt-5 text-xl font-extrabold">How to sit</h3>
          <ol className="m-0 mt-2 list-decimal space-y-2 pl-6 text-lg">
            {STEPS.map((t) => <li key={t}>{t}</li>)}
          </ol>
          <p className="m-0 mt-3 text-base text-ink-soft">
            A tense arm or hand can make your numbers read higher than they really are. Based on American Heart Association guidance.
          </p>
          <button type="button" onClick={onClose} className={`${btnSecondary} mt-4`}>Close</button>
        </>
      ) : (
        <>
          <p className="m-0 mt-4 text-lg font-bold text-ink-soft">Step {step + 1} of {STEPS.length}</p>
          <p className="m-0 mt-1 min-h-[5.5rem] text-2xl font-extrabold leading-snug" aria-live="polite">{STEPS[step]}</p>
          <div className="mt-3 flex gap-3">
            <button type="button" onClick={() => go(-1)} className={btnSecondary}>Back</button>
            <button type="button" onClick={() => setPlaying((p) => !p)} className={btnPrimary}>{playing ? 'Pause' : 'Play'}</button>
            <button type="button" onClick={() => go(1)} className={btnSecondary}>Next</button>
          </div>
          <button type="button" onClick={() => { setStep(null); setPlaying(false) }}
            className="mt-3 min-h-12 w-full text-lg font-bold text-brand underline underline-offset-4">
            Show all steps
          </button>
        </>
      )}
    </Sheet>
  )
}

/** The button on the Rest card. */
export default function HowToSit() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="mt-3 flex min-h-14 w-full items-center justify-center rounded-2xl border-[3px] border-brand px-4 text-lg font-extrabold text-brand">
        How to sit for an accurate reading
      </button>
      {open && <HowToSitSheet onClose={() => setOpen(false)} />}
    </>
  )
}

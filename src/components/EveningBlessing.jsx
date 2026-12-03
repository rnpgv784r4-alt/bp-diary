import { useEffect, useMemo, useRef, useState } from 'react'
import { MILESTONES } from '../lib/streak.js'
import { TRANSLATION, nkjvLink } from '../data/verses.js'

function Stars() {
  const stars = useMemo(
    () =>
      Array.from({ length: 60 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        top: Math.random() * 100,
        delay: (Math.random() * 4).toFixed(2),
        size: Math.random() < 0.15 ? 4 : 2,
      })),
    [],
  )
  return (
    <div className="pointer-events-none fixed inset-0" aria-hidden="true">
      {stars.map((s) => (
        <span key={s.id} className="absolute animate-twinkle rounded-full bg-white motion-reduce:animate-none"
          style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s` }} />
      ))}
    </div>
  )
}

function Breathing() {
  const [phase, setPhase] = useState('ready') // ready | in | out | done
  const timer = useRef(null)
  const cycles = useRef(0)

  useEffect(() => () => clearTimeout(timer.current), [])

  const breatheIn = () => {
    if (cycles.current-- <= 0) return setPhase('done')
    setPhase('in')
    timer.current = setTimeout(breatheOut, 4000)
  }
  const breatheOut = () => {
    setPhase('out')
    timer.current = setTimeout(breatheIn, 6000)
  }
  const toggle = () => {
    clearTimeout(timer.current)
    if (phase === 'in' || phase === 'out') return setPhase('ready')
    cycles.current = 6 // 6 × 10 seconds = 1 minute
    breatheIn()
  }

  const label = { ready: 'Ready', in: 'Breathe in…', out: 'Breathe out…', done: 'Lovely 💙' }[phase]
  return (
    <div className="mt-4 rounded-3xl border-2 border-white/20 bg-white/5 p-5">
      <h3 className="mb-1 text-xl font-extrabold text-white">Breathe with me</h3>
      <p className="mb-3 text-base">A minute of slow breathing helps you wind down for sleep.</p>
      <div className="flex justify-center py-2">
        <div aria-live="polite"
          className={`breath ${phase === 'in' ? 'in' : ''} ${phase === 'out' ? 'out' : ''} flex size-40 items-center justify-center rounded-full border-[3px] border-[#c8dcff]/60 text-lg font-extrabold text-white`}>
          {label}
        </div>
      </div>
      <button type="button" onClick={toggle}
        className="mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl border-[3px] border-[#ffe7b3] px-5 font-extrabold text-[#ffe7b3]">
        {phase === 'in' || phase === 'out' ? 'Stop' : phase === 'done' ? 'Again' : 'Start 1 minute'}
      </button>
    </div>
  )
}

export default function EveningBlessing({ verse, isFavorite, onToggleFavorite, streak, dayDone, name, onClose }) {
  const [revealed, setRevealed] = useState(false)

  // Keep the page behind from scrolling while the night screen is open.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
  const milestone = MILESTONES[streak]
  const shown = Math.min(streak, 7)

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="bless-h"
      className="night-bg fixed inset-0 z-50 overflow-y-auto px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(24px+env(safe-area-inset-top))] text-[#f5f0e1]">
      <Stars />
      <div className="relative mx-auto max-w-lg text-center">
        <div className="moon mx-auto mb-5 mt-2 size-28 rounded-full" aria-hidden="true" />
        <h1 id="bless-h" tabIndex={-1} className="mb-2 text-3xl font-extrabold text-white">
          Good night{name ? `, ${name}` : ''}
        </h1>
        <p className="mb-3">
          {dayDone
            ? 'Both of today’s readings are done. Well done.'
            : 'Your evening reading is done. Remember your morning reading tomorrow to build your streak.'}
        </p>

        <p className="mb-1 text-lg font-bold">
          <span className="block text-5xl leading-tight text-gold">{streak}</span>
          {streak === 1 ? 'day complete. Your streak begins!' : 'days in a row'}
        </p>
        <p className="m-0 text-2xl tracking-widest" aria-hidden="true">{'🌕'.repeat(shown)}{'🌑'.repeat(7 - shown)}</p>
        {milestone && <p className="mt-3 inline-block rounded-full bg-gold px-5 py-2 font-extrabold text-[#2a1d00]">{milestone}</p>}

        {!revealed ? (
          <button type="button" onClick={() => setRevealed(true)}
            className="mt-6 flex min-h-16 w-full items-center justify-center gap-2 rounded-3xl border-[3px] border-gold bg-gold/15 px-5 text-xl font-extrabold text-gold">
            ✨ Reveal Tonight&rsquo;s Blessing
          </button>
        ) : (
          <figure className="mt-6 animate-reveal rounded-3xl border-2 border-gold/50 bg-white/10 p-6 text-left motion-reduce:animate-none">
            <p className="mb-2 text-center text-base font-bold uppercase tracking-widest text-gold">Evening Blessing</p>
            <blockquote className="m-0 font-serif text-2xl leading-relaxed text-white">&ldquo;{verse.text}&rdquo;</blockquote>
            <figcaption className="mt-3 text-lg font-bold text-gold">
              {verse.ref} <span className="font-semibold text-[#f5f0e1]/80">({TRANSLATION})</span>
            </figcaption>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" onClick={onToggleFavorite} aria-pressed={isFavorite}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border-[3px] px-3 font-extrabold ${
                  isFavorite ? 'border-[#ff8fa3] bg-[#ff8fa3] text-[#3a0010]' : 'border-[#ff8fa3] text-[#ffc2cd]'
                }`}>
                {isFavorite ? '♥ Saved' : '♡ Save Favorite'}
              </button>
              <a href={nkjvLink(verse.ref)} target="_blank" rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-center rounded-2xl border-[3px] border-white/50 px-3 text-center font-bold text-white no-underline">
                Read in NKJV ↗
              </a>
            </div>
          </figure>
        )}

        <Breathing />

        <button type="button" onClick={onClose}
          className="mt-5 flex min-h-12 w-full items-center justify-center rounded-2xl border-[3px] border-gold bg-gold px-5 text-lg font-extrabold text-[#1b1400]">
          Sleep well 💤
        </button>
      </div>
    </div>
  )
}

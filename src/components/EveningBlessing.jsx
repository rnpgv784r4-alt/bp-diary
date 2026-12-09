import { useEffect, useMemo, useRef, useState } from 'react'
import { MILESTONES } from '../lib/streak.js'
import { TRANSLATION, nkjvLink } from '../data/verses.js'
import { startCalmMusic, stopCalmMusic } from '../lib/calmMusic.js'
import { readJSON, writeJSON } from '../lib/storage.js'

const MUSIC_KEY = 'bpdiary.music'

function MusicToggle() {
  const [on, setOn] = useState(false)

  useEffect(() => {
    let alive = true
    if (readJSON(MUSIC_KEY, true)) startCalmMusic().then((ok) => alive && setOn(ok))
    const onHide = () => { if (document.hidden) { stopCalmMusic(); setOn(false) } }
    document.addEventListener('visibilitychange', onHide)
    return () => { alive = false; document.removeEventListener('visibilitychange', onHide); stopCalmMusic() }
  }, [])

  const toggle = async () => {
    if (on) { stopCalmMusic(); setOn(false); writeJSON(MUSIC_KEY, false) }
    else { const ok = await startCalmMusic(); setOn(ok); writeJSON(MUSIC_KEY, true) }
  }

  return (
    <button type="button" onClick={toggle} aria-pressed={on}
      className="relative z-10 ml-auto flex min-h-12 items-center gap-1.5 rounded-full border-2 border-[#582248]/40 bg-[#f4ecfb]/80 px-4 text-base font-bold text-[#582248] transition active:scale-[.97]">
      <span aria-hidden="true">{on ? '♫' : '♪'}</span>{on ? 'Music on' : 'Play music'}
    </button>
  )
}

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
    <div className="pointer-events-none absolute inset-x-0 top-0 h-28" aria-hidden="true">
      {[[6, 18, 5], [16, 62, 3], [88, 24, 4], [80, 70, 3], [94, 58, 3]].map(([left, top, size]) => (
        <span key={left} className="absolute rounded-full bg-[#fff6d8]"
          style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, boxShadow: '0 0 6px #fff6d8' }} />
      ))}
    </div>
  )
}

export default function EveningBlessing({ verse, isFavorite, onToggleFavorite, streak, dayDone, name, onClose, onShare, onSendFamily, sentToFamily }) {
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
      className="night-bg fixed inset-0 z-[60] overflow-y-auto px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(24px+env(safe-area-inset-top))] text-[#361631]">
      <Stars />
      <div className="relative mx-auto max-w-lg text-center">
        <div className="flex justify-end"><MusicToggle /></div>
        <div className="moon mx-auto mb-5 mt-2 size-28 rounded-full" aria-hidden="true" />
        <h1 id="bless-h" tabIndex={-1} className="mb-2 text-3xl font-extrabold text-[#361631]">
          Good night{name ? `, ${name}` : ''}
        </h1>
        <p className="mb-3">
          {dayDone
            ? 'Both of today’s readings are done. Well done.'
            : 'Your evening reading is done. Remember your morning reading tomorrow to build your streak.'}
        </p>

        <p className="mb-1 text-lg font-bold">
          <span className="block text-5xl leading-tight text-[#582248]">{streak}</span>
          {streak === 1 ? 'day complete. Your streak begins!' : 'days in a row'}
        </p>
        <p className="m-0 text-2xl tracking-widest" aria-hidden="true">{'🌕'.repeat(shown)}{'🌑'.repeat(7 - shown)}</p>
        {milestone && <p className="mt-3 inline-block rounded-full bg-[#ffd27a] px-5 py-2 font-extrabold text-[#4a2c00]">{milestone}</p>}

        {!revealed ? (
          <button type="button" onClick={() => setRevealed(true)}
            className="mt-6 flex min-h-16 w-full items-center justify-center gap-2 rounded-3xl border-[3px] border-[#582248] bg-[#582248] px-5 text-xl font-extrabold text-white">
            ✨ Reveal Tonight&rsquo;s Blessing
          </button>
        ) : (
          <figure className="mt-6 animate-reveal rounded-3xl border-2 border-[#c9b3e3] bg-[#f4ecfb] p-6 text-left motion-reduce:animate-none">
            <p className="mb-2 text-center text-lg font-bold text-[#582248]">Evening Blessing</p>
            <blockquote className="m-0 font-serif text-2xl leading-relaxed text-[#361631]">&ldquo;{verse.text}&rdquo;</blockquote>
            <figcaption className="mt-3 text-lg font-bold text-[#582248]">
              {verse.ref} <span className="font-semibold text-[#4f2a4a]">({TRANSLATION})</span>
            </figcaption>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" onClick={onToggleFavorite} aria-pressed={isFavorite}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border-[3px] px-3 font-extrabold ${
                  isFavorite ? 'border-[#9f1239] bg-[#9f1239] text-white' : 'border-[#9f1239] text-[#9f1239]'
                }`}>
                {isFavorite ? '♥ Saved' : '♡ Save Favorite'}
              </button>
              <a href={nkjvLink(verse.ref)} target="_blank" rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-center rounded-2xl border-[3px] border-[#582248]/50 px-3 text-center font-bold text-[#582248] no-underline">
                Read in NKJV ↗
              </a>
              {onShare && (
                <button type="button" onClick={onShare}
                  className={`flex min-h-12 items-center justify-center rounded-2xl border-[3px] border-[#582248] bg-[#582248] px-3 font-extrabold text-white ${onSendFamily ? '' : 'col-span-2'}`}>
                  Share or copy
                </button>
              )}
              {onSendFamily && (
                <button type="button" onClick={onSendFamily} aria-pressed={!!sentToFamily}
                  className={`flex min-h-12 items-center justify-center rounded-2xl border-[3px] border-[#582248] px-3 text-center font-extrabold ${sentToFamily ? 'bg-[#f4ecfb] text-[#582248]' : 'bg-[#582248] text-white'}`}>
                  {sentToFamily ? '✓ Sent to family' : 'Send to family'}
                </button>
              )}
            </div>
          </figure>
        )}

        <button type="button" onClick={onClose}
          className="mt-5 flex min-h-12 w-full items-center justify-center rounded-2xl border-[3px] border-[#582248] bg-[#582248] px-5 text-lg font-extrabold text-white">
          Return home
        </button>
      </div>
    </div>
  )
}

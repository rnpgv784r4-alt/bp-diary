import { useEffect, useState } from 'react'
import { MILESTONES } from '../lib/streak.js'
import { TRANSLATION, nkjvLink } from '../data/verses.js'
import { startCalmMusic, stopCalmMusic } from '../lib/calmMusic.js'
import { readJSON, writeJSON } from '../lib/storage.js'
import { SCENES } from '../lib/scene.js'
import { btnPrimary, btnSecondary } from './ui.js'
import Scenery from './Scenery.jsx'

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
      className="relative z-10 ml-auto flex min-h-12 items-center gap-1.5 rounded-full border-2 border-line-strong bg-card/80 px-4 text-base font-bold text-ink backdrop-blur-sm transition active:scale-[.97]">
      <span aria-hidden="true">{on ? '♫' : '♪'}</span>{on ? 'Music on' : 'Play music'}
    </button>
  )
}

/*
 * A white dove that flies past the blessing (Lee, Dec 11): in from the right, a few slow wingbeats, a glide,
 * and out to the left, then again a little later. Its own layer (never inside the painting's fade, so it moves
 * on iPhone). Hidden with Reduce Motion. Purely decorative.
 */
function Dove() {
  return (
    <div className="dove-path" aria-hidden="true">
      <svg className="dove" viewBox="0 0 64 40" width="74" height="46">
        <g className="dove-wing-back"><path d="M27 19 Q33 4 48 1 Q43 8 45 10 Q39 12 41 16 Q35 18 32 21Z" /></g>
        <path d="M10.5 20 Q14 14.5 22 15 Q34 15.6 44 19.5 L58 15.5 Q57 19 55.5 21.5 L60.5 25.5 L46 25 Q34 29 22 27.2 Q14 26.4 10.5 22.5Z" />
        <circle cx="11" cy="19.2" r="4.6" />
        <path className="dove-beak" d="M6.6 18.8 L3.2 20 L6.8 20.9Z" />
        <circle className="dove-eye" cx="9.8" cy="18.3" r=".75" />
        <g className="dove-wing"><path d="M24 19 Q30 1.5 46 -1 Q40 7 42.5 9.5 Q36 11.5 38.5 15.5 Q32 18 29.5 21.5Z" /></g>
      </svg>
    </div>
  )
}

export default function EveningBlessing({ scene = 'night', verse, isFavorite, onToggleFavorite, streak, dayDone, name, onClose, onShare, onSendFamily, sentToFamily }) {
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
      className={`bless scene-root scene-${scene} ${SCENES[scene]?.dark ? 'scene-dark' : ''} fixed inset-0 z-[60] overflow-y-auto bg-paper px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(24px+env(safe-area-inset-top))] text-ink`}>
      {/* The same painting as Today, with its moving clouds and birds, instead of a flat purple sky (Lee, Dec 11) */}
      <Scenery scene={scene} tall />
      <div className="relative mx-auto max-w-lg text-center">
        <div className="flex justify-end"><MusicToggle /></div>
        <div className="bless-sky" aria-hidden="true" />
        <h1 id="bless-h" tabIndex={-1} className="intro-title mb-2 text-3xl font-extrabold">
          Good night{name ? `, ${name}` : ''}
        </h1>
        <p className="intro-ink mb-3">
          {dayDone
            ? <><span className="whitespace-nowrap text-[min(1em,5.4vw)]">Today’s readings are complete.</span><span className="block">Well done!</span></>
            : 'Your evening reading is done. Remember your morning reading tomorrow to build your streak.'}
        </p>

        <p className="intro-ink mb-1 text-lg font-bold">
          <span className="block text-5xl leading-tight">{streak}</span>
          {streak === 1 ? 'day complete. Your streak begins!' : 'days in a row'}
        </p>
        <p className="m-0 whitespace-nowrap text-2xl tracking-widest max-[360px]:text-xl max-[360px]:tracking-wider" aria-hidden="true">{'🌕'.repeat(shown)}{'🌑'.repeat(7 - shown)}</p>
        {milestone && <p className="mt-3 inline-block rounded-full bg-[#ffd27a] px-5 py-2 font-extrabold text-[#4a2c00]">{milestone}</p>}

        {!revealed ? (
          <button type="button" onClick={() => setRevealed(true)}
            className={`${btnPrimary} mt-6 min-h-16 text-xl font-extrabold`}>
            ✨ Reveal Tonight&rsquo;s Blessing
          </button>
        ) : (
          <figure className="relative mt-14 animate-reveal rounded-3xl border border-line bless-card p-6 text-left elev motion-reduce:animate-none">
            <Dove />
            <p className="mb-2 text-center text-lg font-bold text-ink-soft">Evening Blessing</p>
            <blockquote className="m-0 font-serif text-2xl leading-relaxed text-ink">&ldquo;{verse.text}&rdquo;</blockquote>
            <figcaption className="mt-3 text-lg font-bold text-ink">
              {verse.ref} <span className="font-semibold text-ink-soft">({TRANSLATION})</span>
            </figcaption>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" onClick={onToggleFavorite} aria-pressed={isFavorite}
                className={`${isFavorite ? btnPrimary : btnSecondary} !min-h-12 !px-3 font-extrabold`}>
                {isFavorite ? '♥ Saved' : <><span className="text-[#c0264f]" aria-hidden="true">♡</span> Save Favorite</>}
              </button>
              <a href={nkjvLink(verse.ref)} target="_blank" rel="noopener noreferrer"
                className={`${btnSecondary} !min-h-12 !px-3 text-center`}>
                Read in NKJV ↗
              </a>
              {onShare && (
                <button type="button" onClick={onShare}
                  className={`${btnPrimary} !min-h-12 !px-3 font-extrabold ${onSendFamily ? '' : 'col-span-2'}`}>
                  Share or copy
                </button>
              )}
              {onSendFamily && (
                <button type="button" onClick={onSendFamily} aria-pressed={!!sentToFamily}
                  className={`${sentToFamily ? btnSecondary : btnPrimary} !min-h-12 !px-3 text-center font-extrabold`}>
                  {sentToFamily ? '✓ Sent to family' : 'Send to family'}
                </button>
              )}
            </div>
          </figure>
        )}

        <button type="button" onClick={onClose}
          className={`${btnSecondary} mt-5 font-extrabold`}>
          Return home
        </button>
      </div>
    </div>
  )
}

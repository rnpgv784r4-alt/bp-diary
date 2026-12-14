import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { VIDEOS } from '../lib/onboard.js'
import { btnPrimary, btnSecondary } from './ui.js'

const PLAY = <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-[22px] shrink-0"><path d="M7 4.5v15l12.5-7.5z" /></svg>

/** The "Watch the overview" button: a sage outline, play icon first (Lee, Dec 14). */
export function WatchButton({ children, onClick }) {
  return (
    <button type="button" onClick={onClick}
      className="flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-sage-ink bg-card px-4 text-[min(1.125rem,7.4vw)] font-extrabold leading-tight text-sage-ink [overflow-wrap:normal] max-[360px]:gap-2 max-[360px]:px-3">
      {PLAY}{children}
    </button>
  )
}

/**
 * Full-screen overview videos (Lee, Dec 14): pick "my own" or "family", then a player with buttons that jump to each part.
 * which: 'own' | 'family' to open one straight away; at: seconds to start from. Skip for now closes it.
 */
export default function OverviewVideo({ which: start = null, at = 0, onClose }) {
  const [which, setWhich] = useState(start)
  const ref = useRef(null)
  const v = which ? VIDEOS[which] : null
  useEffect(() => {
    const el = ref.current
    if (!el || !at) return undefined
    const go = () => { try { el.currentTime = at } catch { /* not seekable yet */ } }
    if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true })
    return () => el.removeEventListener('loadedmetadata', go)
  }, [which, at])
  const close = () => { try { ref.current?.pause() } catch { /* ignore */ } onClose() }
  const seek = (s) => { const el = ref.current; if (!el) return; try { el.currentTime = s; el.play().catch(() => {}) } catch { /* ignore */ } }

  // Full screen (Lee, Dec 14: the iPhone's own expand arrows did nothing): iPhone uses webkitEnterFullscreen on the video
  const big = () => {
    const el = ref.current; if (!el) return
    try {
      if (el.webkitEnterFullscreen) { el.play().catch(() => {}); el.webkitEnterFullscreen() }
      else if (el.requestFullscreen) el.requestFullscreen().catch(() => {})
    } catch { /* not allowed here */ }
  }

  // Portaled to <body> (glass-card lesson, v95): inside the About card on Me, the card's blur trapped this
  // "full-screen" page inside the card, under the tab bar, and the iPhone's expand button stopped working.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="ov-h"
      className="fixed inset-0 z-[70] overflow-y-auto bg-paper pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" data-testid="overview-video">
      <main className="mx-auto flex min-h-full max-w-xl flex-col gap-4 px-5 py-6">
        {!v ? (
          <>
            <p className="m-0 text-base font-bold text-sage-ink">With captions and a narrator</p>
            <h1 id="ov-h" className="m-0 text-[1.75rem] font-extrabold leading-tight">Which overview would you like?</h1>
            <p className="m-0 text-lg text-ink-soft">Both start with how to put BP Diary on your Home Screen.</p>
            {[['own', 'I’m checking my own blood pressure', 'Readings, History, doctors, scanning a pill bottle, reports, meals, family and very high readings.'],
              ['family', 'I’m following a family member', 'Following with a code, notifications, her readings, doctors and report, and very high readings.']].map(([k, t, s]) => (
              <button key={k} type="button" onClick={() => setWhich(k)}
                className="flex w-full items-center gap-3 rounded-2xl border-2 border-line bg-card p-4 text-left">
                <span className="text-sage-ink">{PLAY}</span>
                <span><span className="block text-lg font-extrabold">{t}</span><span className="block text-base text-ink-soft">{VIDEOS[k].length}. {s}</span></span>
              </button>
            ))}
            <p className="m-0 rounded-2xl bg-sunk p-4 text-base">Watch it again anytime: <b>Me</b> tab, then <b>About this tracker</b>, then <b>Watch the overview</b>.</p>
          </>
        ) : (
          <>
            <p className="m-0 text-base font-bold text-sage-ink">Overview · {v.length}</p>
            <h1 id="ov-h" className="m-0 text-[1.6rem] font-extrabold leading-tight">{v.title}</h1>
            {/* Streams from the site (the service worker leaves .mp4 alone, so seeking works) */}
            <video ref={ref} src={v.src} poster={v.poster} controls playsInline preload="metadata"
              className="mx-auto aspect-[9/16] max-h-[64vh] w-full rounded-2xl bg-[#0F1B2B] object-contain" />
            <button type="button" onClick={big} data-testid="video-full"
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-sage-ink bg-card px-4 text-lg font-extrabold text-sage-ink">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-[22px] shrink-0"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
              Full screen
            </button>
            <p className="m-0 text-base font-bold">Jump to a part</p>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {v.parts.map(([t, s]) => (
                <button key={t} type="button" onClick={() => seek(s)}
                  className="min-h-11 shrink-0 rounded-full border-2 border-line bg-card px-3.5 text-base font-semibold">{t}</button>
              ))}
            </div>
            {!start && <button type="button" className={btnSecondary} onClick={() => setWhich(null)}>Pick the other overview</button>}
          </>
        )}
        <div className="mt-auto space-y-1 pt-2">
          <button type="button" className={btnPrimary} onClick={close}>Done</button>
          <button type="button" onClick={close} className="block min-h-12 w-full text-lg font-semibold text-ink-soft underline underline-offset-4">Skip for now</button>
        </div>
      </main>
    </div>,
    document.body,
  )
}

import { useEffect, useRef, useState } from 'react'

const DAY_SRC = './audio/day.mp3'
const NIGHT_SRC = './audio/night.mp3'
const MUTE_KEY = 'bpdiary.musicMuted'

/**
 * Day / night ambient music that plays across all tabs.
 * Mute preference is remembered on this phone.
 */
export function useMusic(dark) {
  const audio = useRef(null)
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem(MUTE_KEY) === '1' } catch { return false }
  })

  useEffect(() => {
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.loop = true
      audio.current.volume = 0.35
    }
    const a = audio.current
    const src = dark ? NIGHT_SRC : DAY_SRC
    if (a.src !== new URL(src, location.href).href) {
      a.src = src
      a.load()
    }
    if (muted) {
      a.pause()
    } else {
      a.play().catch(() => { /* autoplay blocked or file missing */ })
    }
    return () => { a.pause() }
  }, [dark, muted])

  const toggle = () => {
    setMuted((m) => {
      const next = !m
      try { localStorage.setItem(MUTE_KEY, next ? '1' : '0') } catch { /* private mode */ }
      return next
    })
  }

  return { muted, toggle }
}

export function MuteButton({ muted, onToggle, className = '' }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={muted ? 'Unmute music' : 'Mute music'}
      aria-pressed={muted}
      className={`flex size-11 shrink-0 items-center justify-center rounded-full transition active:scale-[.92] ${className}`}
    >
      {muted ? (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5L6 9H2v6h4l5 4V5z" /><line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" />
        </svg>
      ) : (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5L6 9H2v6h4l5 4V5z" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
        </svg>
      )}
    </button>
  )
}

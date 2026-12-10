import { useEffect, useRef, useState } from 'react'

const DAY_SRC = './audio/day.mp3'
const NIGHT_SRC = './audio/night.mp3'
const MUTE_KEY = 'bpdiary.musicMuted'

/**
 * Optional soft day / night background music (set up from Me).
 * Off until she turns it on: an app shouldn't surprise anyone with sound.
 * If the music files aren't on the site yet, the card says so and nothing tries to play.
 */
export function useMusic(dark) {
  const audio = useRef(null)
  const [available, setAvailable] = useState(null) // null = checking
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem(MUTE_KEY) !== '0' } catch { return true } // off unless she turned it on
  })

  useEffect(() => {
    let live = true
    fetch(DAY_SRC, { method: 'HEAD' })
      .then((r) => live && setAvailable(r.ok && !/text\/html/.test(r.headers.get('content-type') || '')))
      .catch(() => live && setAvailable(false))
    return () => { live = false }
  }, [])

  useEffect(() => {
    if (!available) return
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.loop = true
      audio.current.volume = 0.3
    }
    const a = audio.current
    const src = dark ? NIGHT_SRC : DAY_SRC
    if (a.src !== new URL(src, location.href).href) { a.src = src; a.load() }
    if (muted || document.hidden) a.pause()
    else a.play().catch(() => { /* the phone needs a tap first */ })
    const onVis = () => { if (document.hidden) a.pause(); else if (!muted) a.play().catch(() => {}) }
    document.addEventListener('visibilitychange', onVis)
    return () => { document.removeEventListener('visibilitychange', onVis); a.pause() }
  }, [dark, muted, available])

  const toggle = () => {
    setMuted((m) => {
      const next = !m
      try { localStorage.setItem(MUTE_KEY, next ? '1' : '0') } catch { /* private mode */ }
      return next
    })
  }

  return { muted, toggle, available }
}

/** Me tab: one big switch for the background music. */
export function MusicCard({ music }) {
  const on = !music.muted && music.available
  return (
    <section aria-labelledby="music-h" className="mb-6 rounded-3xl bg-card p-5 elev">
      <h2 id="music-h" className="m-0 text-xl font-extrabold">Background music</h2>
      <p className="m-0 mt-1 text-lg text-ink-soft">
        {music.available === false
          ? 'The music isn’t added to the app yet.'
          : 'Soft music that changes with day and night. It stops when you leave the app.'}
      </p>
      <button type="button" onClick={music.toggle} disabled={!music.available} aria-pressed={on}
        className={`mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 px-4 text-xl font-bold transition disabled:opacity-50 ${
          on ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-field text-ink'}`}>
        {on ? 'Music is on · Turn off' : 'Music is off · Turn on'}
      </button>
    </section>
  )
}

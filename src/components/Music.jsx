import Fold from './Fold.jsx'
import { useEffect, useRef, useState } from 'react'

const MUTE_KEY = 'bpdiary.musicMuted'
const TRACK_KEY = 'bpdiary.musicTrack'
const WINTER_TRACK_KEY = 'bpdiary.musicTrack.winter' // the pick while the Winter lake look is on

/** The sounds Lee approved (Dec 10). Each file loops until the music is turned off. */
export const TRACKS = [
  { id: 'mozart', name: 'Mozart Adagio', note: 'Gentle woodwinds', src: './audio/mozart-adagio.mp3' },
  { id: 'night', name: 'Night calm', note: 'Slow, soft chords', src: './audio/night-calm.mp3' },
  { id: 'birds', name: 'Birds', note: 'Birds singing in a garden', src: './audio/birds.mp3' },
  { id: 'crickets', name: 'Night crickets', note: 'Crickets on a summer night', src: './audio/crickets.mp3' },
  { id: 'winter', name: 'Winter piano', note: 'Calm Christmas piano', src: './audio/winter-piano.mp3' },
]
const DEFAULT_TRACK = 'mozart' // Lee, Dec 11: the Mozart Serenade plays unless she picks something else
const WINTER_TRACK = 'winter' // Lee, Dec 28: the Winter lake look has its own song, day and night, unless she picks another there
const byId = (id, fallback = DEFAULT_TRACK) => TRACKS.find((t) => t.id === id) || TRACKS.find((t) => t.id === fallback)

/**
 * Optional background music, set up from Me.
 * Off until she turns it on: an app shouldn't surprise anyone with sound.
 * The picked sound repeats until she turns it off or closes the app.
 * iPhones only allow sound that a tap starts, so play() is called right inside the tap.
 * If the music files aren't on the site yet, the card says so and nothing tries to play.
 * `winter` = the Winter lake look is on: its song is the one that plays, and a pick made there is kept for that look only.
 */
export function useMusic(winter = false) {
  const audio = useRef(null)
  const [available, setAvailable] = useState(null) // null = checking
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem(MUTE_KEY) !== '0' } catch { return true } // off unless she turned it on
  })
  const [playing, setPlaying] = useState(false) // really making sound (iPhones block sound until a tap starts it)
  const [pick, setPick] = useState(() => {
    try { return byId(localStorage.getItem(TRACK_KEY)).id } catch { return DEFAULT_TRACK }
  })
  const [winterPick, setWinterPick] = useState(() => {
    try { return byId(localStorage.getItem(WINTER_TRACK_KEY), WINTER_TRACK).id } catch { return WINTER_TRACK }
  })
  const trackId = winter ? winterPick : pick

  useEffect(() => {
    let live = true
    fetch(TRACKS[0].src, { method: 'HEAD' })
      .then((r) => live && setAvailable(r.ok && !/text\/html/.test(r.headers.get('content-type') || '')))
      .catch(() => live && setAvailable(false))
    return () => { live = false }
  }, [])

  const player = () => {
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.loop = true
      audio.current.preload = 'none'
      audio.current.volume = 0.3 // iPhones ignore this; the files themselves are mixed quietly
      audio.current.addEventListener('playing', () => setPlaying(true))
      audio.current.addEventListener('pause', () => setPlaying(false))
      audio.current.addEventListener('ended', () => setPlaying(false))
    }
    return audio.current
  }
  const load = (a, id) => {
    const src = byId(id).src
    if (a.src !== new URL(src, location.href).href) { a.src = src; a.load() }
  }

  // Keep playing (or paused) to match the switch; pause while the app is in the background.
  useEffect(() => {
    if (!available) return
    const a = player()
    load(a, trackId)
    if (muted || document.hidden) a.pause()
    else a.play().catch(() => { /* the phone needs a tap first */ })
    const onVis = () => { if (document.hidden) a.pause(); else if (!muted) a.play().catch(() => {}) }
    document.addEventListener('visibilitychange', onVis)
    return () => { document.removeEventListener('visibilitychange', onVis); a.pause() }
  }, [trackId, muted, available])

  const remember = (key, value) => { try { localStorage.setItem(key, value) } catch { /* private mode */ } }

  /** Start the picked sound (called right inside the tap, so iPhones allow it). */
  const play = () => {
    if (available) { const a = player(); load(a, trackId); a.play().catch(() => {}) }
    remember(MUTE_KEY, '0')
    setMuted(false)
  }
  const mute = () => {
    audio.current?.pause()
    remember(MUTE_KEY, '1')
    setMuted(true)
  }
  /** One button: play when nothing is sounding (even if it was left "on" but the phone blocked it), mute when it is. */
  const toggle = () => (playing ? mute() : play())

  /** Picking a sound starts it. */
  const choose = (id) => {
    if (available) { const a = player(); load(a, id); a.play().catch(() => {}) } // inside the tap
    remember(winter ? WINTER_TRACK_KEY : TRACK_KEY, id)
    remember(MUTE_KEY, '0')
    if (winter) setWinterPick(id)
    else setPick(id)
    setMuted(false)
  }

  return { muted, playing, toggle, play, mute, available, trackId, choose }
}

/** Me tab: big rows to pick a sound, one big switch, and the music credits. */
export function MusicCard({ music }) {
  const on = music.playing && music.available
  // Folds away like Appearance (Lee, Dec 12); closed, it shows what's playing
  const now = music.available === false ? 'Not added yet' : on ? `${byId(music.trackId).name}, playing` : 'Off'
  return (
    <Fold id="me-music" headingId="music-h" icon="🎵" title="Background music" summary={now} className="mb-6">
      <p className="m-0 text-lg text-ink-soft">
        {music.available === false
          ? 'The music isn’t added to the app yet.'
          : 'Pick a sound. It keeps playing until you turn it off. It stops when you leave the app.'}
      </p>
      <div role="radiogroup" aria-labelledby="music-h" className="mt-4 grid gap-2">
        {TRACKS.map((t) => {
          const picked = music.trackId === t.id
          return (
            <button key={t.id} type="button" role="radio" aria-checked={picked} disabled={!music.available}
              onClick={() => music.choose(t.id)}
              className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-4 py-2 text-left transition disabled:opacity-50 ${
                picked ? 'border-brand bg-field' : 'border-line bg-field'}`}>
              <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${
                picked ? 'border-brand bg-brand text-on-brand' : 'border-line-strong'}`}>
                {picked && (
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-xl font-bold text-ink">{t.name}</span>
                <span className="block text-base text-ink-soft">{t.note}{picked && on ? ' · Playing' : ''}</span>
              </span>
            </button>
          )
        })}
      </div>
      <button type="button" onClick={music.toggle} disabled={!music.available} aria-pressed={on}
        className={`mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 px-4 text-xl font-bold transition disabled:opacity-50 ${
          on ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-field text-ink'}`}>
        {on ? 'Music is on · Turn off' : 'Music is off · Turn on'}
      </button>
      <p className="m-0 mt-4 text-sm text-ink-soft">
        Music credits: Mozart, Serenade K.375, Adagio, played by the Soni Ventorum Wind Quintet (1978), from the
        Al Goldstein collection, Pandora Music repository. Licensed{' '}
        <a href="https://creativecommons.org/licenses/by-sa/2.0/" target="_blank" rel="noopener noreferrer" className="underline">CC BY-SA 2.0</a>;
        cleaned and volume-levelled for this app. Garden birds by ezwa (pdsounds.org), public domain. Night crickets by Lisa Redfern (SoundBible), public domain.
        Winter piano: “Calm Christmas Piano” by Clavier-Music, from Pixabay; volume-levelled for this app.
      </p>
    </Fold>
  )
}

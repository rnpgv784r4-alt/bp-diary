/**
 * "Winter lake" look (Lee, Dec 28, 2026): his two winter watercolors behind the same layout as Fishing trip.
 * By day a cardinal looks around, pecks and flutters, clouds drift across the open sky, and snow falls steadily. At night the background is Lee's own
 * 11.5-second film of the scene (Dec 28: "Make this the background instead"): the owl turns its head and spreads its wings,
 * with the northern lights travelling along their bands (made part of the film) and light snow falling over it.
 *
 * Every layer sits in one box that covers the screen like the painting does, so positions are percentages of the
 * painting (852 × 1846). The pictures, positions and keyframes are generated together (src/winter.gen.css) from the
 * same code as the previews Lee approved. Motion is transforms and opacity only (no masks: the iPhone lesson); it
 * pauses when the app is in the background and stops with Reduce Motion. Decorative only: hidden from VoiceOver.
 */
import { useEffect, useRef } from 'react'
import '../winter.gen.css'

const base = import.meta.env.BASE_URL || './'
const pic = (name) => `${base}scenes/winter-${name}.webp`
const Img = ({ name, className }) => <img src={pic(name)} alt="" className={className} decoding="async" draggable="false" />

function Snow({ when }) {
  return (
    <div className={`wn-snow ${when}`}>
      {[1, 2, 3].map((k) => (
        <div key={k} className={`wn-sway s${k}`}>
          <div className={`wn-fall s${k}`} style={{ backgroundImage: `url(${pic(`snow-${when}-${k}`)})` }} />
        </div>
      ))}
    </div>
  )
}

/**
 * The night film: silent, looping, never full screen. It is started from code (not the autoplay attribute) so an iPhone
 * that won't start it (Low Power Mode, or no connection: the film is not kept offline) just shows the still picture, and
 * the first touch tries again. It stops while the app is in the background and stays still with Reduce Motion.
 */
function NightFilm() {
  const ref = useRef(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return undefined
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    v.muted = true
    v.defaultMuted = true
    const sync = () => {
      if (document.hidden || still?.matches) v.pause()
      else v.play()?.catch?.(() => {})
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    document.addEventListener('pointerdown', sync, { passive: true })
    still?.addEventListener?.('change', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      document.removeEventListener('pointerdown', sync)
      still?.removeEventListener?.('change', sync)
    }
  }, [])
  return (
    <video ref={ref} className="winter-img wn-film" src={`${base}scenes/winter-night.mp4`} poster={pic('night-poster')}
      muted loop playsInline preload="auto" disablePictureInPicture tabIndex={-1} data-testid="winter-film" />
  )
}

export default function WinterScene({ night }) {
  return (
    <div className={`fish-scene winter-scene ${night ? 'is-night' : 'is-day'}`} aria-hidden="true" data-testid="winter-scene">
      <div className="winter-box">
        {night ? <NightFilm /> : (
          <>
            <Img name="day" className="winter-img" />
            {/* Clouds travel left to right in the open sky; the still front keeps them behind the birch, pines and hills */}
            <div className="wn-sky">
              {/* Big clouds behind move slowly; the smaller ones in front move faster (Lee, Dec 28) */}
              <div className="wn-clouds far" style={{ backgroundImage: `url(${pic('clouds-day-far')})` }} />
              <div className="wn-clouds near" style={{ backgroundImage: `url(${pic('clouds-day')})` }} />
            </div>
            <Img name="day-front" className="wn-sky-front" />
            <div className="wn-card">
              <Img name="card-body" className="wn-card-body" />
              <Img name="card-wing" className="wn-card-wing" />
              <Img name="card-head" className="wn-card-head" />
            </div>
          </>
        )}
        <Snow when={night ? 'night' : 'day'} />
      </div>
    </div>
  )
}

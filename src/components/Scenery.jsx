import { useEffect, useState } from 'react'
import { SCENES } from '../lib/scene.js'

const CLOUDY = new Set(['sunrise', 'morning', 'evening'])

/**
 * The watercolor lake-and-mountains painting at the top of every screen, fading into the page.
 * Tall on Today, a short band elsewhere. A thin mist drifts slowly left to right over the lower
 * half (CSS only; paused when the app is in the background, still with Reduce Motion).
 * Purely decorative: aria-hidden, and never behind body text.
 */
export default function Scenery({ scene, tall }) {
  const [shown, setShown] = useState([scene]) // the old painting stays underneath while the new one fades in
  useEffect(() => {
    setShown((s) => (s[s.length - 1] === scene ? s : [s[s.length - 1], scene]))
    const t = setTimeout(() => setShown([scene]), 2500)
    return () => clearTimeout(t)
  }, [scene])

  return (
    <div aria-hidden="true" className={`scenery ${tall ? 'scenery-tall' : 'scenery-short'} print:hidden`}>
      {shown.map((k, i) => (
        <img key={k} src={SCENES[k].src} alt="" decoding="async" fetchPriority={i === shown.length - 1 ? 'high' : 'low'}
          className={`scenery-img ${shown.length > 1 && i === shown.length - 1 ? 'scenery-in' : ''}`}
          style={{ objectPosition: `${SCENES[k].x} 62%` }} />
      ))}
      {/* Slow cloud wisps only where the painting has a daytime sky (sunrise, morning, evening) */}
      {CLOUDY.has(scene) && (
        <div className="clouds">
          <div className="cloud-layer cloud-a" />
          <div className="cloud-layer cloud-b" />
        </div>
      )}
      <div className="mist">
        <div className="mist-layer mist-a" />
        <div className="mist-layer mist-b" />
      </div>
    </div>
  )
}

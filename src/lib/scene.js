import { useEffect, useState } from 'react'

/*
 * Time-of-day watercolor scenes behind the top of each screen.
 * Sunrise and sunset are estimated from the date (season) and the phone's clock, for the middle
 * of the US (latitude 38.6°, about St. Louis). No location is asked for or used.
 */

// top: the colour of the painting's top edge; the phone's status bar is painted in it, so the sky runs to the top (Lee, Dec 11)
export const SCENES = {
  // Day paintings with drifting cloud layers (Lee, Dec 11): base = sky colors and glow + land; far/mid/near = the clouds' light and shade
  sunrise: { top: '#d3c2b2', src: './scenes/sunrise.webp', x: '20%', dark: false,
    layers: { w: 1280, h: 720, period: 1160, blend: 'overlay', base: './scenes/sunrise-base.webp', far: './scenes/sunrise-far.webp',
      mid: './scenes/sunrise-mid.webp', near: './scenes/sunrise-near.webp', land: './scenes/sunrise-land.webp' } },
  morning: { top: '#dbd6d3', src: './scenes/morning.webp', x: '52%', dark: false,
    layers: { w: 1280, h: 720, period: 1160, blend: 'overlay', base: './scenes/morning-base.webp', far: './scenes/morning-far.webp',
      mid: './scenes/morning-mid.webp', near: './scenes/morning-near.webp', land: './scenes/morning-land.webp' } },
  afternoon: { top: '#8dc1f1', src: './scenes/afternoon.webp', x: '62%', dark: false,
    layers: { w: 1280, h: 720, period: 1160, blend: 'overlay', base: './scenes/afternoon-base.webp', far: './scenes/afternoon-far.webp',
      mid: './scenes/afternoon-mid.webp', near: './scenes/afternoon-near.webp', land: './scenes/afternoon-land.webp' } },
  evening: { top: '#d9a99d', src: './scenes/evening.webp', x: '76%', dark: false,
    layers: { w: 1280, h: 720, period: 1160, blend: 'overlay', base: './scenes/evening-base.webp', far: './scenes/evening-far.webp',
      mid: './scenes/evening-mid.webp', near: './scenes/evening-near.webp', land: './scenes/evening-land.webp' } },  // golden hour, sun low on the right
  'early-dusk': { top: '#9c8fb9', src: './scenes/early-dusk.webp', x: '50%', dark: false,
    layers: { w: 1280, h: 720, period: 1160, blend: 'overlay', base: './scenes/early-dusk-base.webp', far: './scenes/early-dusk-far.webp',
      mid: './scenes/early-dusk-mid.webp', near: './scenes/early-dusk-near.webp', land: './scenes/early-dusk-land.webp' } },
  // Late dusk moves too (Lee, Dec 11): the stars drift slowly left to right (cut out of the painting into their own layer,
  // the moon kept in front of them), and two bands of fog roll right to left, along the treeline and along the far shore.
  'late-dusk': { top: '#765f9c', src: './scenes/late-dusk.webp', x: '76%', dark: true,
    layers: { w: 1600, h: 900, period: 1600, base: './scenes/late-dusk-base.webp', far: './scenes/late-dusk-stars.webp',
      moon: './scenes/late-dusk-moon.webp', moonAlways: true, mid: './scenes/late-dusk-fog-a.webp', near: './scenes/late-dusk-fog-b.webp',
      speed: { far: 1.6, mid: -7, near: -11 } } },
  // Today shows the moon (a little brighter than the sky, warm glow); the other tabs use the same sky with no moon (Lee, Dec 10: too busy)
  night: { top: '#0a1729', src: './scenes/night-today.webp', short: './scenes/night-nomoon.webp',
    // Other tabs: the daytime mountains at night, same height and place as by day (day frame, sunrise position 20% 62%),
    // a soft moon rising behind the far ridges and lighting the ridges the sun lights by day,
    // between the drifting cloud layers (far sky and middle clouds behind, front clouds ahead), valley mist fading into the page (Lee, Dec 11)
    noMoon: { moon: './scenes/night-day-moon.webp', mountains: './scenes/night-day-mountains-2.webp', mist: './scenes/night-day-mist.webp', pos: '20% 62%' },
    // (mid layer: the 3 painted stars were cut out so nothing drifts across the moon, Lee Dec 11)
    // Layers so the painted clouds drift (far sky, middle clouds, front clouds), with fixed mountains and moon. Strips repeat every 748 px.
    layers: { w: 1008, h: 678, period: 748, far: './scenes/night-layer-far.webp', mid: './scenes/night-layer-mid-nostars.webp',
      near: './scenes/night-layer-near.webp', land: './scenes/night-layer-land.webp', moon: './scenes/night-layer-moon.webp' },
    x: '84%', dark: true, drop: '18%', sky: '#09172a',
    tall: { top: '6.4rem', height: '17rem', x: '50%', y: '100%' } },  // Lee, Dec 11: show the whole painting on Today, the hills under the moon too  // on Today: the whole moon shows, beside and below the title, above the card   // open sky, large gentle moon; set lower so the moon clears the title
}

const LAT = 38.6 * Math.PI / 180

/** Minutes after local midnight of sunrise and sunset for this date (approximate, ±15 min). */
export function sunTimes(date) {
  const start = new Date(date.getFullYear(), 0, 0)
  const n = Math.floor((date - start) / 86400000)
  const decl = (23.44 * Math.PI / 180) * Math.sin((2 * Math.PI * (284 + n)) / 365)
  const cosH = (Math.cos(90.833 * Math.PI / 180) - Math.sin(LAT) * Math.sin(decl)) / (Math.cos(LAT) * Math.cos(decl))
  const half = (Math.acos(Math.max(-1, Math.min(1, cosH))) * 180 / Math.PI / 15) * 60 // minutes from noon
  // Solar noon is about 12:00 standard time; an hour later when the clock is moved ahead (summer time).
  const jan = new Date(date.getFullYear(), 0, 1).getTimezoneOffset()
  const jul = new Date(date.getFullYear(), 6, 1).getTimezoneOffset()
  const dst = date.getTimezoneOffset() < Math.max(jan, jul) ? 60 : 0
  const noon = 12 * 60 + dst
  return { rise: noon - half, set: noon + half, noon }
}

/** Which painting fits this moment. */
export function sceneAt(date = new Date()) {
  const m = date.getHours() * 60 + date.getMinutes()
  const { rise, set, noon } = sunTimes(date)
  if (m >= rise - 45 && m < rise + 90) return 'sunrise'
  if (m >= rise + 90 && m < noon + 60) return 'morning'
  if (m >= noon + 60 && m < set - 75) return 'afternoon'
  if (m >= set - 75 && m < set + 10) return 'evening'
  if (m >= set + 10 && m < set + 40) return 'early-dusk'
  if (m >= set + 40 && m < set + 80) return 'late-dusk'
  return 'night'
}

/** Day or Night chosen by hand wins over the clock (Lee, Dec 11): Day at night shows the sunrise painting,
 *  Night in daytime shows the night sky. Automatic (and a ?scene= preview) keeps the clock's painting. */
export function sceneForMode(key, pref) {
  if (pref === 'light' && SCENES[key]?.dark) return 'sunrise'
  if (pref === 'dark' && !SCENES[key]?.dark) return 'night'
  return key
}

/** The current scene, checked every minute and whenever the app comes back to the screen. */
export function useScene() {
  // Preview any scene with ?scene=night (sunrise, morning, afternoon, evening, early-dusk, late-dusk, night).
  const pinned = (() => { try { const s = new URLSearchParams(location.search).get('scene'); return SCENES[s] ? s : null } catch { return null } })()
  const [key, setKey] = useState(() => pinned || sceneAt())
  useEffect(() => {
    const check = () => setKey(pinned || sceneAt())
    const id = setInterval(check, 60000)
    const onVis = () => {
      document.documentElement.classList.toggle('app-hidden', document.hidden) // pauses the mist
      if (!document.hidden) check()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [])
  return key
}

import { useEffect, useRef, useState } from 'react'
import { SCENES } from '../lib/scene.js'
import Birds from './Birds.jsx'


/**
 * The watercolor lake-and-mountains painting at the top of every screen, fading into the page.
 * Tall on Today, a short band elsewhere. A thin mist drifts slowly left to right over the lower
 * half (CSS only; paused when the app is in the background, still with Reduce Motion).
 * Purely decorative: aria-hidden, and never behind body text.
 */
/** The "drop" (painting set lower under a flat band of its own sky) only matters where a moon must clear the header.
 *  The other tabs show no moon at night, so their painting runs right up to the top: sky behind the header (Lee, Dec 10). */
const dropOf = (k, tall) => (!tall && SCENES[k].short ? null : SCENES[k].drop)

export default function Scenery({ scene, tall }) {
  const [shown, setShown] = useState([scene]) // the old painting stays underneath while the new one fades in
  useEffect(() => {
    setShown((s) => (s[s.length - 1] === scene ? s : [s[s.length - 1], scene]))
    const t = setTimeout(() => setShown([scene]), 2500)
    return () => clearTimeout(t)
  }, [scene])

  return (
    <div aria-hidden="true" className={`scenery ${tall ? 'scenery-tall' : 'scenery-short'} ${tall && SCENES[scene].sky ? 'scenery-long' : ''} ${!tall && !dropOf(scene, false) ? 'scenery-dayfade' : ''} print:hidden`}
      style={dropOf(scene, tall) ? { background: `linear-gradient(${SCENES[scene].sky} 0%, ${SCENES[scene].sky} 30%, transparent 55%)` } : undefined}>
      {shown.map((k, i) => {
        const sc = SCENES[k]
        const drop = dropOf(k, tall)
        const cls = `scenery-img ${drop ? 'scenery-drop' : ''} ${shown.length > 1 && i === shown.length - 1 ? 'scenery-in' : ''}`
        const pos = tall && sc.tall ? [sc.tall.x, sc.tall.y || '50%'] : [sc.x, sc.y || '62%']
        const style = { objectPosition: `${pos[0]} ${pos[1]}`,
          // A painting with a "drop" sits a little lower, under an extension of its own night sky, so the moon clears the header
          ...(drop ? { top: drop, height: `calc(100% - ${drop})` } : null),
          // Today can set the painting's exact size, so the whole moon sits between the title and the card
          ...(tall && sc.tall ? { top: `calc(${sc.tall.top} + env(safe-area-inset-top))`, height: sc.tall.height } : null) }
        // Other tabs at night: the daytime mountains with a small moon rising behind them, and the night's drifting clouds
        // behind them (far sky, middle clouds) and in front (front clouds), then valley mist fading into the page (Lee, Dec 11)
        if (!tall && sc.noMoon) return <LayeredPainting key={k} layers={noMoonLayers(sc)}
          moon={!!sc.noMoon.moon} cls={cls} style={style} pos={pos} />
        if (sc.layers) return <LayeredPainting key={k} layers={sc.layers} moon={tall} cls={cls} style={style} pos={pos} />
        return <img key={k} src={(!tall && sc.short) || sc.src} alt="" decoding="async" fetchPriority={i === shown.length - 1 ? 'high' : 'low'}
          className={cls} style={style} />
      })}
      <div className="mist">
        <div className="mist-layer mist-a" />
        <div className="mist-layer mist-b" />
      </div>
      {/* Day paintings on the other tabs: one smooth veil to the page color instead of a fade on every layer */}
      {!tall && !dropOf(scene, false) && <div className="scenery-veil" />}
      <Birds key={scene} scene={scene} tall={tall} />
      {tall && SCENES[scene].sky && <div className="scenery-scrim" />}
    </div>
  )
}

/* Painting split into layers (Lee, Dec 10: "animate the clouds in the picture", with depth):
   far sky (stars and haze) → moon (Today only, fixed) → middle clouds → front cloud banks → mountains (fixed).
   Each cloud layer is a seamless strip that slides left to right, the nearer ones a little faster.
   Moved by JavaScript (background-position, ~30 frames a second) so it also works inside the painting's fade on iPhone.
   Still with Reduce Motion, and paused while the app is in the background. */
const SPEED = { far: 2.5, mid: 5, near: 10 } // painting pixels per second (the painting is about 1000 px wide)

const CLOUDS = { t: 0, at: 0 } // shared cloud clock (seconds of drift so far, time of the last advance)
/** The other-tabs night layers, made once per scene, so the painting isn't rebuilt (and the clouds don't jump) on every render. */
const NO_MOON = new Map()
const noMoonLayers = (sc) => NO_MOON.get(sc) || NO_MOON.set(sc,
  { ...sc.layers, moon: sc.noMoon.moon, mountains: sc.noMoon.mountains, land: sc.noMoon.mist, imgPos: sc.noMoon.pos }).get(sc)

function LayeredPainting({ layers: L, moon, cls, style, pos }) {
  const far = useRef(null), mid = useRef(null), near = useRef(null)
  useEffect(() => {
    const els = [['far', far.current], ['mid', mid.current], ['near', near.current]]
    const px = parseFloat(pos[0]) / 100, py = parseFloat(pos[1]) / 100
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let raf = 0, last = 0
    const dpr = window.devicePixelRatio || 1
    const shown = {} // last position written per layer, in whole screen pixels
    const draw = () => {
      const box = els[0][1]
      if (!box) return
      const cw = box.clientWidth, ch = box.clientHeight
      const s = Math.max(cw / L.w, ch / L.h) // the same "cover" fit as the mountains and moon images
      const ox = (cw - L.w * s) * px, oy = (ch - L.h * s) * py
      for (const [name, el] of els) {
        if (!el) continue
        // Battery (Dec 11): only touch the layer when it has moved at least one whole screen pixel.
        // The picture on screen is identical; the phone just skips redraws that would change nothing.
        const sp = L.speed?.[name] ?? SPEED[name] // a painting can set its own speeds (negative = right to left)
        const x = Math.round((ox + ((CLOUDS.t * sp) % L.period) * s) * dpr) / dpr
        const key = `${x}|${cw}|${ch}`
        if (shown[name] === key) continue
        shown[name] = key
        el.style.backgroundSize = `${L.period * s}px ${L.h * s}px`
        el.style.backgroundPosition = `${x}px ${oy}px`
      }
    }
    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      if (document.hidden) { last = now; return }
      const dt = last ? Math.min(now - last, 100) : 0
      if (dt < 33 && last) return // about 30 frames a second is plenty for clouds
      last = now
      // One shared clock for every painting: changing tabs (Today's big moon → the mountains) never restarts the clouds,
      // they keep flowing from where they were (Lee, Dec 11). Two paintings cross-fading in the same frame advance it once.
      if (now > CLOUDS.at) { if (CLOUDS.at) CLOUDS.t += Math.min(now - CLOUDS.at, 100) / 1000; CLOUDS.at = now }
      draw()
    }
    draw()
    if (!still) raf = requestAnimationFrame(tick)
    const onResize = () => draw()
    window.addEventListener('resize', onResize)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize) }
  }, [L, pos[0], pos[1]])
  // Day paintings (Lee, Dec 11): the base holds the sky's colors and sun glow; the cloud strips carry only the clouds'
  // light and shade and are blended in (overlay), so the clouds move while the glow stays where it was painted.
  const blend = L.blend ? { mixBlendMode: L.blend } : null
  const strip = (src) => ({ ...style, ...blend, backgroundImage: `url(${src})`, backgroundRepeat: 'repeat-x' })
  // The still pictures (moon, mountains, mist) can sit in their own frame: the night mountains use the day painting's
  // frame and position, so they stand exactly as tall and in the same place as by day (Lee, Dec 11)
  const still = L.imgPos ? { ...style, objectPosition: L.imgPos } : style
  return (
    <>
      {L.base ? <img src={L.base} alt="" decoding="async" className={cls} style={style} />
        : <div ref={far} className={cls} style={strip(L.far)} />}
      {L.base && <div ref={far} className={cls} style={strip(L.far)} />}
      {(moon || L.moonAlways) && L.moon && <img src={L.moon} alt="" decoding="async" className={cls} style={still} />}
      <div ref={mid} className={cls} style={strip(L.mid)} />
      {L.mountains && <img src={L.mountains} alt="" decoding="async" className={cls} style={still} />}
      {/* With the mountains: the front clouds thinner, so the peaks show through them */}
      <div ref={near} className={cls} style={L.mountains ? { ...strip(L.near), opacity: 0.55 } : strip(L.near)} />
      {L.land && <img src={L.land} alt="" decoding="async" className={cls} style={still} />}
    </>
  )
}

import { useEffect, useRef } from 'react'

/*
 * Birds flying across the daytime paintings (Lee, Dec 11): each painting has its own kind of flight.
 *   sunrise     — geese in a V, crossing slowly toward the light
 *   morning     — a few songbirds bounding along (flap, glide, flap)
 *   afternoon   — two hawks circling high on the warm air, mostly gliding
 *   evening     — a ribbon of small birds flowing home toward the low sun
 *   early-dusk  — a pair of herons, slow deep wingbeats, low over the water
 * Small soft silhouettes (body, head and wings that bend through each beat), only in the sky (never over the reading).
 * Moved by JavaScript (~30 frames a second) in their own layer, not inside the painting's fade, so they work on iPhone.
 * None with Reduce Motion; paused while the app is in the background. Purely decorative (aria-hidden).
 */

const TAU = Math.PI * 2
const rnd = (i, k = 1) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x) } // steady per-bird jitter

/* A bird seen from a little below and to the side, head toward +x. Only the wings change from frame to frame.
   f = wing position: 1 = top of the upstroke, -1 = bottom of the downstroke. The wings bend at the wrist
   and look a little shorter at the top and bottom of the beat, like a real wingbeat. */
const n = (v) => v.toFixed(2)
function wingPath(f, span = 11) {
  const reach = span * (0.9 + 0.1 * (1 - Math.abs(f)))       // foreshortened at the ends of the beat
  // wings sweep high on the upstroke but only a little below level on the downstroke, like a real bird
  const wy = f >= 0 ? -3.3 * f - 0.3 : -1.3 * f - 0.3, ty = f >= 0 ? -5.6 * f : -2.6 * f
  let d = ''
  for (const s of [-1, 1]) {
    d += `M${n(s * 1.1)} -0.2 Q${n(s * 3)} ${n(wy - 0.9)} ${n(s * 5.4)} ${n(wy)} Q${n(s * (reach - 2.6))} ${n((wy + ty) / 2 - 0.5)} ${n(s * reach)} ${n(ty)} `
       + `Q${n(s * (reach - 3.2))} ${n((wy + ty) / 2 + 0.9)} ${n(s * 5.1)} ${n(wy + 1.2)} Q${n(s * 2.7)} ${n(wy * 0.4 + 1.4)} ${n(s * 0.9)} 1.1Z`
  }
  return d
}
/** Bodies: geese and herons have long necks; small birds and hawks are compact. */
const BODY = {
  goose: { span: 11, body: 'M-4.6 0.4 Q-2 -1.6 2.2 -0.7 L6.2 -1.5 Q7.4 -1.7 7.6 -1 Q7 -0.5 6 -0.6 L2.4 0.6 Q-1 1.6 -4.6 0.4Z' },
  small: { span: 9, body: 'M-3.6 0.5 Q-1.6 -1.4 1.8 -0.9 Q3.2 -0.9 3.4 -0.2 Q2.6 0.8 0.4 1 Q-2 1.4 -3.6 0.5Z' },
  hawk: { span: 13, body: 'M-5 0.3 L-3.6 -0.8 Q-1 -1.5 2.2 -0.9 Q3.6 -0.7 3.6 0 Q2.8 0.9 0.2 1.1 L-3.6 0.9Z' },
  heron: { span: 13, body: 'M-9 0.6 L-3.5 0.3 Q-1.5 -1.4 1.6 -0.8 Q3 -2.6 4.6 -1.2 Q5.2 -0.6 7.8 -0.5 L5 0.1 Q3.4 0.4 1.8 0.9 Q-1 1.5 -3.5 0.9 L-9 0.9Z' },
}
/** A real wingbeat: the downstroke is quicker than the upstroke. */
const beat = (ph) => Math.sin(ph + 0.45 * Math.sin(ph))

/* Each pattern: how many birds, their kind, and where bird i is at time t (seconds).
   x, y are fractions of the sky box (0..1); x may run past the edges while birds enter and leave.
   s = size, f = wing position (-1..1), r = tilt in degrees, d = heading (1 right, -1 left), o = opacity (farther = fainter). */
const PATTERNS = {
  sunrise: { n: 9, kind: 'goose', fn(i, t) {
    // Every pass is different (Lee, Dec 11: "not strict geometric formations every time"):
    // a loose V, a lopsided V, a long uneven line, a straggly bunch, or just a few birds; different
    // numbers, height, angle and speed each time, and the geese keep shifting a little in their places.
    const k = Math.floor(t / 70), tp = t - k * 70
    const T = 40 + rnd(k, 11) * 16, p = (tp - rnd(k, 12) * 10) / T
    const count = 3 + Math.floor(rnd(k, 13) * 7)              // 3 to 9 geese
    if (i >= count || p < 0) return { x: 9, y: 0, s: 1, f: 0, r: 0, d: -1, o: 0 }
    const shape = Math.floor(rnd(k, 14) * 5)
    let dx = 0, dy = 0
    if (shape <= 1) {            // V, often lopsided: more birds on one arm
      const lean = shape === 0 ? 0.5 : 0.25 + rnd(k, 15) * 0.5
      const side = i === 0 ? 0 : rnd(i, k + 20) < lean ? -1 : 1
      const rank = i === 0 ? 0 : 1 + Math.floor((i - 1) / 2) + (rnd(i, k) < 0.3 ? 1 : 0)
      dx = rank * 0.07; dy = side * rank * (0.045 + rnd(k, 16) * 0.025)
    } else if (shape === 2) {    // a long, slightly curved line, trailing up or down
      const dir = rnd(k, 17) < 0.5 ? -1 : 1
      dx = i * 0.065; dy = dir * i * 0.03 + Math.sin(i * 0.9) * 0.015
    } else if (shape === 3) {    // a straggly bunch
      dx = rnd(i, k + 30) * 0.3; dy = (rnd(i, k + 31) - 0.5) * 0.16
    } else {                     // a few birds far apart
      dx = i * (0.12 + rnd(i, k + 32) * 0.08); dy = (rnd(i, k + 33) - 0.5) * 0.12
    }
    dx += (rnd(i, k + 40) - 0.5) * 0.02; dy += (rnd(i, k + 41) - 0.5) * 0.015
    const wob = Math.sin(t * 0.37 + i * 1.7) * 0.014, wob2 = Math.cos(t * 0.29 + i * 2.3) * 0.012
    const y0 = 0.22 + rnd(k, 18) * 0.22, climb = (rnd(k, 19) - 0.3) * 0.16
    const x = 1.2 - p * 1.55 + dx + wob
    const y = y0 - p * climb + dy + wob2
    const f = beat(t * (1.6 + rnd(i, k + 50) * 0.5) * TAU + i * 1.9)
    const far = Math.min(1, dx * 3)
    return { x, y: y - f * 0.004, s: 0.66 - far * 0.08 + (rnd(i, k + 51) - 0.5) * 0.06, f, r: -3 + wob * 60, d: -1, o: 0.95 - far * 0.2 }
  } },
  morning: { n: 6, kind: 'small', fn(i, t) {
    const k = Math.floor(t / 50), count = 1 + Math.floor(rnd(k, 21) * 6) // 1 to 6 songbirds, never the same twice
    if (i >= count) return { x: 9, y: 0, s: 1, f: 0, r: 0, d: 1, o: 0 }
    const T = 26 + rnd(k, 22) * 10, p = ((t - k * 50) - rnd(i, k) * 4) / T
    const x = -0.15 + p * 1.35 + rnd(i, k + 2) * 0.18, base = 0.15 + rnd(k, 23) * 0.15 + rnd(i, k + 3) * 0.14
    // bounding flight: a quick burst of wingbeats rising, then wings tucked, falling a little
    const ph = (t * (0.9 + rnd(i, 5) * 0.3) + rnd(i, 4)) % 1
    const flapping = ph < 0.5
    const f = flapping ? beat(t * 5 * TAU + i) : -0.85
    const y = base + 0.03 * Math.cos(ph * TAU)
    return { x, y, s: 0.6 + rnd(i, 6) * 0.08, f, r: flapping ? -6 : 5, d: 1, o: 0.9 }
  } },
  afternoon: { n: 2, kind: 'hawk', fn(i, t) {
    // wide slow circles that wander across the sky, wings held in a shallow V
    const a = t * TAU / (26 + i * 7) + i * 2.4
    const cx = 0.3 + i * 0.38 + Math.sin(t / 40 + i) * 0.08, cy = 0.2 + i * 0.06
    const x = cx + Math.cos(a) * 0.12, y = cy + Math.sin(a) * 0.05
    const flapping = Math.sin(t * 0.35 + i * 3) > 0.94 // a few wingbeats now and then, otherwise soaring
    const f = flapping ? beat(t * 2.2 * TAU) : 0.22 + Math.sin(t * 1.3 + i) * 0.05
    return { x, y, s: 0.95 - i * 0.12, f, r: Math.cos(a) * 14, d: Math.sin(a) > 0 ? -1 : 1, o: 0.9 - i * 0.15 }
  } },
  evening: { n: 14, kind: 'small', fn(i, t) {
    const k = Math.floor(t / 60), count = 4 + Math.floor(rnd(k, 61) * 11) // 4 to 14 birds, a looser or tighter ribbon each time
    if (i >= count) return { x: 9, y: 0, s: 1, f: 0, r: 0, d: 1, o: 0 }
    const spread = 0.2 + rnd(k, 62) * 0.5, T = 32 + rnd(k, 63) * 12
    const p = ((t - k * 60) - rnd(i, k) * spread * 12) / T
    const x = -0.2 + p * 1.45 + (rnd(i, k + 3) - 0.5) * 0.06, wave = Math.sin(p * TAU * (0.8 + rnd(k, 64)) + i * 0.5)
    const y = 0.22 + rnd(k, 65) * 0.16 + wave * 0.05 + (rnd(i, k) - 0.5) * (0.05 + spread * 0.1) - p * 0.06
    const f = (t * 0.7 + rnd(i, 7)) % 1 < 0.8 ? beat(t * (4 + rnd(i, 8)) * TAU + i * 1.3) : -0.6
    return { x, y, s: 0.42 + rnd(i, 9) * 0.08, f, r: wave * 8, d: 1, o: 0.7 + rnd(i, 10) * 0.3 }
  } },
  'early-dusk': { n: 3, kind: 'heron', fn(i, t) {
    const k = Math.floor(t / 55), count = 1 + Math.floor(rnd(k, 71) * 3) // 1 to 3 herons
    if (i >= count) return { x: 9, y: 0, s: 1, f: 0, r: 0, d: -1, o: 0 }
    const T = 36 + rnd(k, 72) * 10, p = ((t - k * 55) - rnd(i, k) * 3) / T
    const x = 1.15 - p * 1.35 + i * (0.06 + rnd(i, k + 1) * 0.1), y = 0.42 + rnd(k, 73) * 0.12 + (rnd(i, k + 2) - 0.5) * 0.06 + Math.sin(t * 0.6 + i) * 0.006
    const f = beat(t * 1.5 * TAU + i * 0.9) * 0.85
    return { x, y: y - f * 0.004, s: 1.05 - i * 0.1, f, r: 2, d: -1, o: 0.92 - i * 0.12 }
  } },
  // Late dusk (Lee, Dec 11): a few small birds heading home, high and far away, crossing right to left
  'late-dusk': { n: 4, kind: 'small', fn(i, t) {
    const k = Math.floor(t / 50), count = 2 + Math.floor(rnd(k, 81) * 3) // 2 to 4 birds
    if (i >= count) return { x: 9, y: 0, s: 1, f: 0, r: 0, d: -1, o: 0 }
    const T = 30 + rnd(k, 82) * 10, p = ((t - k * 50) - rnd(i, k) * 4) / T
    const x = 1.15 - p * 1.4 + i * 0.05, y = 0.2 + rnd(k, 83) * 0.14 + (rnd(i, k + 1) - 0.5) * 0.08 + Math.sin(t * 0.7 + i) * 0.008
    const f = (t * 0.6 + rnd(i, 7)) % 1 < 0.75 ? beat(t * (4.2 + rnd(i, 8)) * TAU + i * 1.1) : -0.5
    return { x, y, s: 0.34 + rnd(i, 9) * 0.06, f, r: 0, d: -1, o: 0.55 + rnd(i, 10) * 0.2 }
  } },
}

/* A passenger jet very far away (Lee, Dec 11), on the dusk sky: a tiny silhouette still lit pink-white by the sun
   up high, a faint contrail behind it, and the blinking lights (white strobe, red beacon). It takes about two minutes
   to cross, high in the sky, then the sky is empty for a while. Fractions of the bird box, like the birds. */
const JET_SCENES = new Set(['late-dusk'])
const JET_PERIOD = 200, JET_CROSS = 120
function jetAt(t) {
  const k = Math.floor(t / JET_PERIOD), p = (t - k * JET_PERIOD) / JET_CROSS
  if (p > 1) return null
  const ltr = rnd(k, 91) < 0.5, y = 0.1 + rnd(k, 92) * 0.12, climb = (rnd(k, 93) - 0.5) * 0.06
  return { x: ltr ? -0.08 + p * 1.16 : 1.08 - p * 1.16, y: y - p * climb, d: ltr ? 1 : -1, r: ltr ? -climb * 30 : climb * 30 }
}

export const hasBirds = (scene) => !!PATTERNS[scene]

export default function Birds({ scene, tall }) {
  const svg = useRef(null)
  useEffect(() => {
    const P = PATTERNS[scene], el = svg.current
    if (!P || !el) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const g = [...el.querySelectorAll('g.bird')], wings = g.map((x) => x.querySelector('.wing'))
    const jet = el.querySelector('g.jet'), strobe = jet?.querySelector('.strobe'), beacon = jet?.querySelector('.beacon')
    const span = BODY[P.kind].span
    let raf = 0, last = 0, t = rnd(scene.length) * 20 // start part-way so birds may already be in view
    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      if (document.hidden) { last = now; return }
      const dt = last ? Math.min(now - last, 100) : 0
      if (dt < 33 && last) return
      last = now; t += dt / 1000
      const w = el.clientWidth, h = el.clientHeight, k = Math.min(1.25, Math.max(0.8, w / 400))
      for (let i = 0; i < g.length; i++) {
        const b = P.fn(i, t)
        const on = b.x > -0.1 && b.x < 1.1
        g[i].style.display = on ? '' : 'none'
        if (!on) continue
        const sc = b.s * k
        g[i].setAttribute('transform', `translate(${(b.x * w).toFixed(1)} ${(Math.max(0.03, b.y) * h).toFixed(1)}) rotate(${b.r.toFixed(1)}) scale(${(sc * b.d).toFixed(3)} ${sc.toFixed(3)})`)
        g[i].style.opacity = b.o
        wings[i].setAttribute('d', wingPath(b.f, span))
      }
      if (jet) {
        const j = jetAt(t)
        jet.style.display = j ? '' : 'none'
        if (j) {
          jet.setAttribute('transform', `translate(${(j.x * w).toFixed(1)} ${(j.y * h).toFixed(1)}) rotate(${j.r.toFixed(2)}) scale(${(k * 0.55 * j.d).toFixed(3)} ${(k * 0.55).toFixed(3)})`)
          strobe.style.opacity = (t % 1.3) < 0.08 ? 1 : 0          // quick white flash
          beacon.style.opacity = 0.25 + 0.75 * Math.max(0, Math.sin(t * TAU / 1.1)) ** 8 // slow red pulse
        }
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [scene])
  const P = PATTERNS[scene]
  if (!P) return null
  return (
    <svg ref={svg} className={`birds ${tall ? 'birds-tall' : 'birds-short'}`} aria-hidden="true" focusable="false">
      {Array.from({ length: P.n }, (_, i) => (
        <g key={i} className="bird" style={{ display: 'none' }}><path d={BODY[P.kind].body} /><path className="wing" d={wingPath(0, BODY[P.kind].span)} /></g>
      ))}
      {JET_SCENES.has(scene) && (
        <g className="jet" style={{ display: 'none' }}>
          {/* contrail behind (toward -x), fading out */}
          <path d="M-7 0.2 H-90" stroke="url(#jet-trail)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          {/* fuselage, swept wings, tail: a few pixels long at this distance */}
          <path d="M-7 0 Q-6 -0.9 4 -0.7 Q7.5 -0.5 8 0 Q7.5 0.5 4 0.7 Q-6 0.9 -7 0Z M1.5 -0.4 L-2.5 -4.6 L-1 -4.6 L3.4 -0.4Z M1.5 0.4 L-2.5 4.6 L-1 4.6 L3.4 0.4Z M-5.6 -0.3 L-7.6 -2.6 L-6.6 -2.6 L-4.4 -0.3Z"
            fill="rgb(236 222 232)" stroke="none" />
          <circle className="beacon" cx="-0.5" cy="0" r="1.1" fill="rgb(255 70 70)" stroke="none" />
          <circle className="strobe" cx="8" cy="0" r="1.3" fill="#fff" stroke="none" style={{ opacity: 0 }} />
        </g>
      )}
      <defs>
        <linearGradient id="jet-trail" x1="-7" x2="-90" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="rgb(245 235 245)" stopOpacity=".45" />
          <stop offset="1" stopColor="rgb(245 235 245)" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  )
}

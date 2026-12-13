/**
 * "Fishing trip" look (Lee, Dec 12): his two watercolor paintings of the lake, the dock, the lantern, the rowboat and
 * the cabin, as a fixed full-screen background behind the cards. Day painting by day, night painting at night.
 *
 * Everything that moves sits in one box that covers the screen exactly like the painting does, so every position
 * is a percentage of the painting (948 × 1659): drifting watercolor clouds, twinkling stars, a flickering lantern
 * and cabin windows, a fish rising now and then (rings only, it never jumps), loons gliding on the water, an eagle and a few geese by day,
 * and fireflies and a bat at night.
 *
 * Motion is CSS transforms and opacity only (smooth sub-pixel movement, no masks on any parent: the iPhone lesson).
 * It pauses when the app is in the background and stops with Reduce Motion. Decorative only: hidden from VoiceOver.
 */
import { useEffect, useState } from 'react'

const W = 948, H = 1659
const at = (x, y) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` })
const base = import.meta.env.BASE_URL || './'
const DRIFT_W = (780 / W) * 100, DRIFT_X = (80 / W) * 100 // one cloud strip is drawn 780 painting px wide (wider than a phone shows, so no cloud is seen twice), starting at x = 80

const SCENES = {
  day: {
    img: 'fishing-day-3.webp', // the painting with its upper clouds washed soft (clouds drift above) and open water under the dock (the dock is its own layer)
    sky: 640, // the painting's own sky (down to here) drifts, in two layers
    top: 560, topImg: 'fish-clouds-day.webp', topFront: 'fish-sky-day-front.webp', // the big watercolor clouds at the top, lifted off whole: they drift clearly (Lee, Dec 12)
    // [image, top y, width %, seconds per pass, start offset (s), opacity]
    clouds: [['day-1', 170, 36, 120, -30, 0.75], ['day-2', 300, 30, 150, -90, 0.6], ['day-3', 420, 26, 190, -40, 0.45]],
    // Open water, as [top, bottom, [[left, right], ...]]: everywhere except the dock and the boat (the poles sit on their own layer above it)
    water: [[885, 1505, [[0, 948]]]], // the whole lake ripples, right up to the dock and under the boat (Lee, Dec 12: no still box by the dock)
    dock: [0, 1060, 500, 270],        // the dock, lantern, tackle box and rope: a still layer above the rippling water
    waterTop: 880, waterBottom: 1510,
    boat: [480, 1160, 917, 1337],     // the rowboat, cut out so it can rock on the water
    poles: [12, 890, 407, 1117],      // the fishing poles, lantern top and post tops: a still layer above the rippling water
    lap: [[520, 1288], [700, 1318], [880, 1326]],  // where little waves lap at the hull
    reedsTop: 1300,                    // the reeds, lifted off the painting so they can sway
    glints: [[150, 905], [210, 930], [175, 960], [255, 985], [140, 1010], [230, 1040], [300, 950], [190, 1070]], // the sunrise on the water
    lantern: [176, 1140, 0.55],
    windows: [],
    loons: [[260, 905, 0], [420, 935, -50]],
    // Where a fish sometimes rises (open water only: not by the far shore, the dock, the boat or the reeds)
    rises: [[260, 945], [520, 925], [760, 965], [380, 1015], [620, 1065], [860, 1100], [300, 1080]],
  },
  night: {
    img: 'fishing-night-5.webp', // the night painting with its clouds washed soft (clouds drift above) and open water under the dock
    sky: 480,
    top: 500, topImg: 'fish-clouds-night.webp', topFront: 'fish-sky-night-front.webp', // the night clouds drift too, with the ragged wash along the top (Lee, Dec 12), passing behind the still moon
    moon: [579, 177, 219, 221], moonImg: 'fish-moon-night-2.webp',
    clouds: [['night-1', 140, 38, 140, -50, 0.7], ['night-2', 330, 32, 180, -20, 0.55], ['night-3', 450, 26, 220, -120, 0.45]],
    water: [[835, 1505, [[0, 948]]]],
    dock: [0, 1010, 500, 270],
    fire: [474, 530],                 // a little campfire on the mountainside, smoke drifting (Lee, Dec 12: it was a star)
    waterTop: 830, waterBottom: 1510,
    boat: [478, 1111, 900, 1277],
    rises: [[260, 895], [520, 875], [760, 915], [380, 965], [620, 1010], [860, 1045], [300, 1030]],
    // Where the dark shore reflections sit (left: the trees above the dock; right: under the cabin): a soft, still
    // shade there keeps the water dark and the white ripple lines dimmer (Lee, Dec 13). [center x, center y, half width, half height, strength]
    shade: [[262, 965, 165, 175, 0.42], [716, 1005, 112, 150, 0.42]], // the right one sits a little low, so the cabin windows still glow on the water
    poles: [22, 839, 407, 1067],
    lap: [[520, 1236], [700, 1262], [860, 1268]],
    reedsTop: 1280,
    glints: [[470, 860], [500, 895], [455, 930], [520, 965], [480, 1000], [445, 1045], [510, 1080], [470, 1300], [500, 1330], [455, 1290]], // the moon path
    lantern: [172, 1060, 1],
    windows: [[753, 733], [808, 738]],
    loons: [[470, 905, -20]],
  },
}

// Stars at night: spread over the sky, kept away from the moon (689, 287)
const STARS = [[120, 190], [205, 120], [265, 300], [330, 170], [405, 250], [450, 110], [520, 330], [585, 175], [150, 420],
  [245, 470], [380, 420], [610, 430], [790, 140], [840, 230], [760, 420], [95, 300], [560, 70]]
// Fireflies at night: by the reeds and along the dock
const SLOW = 1 / 0.9 // clouds and water run 10% slower than first tuned (Lee, Dec 12): every duration and offset is stretched by this
const MID_BOOST = 1.4 // the water behind the boat sways 40% wider, since only its swell keeps moving once the words are up (Lee, Dec 13: it looked too still)
const FAR_PACE = 0.8 // ripple lines behind the boat drift a little faster (80% of the time per tile) and cross, yet stay slower than the near water
const GUST = 1.2 // a wind patch sways up to 2.2× as wide as the calm water around it
// How windy each strip of the far lake is: 0 = calm, up to 1 in the middle of a patch. Two slow waves of different
// lengths make 5 patches of uneven size, never more than 4 calm strips in a row, so it never looks like regular stripes; about half the far strips are in one.
const gustAt = (i) => { const g = 0.6 * Math.sin(i * 0.85 + 6.3) + 0.4 * Math.sin(i * 0.17); return g > 0.05 ? Math.min(1, (g - 0.05) / 0.6) : 0 }
const STRIP = 13 // painting pixels per water strip (was 9: fewer strips, so the phone has less to draw and runs cooler; Lee, Dec 12)
const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) } // steady "random", same every time
function waterStrips(S) {
  const out = [], span = S.waterBottom - S.waterTop
  for (const [y0, y1, xs] of S.water) {
    for (let y = y0; y < y1; y += STRIP) {
      const h = Math.min(STRIP, y1 - y), f = (y - S.waterTop) / span // 0 far shore … 1 near shore
      const fade = Math.min(1, (y - S.waterTop) / 12, (S.waterBottom - y) / 70) // still right at the far shore line and the paper edge
      const far = 1 + 0.6 * (1 - f) // far water sways more slowly than near water (Lee, Dec 12: the far water looked faster)
      const a = (0.45 + 0.85 * f) * Math.max(0, fade) // strong all the way up to the cabin's reflection (Lee, Dec 12), a little more near the shore
      const i = Math.round(y / STRIP), mid = y < S.boat[3] - 60
      // Wind patches on the far lake (Lee, Dec 13: "not all of it needs to move, just enough so it looks natural"):
      // a few bands of livelier water behind the boat sway wider; the water between stays calm
      const gust = mid ? gustAt(i) : 0
      for (const [x0, x1] of xs) {
        const k = W / (x1 - x0) // movement is a share of the strip's own width: scale narrow strips up to match
        out.push({ k: `${y}-${x0}`, y, h, x0, x1, mid, // beyond the water in front of the boat, the small ripple rests while the words are up
          a: (a * k * (mid ? MID_BOOST * (1 + GUST * gust) : 1)).toFixed(3), t: ((3.1 + rnd(i) * 0.5) * SLOW * far).toFixed(2), d: ((-(1 - f) * 6 - rnd(i + 7) * 0.35) * SLOW).toFixed(2), // swell rolling to shore
          a2: (a * 0.45 * k).toFixed(3), t2: ((5.5 + rnd(i + 3) * 4) * SLOW * far).toFixed(2), d2: (-rnd(i + 11) * 9 * SLOW).toFixed(2) }) // its own little ripple
      }
    }
  }
  return out
}
// The ripple lines in bands by distance, so far ripples are finer and drift more slowly than near ones (since the lake
// became one piece in v107 the whole lake had used one size and speed, which made the far water look too fast)
function rippleBands(S) {
  const n = 7, out = []
  for (let k = 0; k < n; k++) {
    const y0 = S.waterTop + ((S.waterBottom - S.waterTop) * k) / n, y1 = S.waterTop + ((S.waterBottom - S.waterTop) * (k + 1)) / n
    out.push([Math.round(y0), Math.round(y1) + 1, [[0, W]]])
  }
  return out
}
const REED_LIFT = 105 // the reeds stand this many painting px higher, so they sway above the tab bar instead of behind it (Lee, Dec 12)
// Reed clumps: [left, right, seconds per sway, start offset]
const REEDS = [[0, 300, 5.2, 0], [240, 540, 6.1, -2.3], [480, 760, 4.7, -1.1]]
const FLIES = [[90, 1250], [160, 1330], [240, 1290], [310, 1390], [140, 1440], [380, 1330], [60, 1380], [270, 1470], [430, 1420], [200, 1210]]

function Loon() {
  return (
    <svg viewBox="0 0 60 22" className="block w-full" aria-hidden="true">
      <path d="M6 15c6 4 30 5 40 1 4-2 5-6 2-8-3-2-6 0-8 2-6-1-16-2-24 0-5 1-11 2-10 5Z" fill="currentColor" />
      <path d="M40 10c2-5 5-8 9-8 3 0 5 2 5 4l5 1-5 1c-1 2-3 3-6 3" fill="currentColor" />
      <path d="M2 18c10 2 30 3 52 0" fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="1" />
    </svg>
  )
}
function Glider() { // eagle soaring, wings flexing a little
  return (
    <svg viewBox="0 0 80 24" className="block w-full overflow-visible" aria-hidden="true">
      <g className="fish-glide"><path d="M40 12c-8-6-20-8-38-4 14 0 26 3 34 8Zm0 0c8-6 20-8 38-4-14 0-26 3-34 8Z" fill="currentColor" /></g>
      <path d="M36 11c2-2 6-2 8 0l4 2-4 1c-2 1-6 1-8 0l-4-1Z" fill="currentColor" />
    </svg>
  )
}
function Goose({ d = 0 }) {
  return (
    <svg viewBox="0 0 40 16" className="block w-full overflow-visible" aria-hidden="true">
      <g className="fish-flap" style={{ animationDelay: `${d}s` }}><path d="M20 8C14 3 7 1 1 3c6 0 12 3 17 7Zm0 0c6-5 13-7 19-5-6 0-12 3-17 7Z" fill="currentColor" /></g>
      <ellipse cx="20" cy="9" rx="6" ry="1.8" fill="currentColor" />
    </svg>
  )
}
function Bat() {
  return (
    <svg viewBox="0 0 40 16" className="block w-full overflow-visible" aria-hidden="true">
      <g className="fish-flap fast"><path d="M20 8c-3-5-9-7-18-5 3 1 4 3 4 5 3-1 6 0 8 2 2-1 4-2 6-2Zm0 0c3-5 9-7 18-5-3 1-4 3-4 5-3-1-6 0-8 2-2-1-4-2-6-2Z" fill="currentColor" /></g>
      <ellipse cx="20" cy="9" rx="2.2" ry="3" fill="currentColor" />
    </svg>
  )
}


/* One bird (or a few) at a time, each pass different: what it is, how many, how high, which way, how fast, and how
   long until the next one. Day: an eagle, a hawk, or a small skein of geese. Night: a bat now and then. */
const rand = (a, b) => a + Math.random() * (b - a)
function RandomBirds({ night }) {
  const [flight, setFlight] = useState(null)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    let t
    const next = (first) => {
      t = setTimeout(() => {
        const kind = night ? 'bat' : (['eagle', 'eagle', 'hawk', 'geese', 'geese'])[Math.floor(Math.random() * 5)]
        const n = kind === 'geese' ? 2 + Math.floor(Math.random() * 4) : 1
        setFlight({
          id: Date.now(), kind, rtl: Math.random() < 0.5, top: rand(night ? 14 : 7, night ? 30 : 26),
          dur: kind === 'bat' ? rand(14, 24) : kind === 'geese' ? rand(26, 40) : rand(34, 56),
          size: kind === 'eagle' ? rand(7.5, 10) : kind === 'hawk' ? rand(5, 6.5) : kind === 'bat' ? rand(4, 5.5) : rand(11, 16),
          bob: rand(7, 12), geese: Array.from({ length: n }, (_, i) => ({ x: i * rand(24, 32) / n * 3, y: rand(0, 55), d: -rand(0, .8) })),
        })
      }, first ? rand(2000, 7000) : rand(8000, 32000))
    }
    next(true)
    const done = () => { setFlight(null); next(false) }
    window.__fishBirdDone = done
    return () => { clearTimeout(t); window.__fishBirdDone = null }
  }, [night])
  if (!flight) return null
  const f = flight
  return (
    <div key={f.id} className={`fish-track once ${f.rtl ? 'rtl' : ''} ${f.kind === 'bat' ? 'bat' : ''}`}
      style={{ top: `${f.top}%`, '--dur': `${f.dur}s` }} onAnimationEnd={(e) => { if (e.target === e.currentTarget) window.__fishBirdDone?.() }}>
      <div className={`fish-flier ${f.kind === 'geese' ? 'flock' : ''}`} style={{ width: `${f.size}%`, animationDuration: `${f.bob}s` }}>
        <div className="absolute inset-0" style={f.rtl ? { transform: 'scaleX(-1)' } : undefined}>
          {f.kind === 'geese'
            ? f.geese.map((g, i) => <span key={i} style={{ left: `${Math.min(g.x, 70)}%`, top: `${g.y}%`, width: '30%' }}><Goose d={g.d} /></span>)
            : f.kind === 'bat' ? <Bat /> : <Glider />}
        </div>
      </div>
    </div>
  )
}

/* A fish rising now and then (Lee, Dec 13): it sips an insect off the top without surfacing, so all you see is a soft
   dark dimple and two or three rings spreading out and fading. A different spot of open water each time, smaller far
   away, flattened by distance; a short pause or a long one between rises. Three short animations while a ring shows. */
function FishRises({ S }) {
  const [rise, setRise] = useState(null)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    let t, last = -1
    const next = (first) => {
      t = setTimeout(() => {
        let k = Math.floor(Math.random() * S.rises.length)
        if (k === last) k = (k + 1 + Math.floor(Math.random() * (S.rises.length - 1))) % S.rises.length
        last = k
        const [x, y] = S.rises[k], f = (y - S.waterTop) / (S.waterBottom - S.waterTop) // 0 far … 1 near
        setRise({ id: Date.now(), x: x + rand(-40, 40), y: y + rand(-12, 12), w: 5 + 6 * f + rand(-0.5, 0.8), flat: 0.24 + 0.12 * f, rings: Math.random() < 0.5 ? 2 : 3 })
      }, first ? rand(3000, 8000) : rand(5000, 16000))
    }
    next(true)
    window.__fishRiseDone = () => { setRise(null); next(false) }
    return () => { clearTimeout(t); window.__fishRiseDone = null }
  }, [S])
  if (!rise) return null
  const r = rise
  return (
    <svg key={r.id} className="fish-rise" viewBox="-50 -50 100 100" preserveAspectRatio="none" aria-hidden="true"
      style={{ left: `${(r.x / W) * 100}%`, top: `${(r.y / H) * 100}%`, width: `${r.w}%`, aspectRatio: `1 / ${r.flat}` }}
      onAnimationEnd={(e) => { if (e.target.classList?.contains('last')) window.__fishRiseDone?.() }}>
      <ellipse className="dimple" rx="9" ry="9" />
      {Array.from({ length: r.rings }, (_, i) => (
        <ellipse key={i} className={`ring ${i === r.rings - 1 ? 'last' : ''}`} rx="46" ry="46" style={{ animationDelay: `${0.15 + i * 0.55}s` }} />
      ))}
    </svg>
  )
}

export default function FishingScene({ night }) {
  const S = night ? SCENES.night : SCENES.day
  // To keep the phone cool (Lee, Dec 12): once the words are up, the water behind the boat drops its small second ripple
  // but keeps its swell and ripple lines moving (Lee, Dec 13: resting it fully looked too still). Holding the Today tab runs everything.
  useEffect(() => {
    const t = setTimeout(() => document.documentElement.classList.add('lake-rest'), 4500)
    return () => { clearTimeout(t); document.documentElement.classList.remove('lake-rest') }
  }, [night])
  return (
    <div className={`fish-scene ${night ? 'is-night' : 'is-day'}`} aria-hidden="true" data-testid="fishing-scene">
      <div className="fish-box">
        <img src={`${base}scenes/${S.img}`} alt="" className="fish-img" decoding="async" />
        {/* The painted clouds themselves drift (Lee, Dec 12): the sky, lifted off the painting in two layers that fade out
            before the mountains, the pines, the moon and the paper edge. The upper sky moves a little more than the lower. */}
        {(S.top ? ['lo'] : ['lo', 'hi']).map((part) => (
          <span key={part} className={`fish-sky ${part}`} style={{ height: `${(S.sky / H) * 100}%`,
            backgroundImage: `url(${base}scenes/fish-sky-${night ? 'night' : 'day'}-${part}.webp)` }} />
        ))}
        {/* The big clouds travel one way, left to right, without end (Lee, Dec 12): the lifted clouds, their far end
            blended into their start, make a strip that wraps around; four copies follow each other. The paper edges and the low sky stay put in front. */}
        {S.top && [0, 1, 2, 3].map((k) => (
          <span key={k} className="fish-drift" style={{ height: `${(S.top / H) * 100}%`, width: `${DRIFT_W}%`,
            left: `${DRIFT_X + (k - 2) * DRIFT_W}%`, backgroundImage: `url(${base}scenes/${S.topImg})` }} />
        ))}
        {S.top && <span className="fish-sky" style={{ height: `${(S.top / H) * 100}%`, backgroundImage: `url(${base}scenes/${S.topFront})` }} />}
        {S.moon && <img src={`${base}scenes/${S.moonImg}`} alt="" className="fish-moon" decoding="async"
          style={{ ...at(S.moon[0], S.moon[1]), width: `${(S.moon[2] / W) * 100}%` }} />}

        {/* The water: thin strips of the painting itself sway sideways, so every reflection on the lake ripples.
            Two motions per strip: a slow swell that rolls down toward the shore, and a smaller one with its own speed,
            so the pattern never repeats in an obvious way. Far water moves less than near water. */}
        {waterStrips(S).map((w) => (
          <span key={w.k} className={`fish-wave ${w.mid ? 'fish-mid' : ''}`} style={{ left: `${(w.x0 / W) * 100}%`, width: `${((w.x1 - w.x0) / W) * 100}%`,
            top: `${(w.y / H) * 100}%`, height: `${(w.h / H) * 100 + 0.03}%`, '--a': `${w.a}%`, '--d': `${w.d}s`, '--t': `${w.t}s` }}>
            <span className="fish-wave-in" style={{ backgroundImage: `url(${base}scenes/${S.img})`,
              backgroundSize: `${(W / (w.x1 - w.x0)) * 100}% ${(H / w.h) * 100}%`,
              backgroundPosition: `${w.x1 - w.x0 >= W ? 0 : (w.x0 / (W - (w.x1 - w.x0))) * 100}% ${(w.y / (H - w.h)) * 100}%`,
              '--a2': `${w.a2}%`, '--d2': `${w.d2}s`, '--t2': `${w.t2}s` }} />
          </span>
        ))}
        {/* Fine ripple lines drifting across the open water toward the shore (two layers at different speeds),
            smaller and slower far away, larger near the shore */}
        {rippleBands(S).flatMap(([y0, y1, xs]) => xs.map(([x0, x1]) => {
          const f = ((y0 + y1) / 2 - S.waterTop) / (S.waterBottom - S.waterTop), g = Math.min(1, f / 0.9), tile = (16 + 36 * g).toFixed(1) // nearest band = the size and speed the whole lake had
          const behind = (y0 + y1) / 2 < S.boat[3] - 60, pace = behind ? FAR_PACE : 1 // behind the boat the lines drift faster and cross (Lee, Dec 13: too still)
          return (
            <span key={`rp${y0}-${x0}`} className={`fish-ripples ${behind ? 'fish-mid' : ''}`} style={{ ...at(x0, y0), width: `${((x1 - x0) / W) * 100}%`, height: `${((y1 - y0) / H) * 100}%`,
              '--tile': `${tile}vw`, '--o': 1 }}>
              <span className="fish-ripples-in a" style={{ backgroundImage: `url(${base}scenes/fish-ripples-${night ? 'night' : 'day'}.webp)`, '--s': `${((92 - 34.5 * g) * SLOW * pace).toFixed(1)}s` }} />
              {(g > 0.45 || behind) && <span className="fish-ripples-in b" style={{ backgroundImage: `url(${base}scenes/fish-ripples-${night ? 'night' : 'day'}.webp)`, '--s': `${((62 - 22.5 * g) * SLOW * pace).toFixed(1)}s` }} />}
            </span>
          )
        }))}

        {/* Darker water over the shore reflections (night): soft at the edges, never moving, so it costs nothing */}
        {(S.shade || []).map(([cx, cy, rx, ry, a], i) => (
          <span key={`sh${i}`} className="fish-shade" style={{ left: `${((cx - rx) / W) * 100}%`, top: `${((cy - ry) / H) * 100}%`,
            width: `${((2 * rx) / W) * 100}%`, height: `${((2 * ry) / H) * 100}%`, '--a': a }} />
        ))}

        {/* Now and then a fish rises in a different part of the lake (Lee, Dec 13) */}
        <FishRises S={S} />

        {/* The dock stays put while the water ripples right up to it and under it */}
        <span className="fish-layer" style={{ ...at(S.dock[0], S.dock[1]), width: `${(S.dock[2] / W) * 100}%`,
          aspectRatio: `${S.dock[2]} / ${S.dock[3]}`, backgroundImage: `url(${base}scenes/fish-dock-${night ? 'night' : 'day'}.webp)` }} />
        {/* The fishing poles (and the lantern and post tops that rise above the dock) stay still above the moving water */}
        <span className="fish-layer" style={{ ...at(S.poles[0], S.poles[1]), width: `${((S.poles[2] - S.poles[0]) / W) * 100}%`,
          aspectRatio: `${S.poles[2] - S.poles[0]} / ${S.poles[3] - S.poles[1]}`, backgroundImage: `url(${base}scenes/fish-poles-${night ? 'night' : 'day'}.webp)` }} />

        {/* The rowboat rocks and bobs gently, on two slightly different rhythms so it never looks mechanical,
            (Lee, Dec 12: no rings around it) */}
        <div className="fish-boat" style={{ ...at(S.boat[0], S.boat[1]), width: `${((S.boat[2] - S.boat[0]) / W) * 100}%`, aspectRatio: `${S.boat[2] - S.boat[0]} / ${S.boat[3] - S.boat[1]}` }}>
          <div className="fish-boat-roll" style={{ backgroundImage: `url(${base}scenes/fish-boat-${night ? 'night' : 'day'}.webp)` }} />
        </div>

        {S.glints.map(([x, y], i) => (
          <span key={`g${i}`} className="fish-glint" style={{ ...at(x, y), '--d': `${((i * 1.37) % 4).toFixed(2)}s`, '--t': `${2.6 + (i % 3) * 0.9}s` }} />
        ))}

        {/* Drifting watercolor clouds, each its own speed and height, fading in and out inside the painted sky */}
        {S.clouds.map(([img, y, w, dur, off, o]) => (
          <div key={img} className="fish-cloud" style={{ top: `${(y / H) * 100}%`, width: `${w}%`,
            backgroundImage: `url(${base}scenes/fish-cloud-${img}.webp)`, '--dur': `${(dur * SLOW).toFixed(1)}s`, '--off': `${(off * SLOW).toFixed(1)}s`, '--o': o,
            '--x1': `${((92 - 6 - w) / w) * 100}%` }} />
        ))}

        {/* A little campfire far off on the mountainside: a flickering flame and a thread of smoke drifting up and away */}
        {S.fire && (
          <span className="fish-fire" style={at(S.fire[0], S.fire[1])}>
            <span className="fish-fire-glow" /><span className="fish-flame a" /><span className="fish-flame b" />
            <svg className="fish-smoke" viewBox="0 0 90 150" aria-hidden="true">
              <defs>
                <linearGradient id="smoke-fade" x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0" stopColor="#d4dbe6" stopOpacity=".32" /><stop offset=".35" stopColor="#c9d2df" stopOpacity=".14" />
                  <stop offset=".75" stopColor="#c0cad8" stopOpacity="0" />
                </linearGradient>
                <filter id="smoke-soft" x="-60%" y="-30%" width="220%" height="160%"><feGaussianBlur stdDeviation="3" /></filter>
              </defs>
              {/* a faint steady column right above the fire, and thin wisps that keep rising off it, leaning with the breeze,
                  spreading and fading as they go: overlapping, so the smoke flows instead of puffing */}
              <path className="col" filter="url(#smoke-soft)" fill="url(#smoke-fade)"
                d="M18 150c-2-10 0-19 4-28 5-10 11-18 18-27 6-8 10-16 11-26 3 10 2 19-2 28-5 10-12 18-18 27-5 8-9 16-9 26Z" />
              {[0, 1, 2, 3, 4].map((k) => (
                <path key={k} className="wisp" filter="url(#smoke-soft)" fill="#cfd7e3" style={{ '--k': k }}
                  d="M20 150c-1-8 1-15 5-22 4-8 9-14 13-21 3-6 5-12 5-19 2 7 2 14-1 21-3 8-8 14-12 21-4 7-7 13-6 20Z" />
              ))}
            </svg>
          </span>
        )}
        {night && STARS.map(([x, y], i) => (
          <span key={i} className="fish-star" style={{ ...at(x, y), '--d': `${(i * 0.77) % 5}s`, '--t': `${3 + (i % 4)}s`, '--s': `${i % 3 === 0 ? 3 : 2}px` }} />
        ))}

        {/* Birds come by now and then, a different one each time (Lee, Dec 12: "random at times") */}
        <RandomBirds night={night} />

        {/* The lantern on the dock, and the cabin windows at night: a soft, uneven flicker */}
        <span className="fish-glow lantern" style={{ ...at(S.lantern[0], S.lantern[1]), '--g': S.lantern[2] }} />
        {S.windows.map(([x, y], i) => <span key={i} className="fish-glow window" style={{ ...at(x, y), animationDelay: `${-i * 1.7}s` }} />)}

        {/* The reeds sway in the breeze, three clumps each in its own rhythm, bending from the roots */}
        {REEDS.map(([x0, x1, t, d], i) => (
          <span key={`r${i}`} className="fish-reeds" style={{ left: `${(x0 / W) * 100}%`, width: `${((x1 - x0) / W) * 100}%`,
            top: `${((S.reedsTop - REED_LIFT) / H) * 100}%`, bottom: `${(REED_LIFT / H) * 100}%`, backgroundImage: `url(${base}scenes/fish-reeds-${night ? 'night' : 'day'}-${i + 1}b.webp)`,
            '--t': `${t}s`, '--d': `${d}s` }} />
        ))}

        {night && FLIES.map(([x, y], i) => (
          <span key={i} className="fish-fly" style={{ ...at(x, y), '--d': `${(i * 1.3) % 6}s`, '--t': `${5 + (i % 4)}s` }} />
        ))}
      </div>
    </div>
  )
}

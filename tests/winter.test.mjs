// Run: node --experimental-strip-types --no-warnings tests/winter.test.mjs
// Winter lake look (Lee, Dec 28, 2026): it is in the look list, every picture it shows exists, and the generated
// positions/keyframes cover every moving layer.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const theme = read('../src/lib/theme.js'), scene = read('../src/components/WinterScene.jsx'), css = read('../src/winter.gen.css'), app = read('../src/index.css')
assert.match(theme, /v: 'winter', label: 'Winter lake'/)
assert.match(theme, /const look = winter \? 'fishing' : pick/) // same layout and colors as Fishing trip
assert.match(theme, /winter: \{ light: '#[0-9a-f]{6}', dark: '#[0-9a-f]{6}' \}/)
const names = ['day', 'night', 'aurora-1', 'aurora-2', 'aurora-3', 'owl-base', 'owl-body', 'owl-wing', 'owl-head', 'owl-shut', 'owl-half', 'owl-spread',
  'card-body', 'card-wing', 'card-head', 'snow-day-1', 'snow-day-2', 'snow-day-3', 'snow-night-1', 'snow-night-2', 'snow-night-3', 'thumb']
for (const n of names) assert.ok(existsSync(new URL(`../public/scenes/winter-${n}.webp`, import.meta.url)), n)
names.push('night-poster', 'clouds-day', 'clouds-day-far', 'day-front')
for (const n of ['clouds-day', 'clouds-day-far', 'day-front']) assert.ok(existsSync(new URL(`../public/scenes/winter-${n}.webp`, import.meta.url)), n)
// Day clouds travel one way, a whole tile per loop, with the still front drawn after them
assert.match(app, /@keyframes wn-clouds \{ from \{ transform: translate3d\(-50%, 0, 0\); \} to \{ transform: translate3d\(0, 0, 0\); \} \}/)
assert.match(app, /\.wn-clouds \{[^}]*width: 400%;[^}]*background-size: 50% 100%;/)
// big clouds behind are slower than the smaller ones in front
assert.match(app, /animation: wn-clouds 55s linear infinite/); assert.match(app, /\.wn-clouds\.far \{ animation-duration: 140s; \}/)
assert.ok(scene.indexOf('wn-clouds far') < scene.indexOf('wn-clouds near'))
assert.ok(scene.indexOf('wn-clouds') < scene.indexOf('wn-sky-front') && scene.indexOf('wn-sky-front') < scene.indexOf('wn-card'))
assert.ok(existsSync(new URL('../public/scenes/winter-night-poster.webp', import.meta.url)))
for (const m of scene.matchAll(/name="([a-z0-9-]+)"/g)) assert.ok(names.includes(m[1]), m[1])
// Night is Lee's film (Dec 28): silent, looping, inline, started from code, stopped in the background and with Reduce Motion
assert.ok(existsSync(new URL('../public/scenes/winter-night.mp4', import.meta.url)))
assert.match(scene, /scenes\/winter-night\.mp4/); assert.match(scene, /poster=\{pic\('night-poster'\)\}/)
assert.match(scene, /muted loop playsInline/); assert.doesNotMatch(scene, /autoPlay/)
assert.match(scene, /document\.hidden \|\| still\?\.matches\) v\.pause\(\)/)
assert.match(read('../public/sw.js'), /endsWith\('\.mp4'\)/) // the film is fetched straight from the network, never from the offline store
for (const cls of ['wn-card', 'wn-card-body', 'wn-card-wing', 'wn-card-head']) {
  assert.ok(css.includes(`.${cls}{`), cls); assert.ok(scene.includes(cls), cls)
}
for (const k of ['wn-card-g', 'wn-card-w', 'wn-card-h', 'wn-owl-o', 'wn-owl-g', 'wn-owl-w', 'wn-owl-h', 'wn-owl-b', 'wn-owl-half', 'wn-owl-spread', 'wn-aurora']) assert.ok(css.includes(`@keyframes ${k}{`), k)
// every loop ends where it starts, so nothing jumps when it repeats
for (const m of css.matchAll(/@keyframes (wn-[a-z-]+)\{0%\{([^}]*)\}.*?100%\{([^}]*)\}\}/g)) assert.equal(m[2], m[3], m[1])
assert.match(app, /\.winter-scene \*, \.winter-scene \{ animation: none !important; \}/)
assert.match(app, /\.app-hidden \.fish-scene \*/) // the winter scene carries fish-scene too, so it pauses in the background
assert.match(scene, /className=\{`fish-scene winter-scene/)
console.log('winter look tests passed')

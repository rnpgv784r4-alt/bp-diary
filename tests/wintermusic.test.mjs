// Run: node --experimental-strip-types --no-warnings tests/wintermusic.test.mjs
// Winter lake's own song (Lee, Dec 28, 2026): the file is there, it is in the list, and the look picks it by default
// without changing what plays in the other looks.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const music = read('../src/components/Music.jsx'), app = read('../src/App.jsx')
const file = new URL('../public/audio/winter-piano.mp3', import.meta.url)
assert.ok(existsSync(file)); assert.ok(statSync(file).size > 500000 && statSync(file).size < 2500000)
for (const m of music.matchAll(/src: '\.\/audio\/([a-z-]+\.mp3)'/g)) assert.ok(existsSync(new URL(`../public/audio/${m[1]}`, import.meta.url)), m[1])
assert.match(music, /id: 'winter', name: 'Winter piano'/)
assert.match(music, /const DEFAULT_TRACK = 'mozart'/) // the other looks still start on Mozart
assert.match(music, /const WINTER_TRACK = 'winter'/)
assert.match(music, /const trackId = winter \? winterPick : pick/)
assert.match(music, /remember\(winter \? WINTER_TRACK_KEY : TRACK_KEY, id\)/) // a pick in one look does not change the other
assert.match(music, /localStorage\.getItem\(MUTE_KEY\) !== '0'/) // still off until she turns it on
assert.match(app, /useMusic\(!!theme\.winter\)/)
assert.match(read('../public/sw.js'), /includes\('\/audio\/'\)/)
console.log('winter music tests passed')

// Run: node --experimental-strip-types --no-warnings tests/reward.test.mjs
// Reward paintings (Lee, Dec 23, 2026): only for ❤️ and 🤠, never for a very high or low reading, and every file exists.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { REWARDS, SEASONS, rewardFor, rewardOf, nameList, seasonOf } from '../src/lib/reward.js'

for (const list of Object.values(REWARDS)) for (const r of list) {
  assert.ok(existsSync(new URL(`../public/rewards/${r.file}`, import.meta.url)), r.file)
  assert.ok(r.alt.length > 10)
}
assert.deepEqual(Object.keys(REWARDS), ['heart', 'better'])
const rd = { id: 'r1', sys: 122, dia: 78, session: 'morning' }
assert.match(rewardFor('heart', rd).src, /rewards\/heart-.*\.jpg$/)
assert.equal(rewardFor('heart', rd).file, rewardFor('heart', { ...rd }).file) // same painting on both devices
assert.match(rewardFor('better', rd).src, /rewards\/better-.*\.jpg$/)
assert.equal(REWARDS.heart.length, 4); assert.equal(REWARDS.better.length, 4)
assert.equal(rewardFor('meh', rd), null); assert.equal(rewardFor('worried', rd), null); assert.equal(rewardFor(null, rd), null)
assert.equal(rewardFor('heart', { ...rd, sys: 186, dia: 114 }), null)
assert.equal(rewardFor('heart', { ...rd, sys: 86, dia: 54 }), null)
assert.equal(rewardOf(rd, [{ name: 'Lee', emoji: 'meh' }]), null)
assert.equal(rewardOf(rd, undefined), null)
const rw = rewardOf(rd, [{ name: 'Lee', emoji: 'heart' }, { name: 'Ann', emoji: 'worried' }, { name: '', emoji: 'heart' }])
assert.equal(rw.emoji, 'heart'); assert.deepEqual(rw.names, ['Lee', 'A family member'])
assert.equal(nameList(['Lee']), 'Lee'); assert.equal(nameList(['Lee', 'Ann']), 'Lee and Ann'); assert.equal(nameList(['Lee', 'Ann', 'Sam']), 'Lee, Ann and Sam')
// Christmas paintings: Dec 20 to Jan 2 only, for ❤️ and 🤠, same rules otherwise
for (const s of SEASONS) for (const r of s.list) assert.ok(existsSync(new URL(`../public/rewards/${r.file}`, import.meta.url)), r.file)
assert.equal(seasonOf('2026-12-19'), null); assert.equal(seasonOf('2027-01-03'), null); assert.equal(seasonOf(undefined), null)
assert.equal(seasonOf('2026-12-20').length, 6); assert.equal(seasonOf('2027-01-02').length, 6)
const seen = new Set()
for (let i = 0; i < 120; i += 1) for (const e of ['heart', 'better']) {
  const x = rewardFor(e, { ...rd, id: `x${i}`, date: '2026-12-24' }); assert.match(x.file, /^xmas-/); seen.add(x.file)
  assert.doesNotMatch(rewardFor(e, { ...rd, id: `x${i}`, date: '2027-01-03' }).file, /^xmas-/)
}
assert.equal(seen.size, 6)
assert.equal(rewardFor('meh', { ...rd, date: '2026-12-24' }), null)
assert.equal(rewardFor('heart', { ...rd, sys: 186, dia: 114, date: '2026-12-24' }), null)
console.log('reward tests passed')

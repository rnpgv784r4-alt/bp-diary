// Run: node --experimental-strip-types --no-warnings tests/low.test.mjs
// The app and the server must agree on what a low reading is (her doctor, Dec 22, 2026: top under 90 or bottom under 60).
import assert from 'node:assert/strict'
import { lowOf, lowWords, LOW_STEPS, LOW_TOP, LOW_BOTTOM } from '../src/lib/lowReading.js'
import { lowReading, lowNote, cuffOwnerMessage } from '../supabase/functions/notify-family/index.ts'
import { CATEGORIES, categorize } from '../src/lib/bpCategories.js'
import { CHEAT_RULES, CHEAT_TOP, cheatToday } from '../src/lib/cheatMeal.js'

assert.equal(LOW_TOP, 90); assert.equal(LOW_BOTTOM, 60)
for (let s = 60; s <= 200; s += 1) for (let d = 30; d <= 130; d += 1) {
  assert.equal(!!lowOf(s, d), lowReading(s, d), `${s}/${d}`)
  if (lowOf(s, d)) assert.equal(lowWords(lowOf(s, d), false), lowNote(s, d), `${s}/${d}`)
}
assert.deepEqual(lowOf(86, 54), { top: true, bottom: true })
assert.deepEqual(lowOf(135, 58), { top: false, bottom: true })
assert.equal(lowOf(90, 60), null)
assert.equal(lowOf(190, 55), null) // very high wins
assert.equal(lowWords(lowOf(88, 70)), 'Your top number is under 90')
assert.equal(categorize(135, 58), 'stage1') // the colors keep the higher group; the low steps are added to it
// Her doctor's steps: a salty snack and fluids
assert.equal(CATEGORIES.low.body, LOW_STEPS)
assert.ok(LOW_STEPS.some((t) => /salty snack/.test(t) && /Gatorade or Powerade/.test(t)))
// A low cuff reading tells her own device what to do
const own = cuffOwnerMessage([{ systolic: 86, diastolic: 54, pulse: 70, session: 'evening' }], 'Mary Ann')
assert.equal(own.title, '🩺 Low reading saved: 86/54'); assert.match(own.body, /salty snack/)
assert.match(cuffOwnerMessage([{ systolic: 118, diastolic: 76, session: 'morning' }], 'Mary').title, /Thank you for your morning reading/)

// Cheat meal guidance (Lee: 140 and 2 to 3 days)
assert.equal(CHEAT_TOP, 140)
assert.ok(CHEAT_RULES.some((t) => /2 to 3 days/.test(t)) && CHEAT_RULES.some((t) => /above 140/.test(t)))
const now = new Date(2026, 11, 22, 15, 0)
const rd = (ts, sys, dia, date = '2026-12-22') => ({ id: ts, ts: `${date}T${ts}:00.000Z`, date, sys, dia })
assert.equal(cheatToday([], now).level, 'none')
assert.equal(cheatToday([rd('10:00', 150, 80, '2026-12-21')], now).level, 'none') // yesterday's doesn't count
assert.equal(cheatToday([rd('10:00', 126, 80)], now).level, 'ok')
assert.equal(cheatToday([rd('10:00', 140, 80)], now).level, 'ok') // "above 140"
assert.equal(cheatToday([rd('10:00', 126, 80), rd('14:00', 141, 84)], now).level, 'easy') // the latest one today
console.log('low reading and cheat meal tests passed')

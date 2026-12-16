// Run: node --experimental-strip-types --no-warnings tests/medlevel.test.mjs
// Take-when-high medicines (Dec 16): the level read from the directions, the same on the phone and the server,
// and the family messages.
import assert from 'node:assert/strict'
import { levelFromDirections as app, medLevel, takeIfLine, rescueMedsFor } from '../src/lib/meds.js'
import { levelFromDirections as server, medFor, medAlerts, medAlertMessage, medOwnerMessage, tookMessage } from '../supabase/functions/notify-family/index.ts'

const cases = [
  ['Take 1 tablet by mouth daily when blood pressure is above 180', { level: 181, said: 180, strict: true }],
  ['Take when blood pressure is above 180/110', { level: 181, said: 180, strict: true }],
  ['take when systolic over 160', { level: 161, said: 160, strict: true }],
  ['Take if BP > 165', { level: 166, said: 165, strict: true }],
  ['Take 1 tab if BP 170 or higher', { level: 170, said: 170, strict: false }],
  ['Take if top number is at or above 175', { level: 175, said: 175, strict: false }],
  ['Take when blood pressure is 180 mmHg or above', { level: 180, said: 180, strict: false }],
  ['Take when BP is at least 170', { level: 170, said: 170, strict: false }],
  ['Take 1 tablet daily', null],
  ['Take 2 tabs with food, 500 mg', null],                    // a number, but not about blood pressure
  ['Take if blood pressure is above 300', null],              // out of range
  ['', null],
]
for (const [text, want] of cases) {
  assert.deepEqual(app(text), want, `app: ${text}`)
  assert.deepEqual(server(text), want, `server: ${text}`)
}

// The level typed on the medicine wins over the directions.
assert.equal(medLevel({ takeIfSys: 170, directions: 'take when blood pressure is above 180' }).level, 170)
assert.equal(medLevel({ takeIfSys: null, directions: 'take when blood pressure is above 180' }).level, 181)
assert.equal(takeIfLine({ directions: 'Take 1 tablet by mouth daily when blood pressure is above 180' }), 'Take when top number is above 180')

// Her phone: 180 is not "above 180"; 181 is.
const hyd = { id: 'm1', name: 'Hydralazine', strength: '10 mg', directions: 'Take 1 tablet by mouth daily when blood pressure is above 180' }
const settings = { meds: [hyd, { id: 'm2', name: 'Jardiance', strength: '25 mg', directions: 'Take 1 tablet daily' }] }
assert.equal(rescueMedsFor(settings, 180).length, 0)
assert.equal(rescueMedsFor(settings, 181)[0].name, 'Hydralazine')

// Family alert when a reading reaches the level.
const r = { id: 'r9', systolic: 184, diastolic: 96, session: 'morning' }
assert.equal(medFor([hyd], 180), null)
const hit = medFor([hyd], 184)
assert.equal(hit.m.name, 'Hydralazine')
assert.deepEqual(medAlertMessage('Sheri', r, hit), {
  type: 'family', tag: 'med-r9',
  title: '💊 Sheri needs to take Hydralazine 10 mg',
  body: 'Her reading is 184/96, above 180. Her directions: "Take 1 tablet by mouth daily when blood pressure is above 180" Please check in with Sheri.',
})
assert.equal(medAlerts('Sheri', [{ ...r, systolic: 150 }], [hyd]).length, 0)
assert.equal(medAlerts('Sheri', [r], [hyd]).length, 1)
assert.equal(medAlerts('Sheri', [r], null).length, 0)
assert.equal(medOwnerMessage(r, hit).title, '💊 Time to take your Hydralazine 10 mg')
assert.match(medOwnerMessage(r, hit).body, /^Your reading is 184\/96, above 180\. Your directions: "Take 1 tablet/)

// "I took it"
assert.deepEqual(tookMessage('Sheri', 'Hydralazine 10 mg', '2026-12-16T14:05:00Z', r), {
  type: 'family', tag: 'took-r9', title: '✅ Sheri took Hydralazine 10 mg', body: 'At 8:05 AM, for a top number of 184.',
})
assert.equal(tookMessage('', '', 'nope', null).body, 'Just now.')

console.log('medlevel tests passed')

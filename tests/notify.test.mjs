// Run: node --experimental-strip-types --no-warnings tests/notify.test.mjs
import assert from 'node:assert/strict'
import { planAlerts, averageMessage, message, twoReadingsNotice, reactedMessage, HOLD_MINUTES } from '../supabase/functions/notify-family/index.ts'

const R = (id, min, s, d, session = 'morning') =>
  ({ id, taken_at: new Date(Date.UTC(2026, 11, 7, 13, min)).toISOString(), session, systolic: s, diastolic: d, pulse: null })
const r1 = R('hk-1', 0, 132, 84)
const r2 = R('hk-2', 2, 124, 80)

// First reading: held, nothing sent yet.
let p = planAlerts('Mary', [r1], [r1])
assert.deepEqual(p, { now: [], hold: ['hk-1'], release: [] })

// Second reading 2 minutes later: one alert with the average, and the held first one is dropped.
p = planAlerts('Mary', [r2], [r1, r2])
assert.equal(p.now.length, 1); assert.deepEqual(p.hold, []); assert.deepEqual(p.release, ['hk-1'])
assert.equal(p.now[0].title, "☀️ Mary's morning reading: average of 2")
assert.equal(p.now[0].body, '128/82 (High: Stage 1). Readings: 132/84, 124/80.')

// Both readings arrive in one Shortcut run: still one alert.
p = planAlerts('Mary', [r1, r2], [r1, r2])
assert.equal(p.now.length, 1); assert.deepEqual(p.hold, [])

// A very high first reading is never held.
const hi = R('hk-9', 0, 190, 100)
p = planAlerts('Mary', [hi], [hi])
assert.equal(p.now.length, 1); assert.deepEqual(p.hold, []); assert.match(p.now[0].body, /Please check in with Mary/)

// A low first reading (top under 90 or bottom under 60, her doctor Dec 22) is never held either, and asks family to check in.
const lo = R('hk-8', 0, 86, 54)
p = planAlerts('Mary', [lo], [lo])
assert.equal(p.now.length, 1); assert.deepEqual(p.hold, [])
assert.equal(p.now[0].body, '86/54 (Low). Both numbers are low. Please check in with Mary.')
// One low number counts even when the other puts the reading in a higher group.
assert.equal(message('Mary', R('x', 0, 135, 58), 'new').body, '135/58 (High: Stage 1). The bottom number is under 60. Please check in with Mary.')
assert.equal(message('Mary', R('x', 0, 88, 62), 'new').body, '88/62 (Low). The top number is under 90. Please check in with Mary.')
assert.deepEqual(planAlerts('Mary', [R('y', 0, 135, 58)], [R('y', 0, 135, 58)]).hold, [])
// 90/60 exactly is not low; a very high top with a low bottom stays "very high" wording only.
assert.equal(message('Mary', R('x', 0, 90, 60), 'new').body, '90/60 (Normal).')
assert.equal(message('Mary', R('x', 0, 190, 55), 'new').body, '190/55 (Severe). Please check in with Mary.')
// Averages: a low average says which number; one low reading in a fine average is still flagged.
assert.equal(averageMessage('Mary', [R('a', 0, 88, 58), R('b', 1, 86, 56)]).body, '87/57 (Low). Readings: 88/58, 86/56. Both numbers are low. Please check in with Mary.')
assert.match(averageMessage('Mary', [R('a', 0, 88, 62), R('b', 1, 100, 66)]).body, /One reading was low\. Please check in with Mary\.$/)

// Readings 25 minutes apart, or morning vs evening, are separate checks: each is held on its own.
const later = R('hk-3', 27, 120, 78)
assert.deepEqual(planAlerts('Mary', [later], [r1, r2, later]).hold, ['hk-3'])
const eve = R('hk-4', 1, 128, 80, 'evening')
assert.deepEqual(planAlerts('Mary', [eve], [r1, eve]).hold, ['hk-4'])

// Average that lands in Severe asks family to check in.
assert.match(averageMessage('Mary', [R('a', 0, 185, 100), R('b', 1, 182, 98)]).body, /Please check in/)
assert.match(message('Mary', r1, 'new').title, /logged the morning reading/)
assert.match(twoReadingsNotice('Mary').body, /one update with the average, usually within 5 minutes/)
assert.equal(HOLD_MINUTES, 5)
// The 🧐 reaction
const rm = reactedMessage({ name: 'Ann', emoji: 'meh', reading: { session: 'morning', systolic: 142, diastolic: 91 } })
assert.equal(rm.title, '🧐 Ann thinks your morning reading could be better (142/91)')
console.log('function tests passed')

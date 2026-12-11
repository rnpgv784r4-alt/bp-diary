import assert from 'node:assert/strict'
import { cleanMed, rescueMedsFor, takeIfLine } from '../src/lib/meds.js'
// The level and recheck are kept only when they make sense
assert.equal(cleanMed({ name: 'A', takeIfSys: '170', recheckMin: '60' }).takeIfSys, 170)
assert.equal(cleanMed({ name: 'A', takeIfSys: '170', recheckMin: '60' }).recheckMin, 60)
assert.equal(cleanMed({ name: 'A', takeIfSys: '17' }).takeIfSys, null)
assert.equal(cleanMed({ name: 'A', takeIfSys: '' }).takeIfSys, null)
assert.equal(cleanMed({ name: 'A', recheckMin: '60' }).recheckMin, null) // no level, no recheck
assert.equal(cleanMed({ name: 'A' }).takeIfSys, null) // everyday medicines are unchanged
// Which medicine a reading reaches
const s = { meds: [cleanMed({ id: 'a', name: 'Daily' }), cleanMed({ id: 'b', name: 'Clonidine', takeIfSys: 170 }), cleanMed({ id: 'c', name: 'Other', takeIfSys: 160 })] }
assert.deepEqual(rescueMedsFor(s, 169).map((m) => m.id), ['c'])
assert.deepEqual(rescueMedsFor(s, 170).map((m) => m.id), ['b', 'c'])
assert.deepEqual(rescueMedsFor(s, 150), [])
assert.deepEqual(rescueMedsFor({}, 200), [])
assert.equal(takeIfLine(s.meds[1]), 'Take when top number is 170 or higher')
console.log('rescue tests passed')

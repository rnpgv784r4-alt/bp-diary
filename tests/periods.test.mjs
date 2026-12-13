// Run with TZ=America/Chicago (as in CI) or any zone: the fallback uses the local clock, and these cases are built
// from local times so they hold in every zone.
import assert from 'node:assert/strict'
import { periodOf, periodStats, readingsIn, EVENING_FROM_HOUR } from '../src/lib/periods.js'

const at = (y, mo, d, h, mi = 0) => new Date(y, mo - 1, d, h, mi).toISOString() // a LOCAL time, stored as ISO like the app
const R = (id, session, ts, sys, dia, date = ts.slice(0, 10)) => ({ id, session, ts, sys, dia, date })

// 1. The reading's own Morning/Evening choice always wins, whatever the clock says (manual correction)
assert.equal(periodOf(R('a', 'morning', at(2026, 12, 12, 20), 120, 80)), 'morning')
assert.equal(periodOf(R('b', 'evening', at(2026, 12, 12, 7), 120, 80)), 'evening')
// 2. No choice stored: local time, evening from 3:00 PM
assert.equal(EVENING_FROM_HOUR, 15)
assert.equal(periodOf({ ts: at(2026, 12, 12, 14, 59), sys: 1, dia: 1 }), 'morning')
assert.equal(periodOf({ ts: at(2026, 12, 12, 15, 0), sys: 1, dia: 1 }), 'evening')
assert.equal(periodOf({ ts: at(2026, 12, 12, 0, 30), sys: 1, dia: 1 }), 'morning') // just after midnight
assert.equal(periodOf({ ts: 'not a date' }), null)

// Averages per period, each check counted once
const list = [
  R('m1', 'morning', at(2026, 12, 10, 7, 0), 150, 90),
  R('m2', 'morning', at(2026, 12, 10, 7, 1), 146, 88), // same check as m1 → that check = 148/89
  R('m3', 'morning', at(2026, 12, 11, 7, 30), 140, 85),
  R('e1', 'evening', at(2026, 12, 10, 20, 0), 124, 78),
  R('e2', 'evening', at(2026, 12, 11, 20, 0), 120, 76),
  R('bad', 'evening', at(2026, 12, 11, 20, 30), NaN, 70), // no valid numbers: skipped, never counted as 0
]
const am = periodStats(list, 'morning'), pm = periodStats(list, 'evening'), all = periodStats(list, 'all')
assert.deepEqual(am, { n: 3, sys: 144, dia: 87 }) // checks 148/89 and 140/85
assert.deepEqual(pm, { n: 2, sys: 122, dia: 77 })
assert.equal(all.n, 5)
// No readings in a period: null, not 0 (the screen shows "Not enough data")
assert.deepEqual(periodStats(list.filter((r) => r.session === 'morning'), 'evening'), { n: 0, sys: null, dia: null })
assert.deepEqual(periodStats([], 'morning'), { n: 0, sys: null, dia: null })
assert.deepEqual(periodStats(undefined, 'all'), { n: 0, sys: null, dia: null })
// Filtering for the chart keeps order and never changes the records
const before = JSON.stringify(list)
assert.deepEqual(readingsIn(list, 'evening').map((r) => r.id), ['e1', 'e2'])
assert.deepEqual(readingsIn(list, 'all').map((r) => r.id), ['m1', 'm2', 'm3', 'e1', 'e2'])
assert.equal(JSON.stringify(list), before)
console.log('periods ok')

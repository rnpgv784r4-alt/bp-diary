// Run: TZ=America/Chicago node --experimental-strip-types --no-warnings tests/weeklysync.test.mjs
// The Sunday notification (server) must say exactly what the weekly card (app) says.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { weeklyReport, weeklyPush } from '../src/lib/weekly.js'
globalThis.Deno ??= { serve() {}, env: { get: () => '' } }
const { weeklyMessage, chicagoNow, weeklyOpen } = await import('../supabase/functions/notify-family/index.ts')

// The server copy is current
execFileSync('python3', ['guard/sync_weekly.py', '--check'], { stdio: 'pipe' })

// 9 AM Chicago on Sunday, winter and summer (the cron runs at 14:00 and 15:00 UTC; only one of them is 9 AM)
const hm = (d) => [d.getUTCDay(), d.getUTCHours()]
assert.deepEqual(hm(chicagoNow(new Date('2026-12-13T15:00:00Z'))), [0, 9]) // CST
assert.deepEqual(hm(chicagoNow(new Date('2026-12-13T14:00:00Z'))), [0, 8])
assert.deepEqual(hm(chicagoNow(new Date('2027-07-11T14:00:00Z'))), [0, 9]) // CDT
assert.deepEqual(hm(chicagoNow(new Date('2027-07-11T15:00:00Z'))), [0, 10])

// Sending is open Sunday 9 AM to midnight Chicago, not before, not Monday
assert.equal(weeklyOpen(chicagoNow(new Date('2026-12-13T14:00:00Z'))), false) // Sun 8 AM CST
assert.equal(weeklyOpen(chicagoNow(new Date('2026-12-13T15:00:00Z'))), true) // Sun 9 AM
assert.equal(weeklyOpen(chicagoNow(new Date('2026-12-13T17:05:00Z'))), true) // Sun 11:05 AM (sent by hand)
assert.equal(weeklyOpen(chicagoNow(new Date('2026-12-14T05:59:00Z'))), true) // Sun 11:59 PM
assert.equal(weeklyOpen(chicagoNow(new Date('2026-12-14T06:00:00Z'))), false) // Mon midnight
assert.equal(weeklyOpen(chicagoNow(new Date('2027-07-11T14:00:00Z'))), true) // Sun 9 AM CDT

// Same week in both places: rows as the database returns them
const rows = []
let n = 0
for (let d = 6; d <= 12; d++) {
  const day = `2026-12-${String(d).padStart(2, '0')}`
  rows.push({ id: `a${n++}`, session: 'morning', day, taken_at: `${day}T13:30:00Z`, systolic: 140 + (d % 4), diastolic: 86, tags: [] })
  if (d !== 9) rows.push({ id: `b${n++}`, session: 'evening', day, taken_at: `${day}T02:00:00Z`, systolic: 124, diastolic: 77, tags: d === 10 ? ['dizzy'] : [] })
}
rows.push({ id: 'low', session: 'evening', day: '2026-12-10', taken_at: '2026-12-11T03:00:00Z', systolic: 88, diastolic: 58, tags: ['dizzy'] })
const now = chicagoNow(new Date('2026-12-13T15:00:00Z'))
const fam = weeklyMessage(rows, 'Sheri', 'follower', now)
const own = weeklyMessage(rows, 'Sheri', 'owner', now)

// What the app computes on a phone in Chicago at the same moment
const app = rows.map((r) => ({ id: r.id, ts: r.taken_at, date: r.day, session: r.session, sys: r.systolic, dia: r.diastolic, tags: r.tags }))
const rep = weeklyReport(app, new Date(2026, 11, 13, 9, 0))
assert.equal(fam.title, weeklyPush(rep, 'Sheri').title)
assert.equal(fam.body, weeklyPush(rep, 'Sheri').body)
assert.equal(own.title, weeklyPush(rep, 'Sheri', true).title)
assert.match(fam.title, /^Sheri's week: Call her doctor this week$/)
assert.match(own.title, /^Your week: Call your doctor this week$/)
assert.equal(fam.url, './?weekly=show'); assert.equal(fam.tag, 'bp-weekly-2026-12-06'); assert.equal(fam.type, 'family')
assert.match(fam.url, /^\.\/(\?[a-z]+=[a-z0-9]+)?$/i) // the service worker only opens links like this
assert.ok(fam.title.length <= 80 && fam.body.length <= 200) // what the notification shows
// No readings last week: nothing is sent
assert.equal(weeklyMessage([], 'Sheri', 'follower', now), null)
assert.equal(weeklyMessage(null, 'Sheri', 'follower', now), null)
console.log('weekly sync ok')

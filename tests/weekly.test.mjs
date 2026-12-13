// Weekly report math (Dec 13). Built from LOCAL times so it holds in any time zone.
import assert from 'node:assert/strict'
import { lastWeek, weeklyReport, changeText, weeklyPush } from '../src/lib/weekly.js'

const pad = (n) => String(n).padStart(2, '0')
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
let id = 0
const R = (y, m, d, h, mi, sys, dia, session) => {
  const t = new Date(y, m - 1, d, h, mi)
  return { id: `r${id++}`, ts: t.toISOString(), date: key(t), session, sys, dia, pulse: 70, tags: [] }
}

// The week: last full Sunday–Saturday
const sun = new Date(2026, 11, 13, 9, 0) // Sunday Dec 13, 9 AM
let w = lastWeek(sun)
assert.equal(key(w.from), '2026-12-06'); assert.equal(key(w.to), '2026-12-12'); assert.equal(w.key, '2026-12-06')
w = lastWeek(new Date(2026, 11, 16, 12)) // a Wednesday still points at the same finished week
assert.equal(key(w.from), '2026-12-06'); assert.equal(key(w.to), '2026-12-12')
w = lastWeek(new Date(2026, 11, 12, 23, 59)) // Saturday night: the week before
assert.equal(key(w.from), '2026-11-29'); assert.equal(key(w.to), '2026-12-05')

// A week with every slot except one evening, two readings in one check, one high and one low check
const list = []
for (let d = 6; d <= 12; d++) {
  list.push(R(2026, 12, d, 7, 30, 140, 86, 'morning'))
  if (d !== 9) list.push(R(2026, 12, d, 20, 0, 126, 78, 'evening'))
}
list.push(R(2026, 12, 8, 7, 31, 150, 90, 'morning')) // same check as Dec 8 7:30 → that check = 145/88
list.push(R(2026, 12, 10, 21, 0, 96, 58, 'evening')) // a separate low evening check
// The week before: lower
for (let d = 29; d <= 30; d++) list.push(R(2026, 11, d, 8, 0, 128, 80, 'morning'))
for (let d = 1; d <= 5; d++) list.push(R(2026, 12, d, 8, 0, 128, 80, 'morning'))
// Today (outside the week) must not count
list.push(R(2026, 12, 13, 7, 0, 200, 110, 'morning'))

const rep = weeklyReport(list, sun)
assert.equal(rep.label, 'Dec 6 – Dec 12')
assert.equal(rep.slotsDone, 13); assert.equal(rep.slotsTotal, 14)
assert.equal(rep.readings, 15)
assert.deepEqual([rep.am.n, rep.am.sys, rep.am.dia], [8, 141, 86]) // checks: 6×140/86 + 145/88 → 140.7/86.3
assert.deepEqual([rep.pm.n, rep.pm.sys, rep.pm.dia], [7, 122, 75])
assert.deepEqual([rep.highest.sys, rep.highest.dia], [145, 88]) // today's 200/110 is not in the week
assert.deepEqual([rep.lowest.sys, rep.lowest.dia], [96, 58])
assert.deepEqual(rep.before, { sys: 128, dia: 80 })
assert.ok(rep.change.sys > 0)
// Verdict: mornings 141/86 = Stage 2 → call this week; morning–evening gap and the low are reasons; questions named
assert.equal(rep.advice.level, 'week'); assert.equal(rep.advice.headline, 'Call her doctor this week')
assert.ok(rep.advice.reasons.some((r) => r.startsWith('Morning average 141/86: in the Stage 2 high range')))
assert.ok(rep.advice.reasons.some((r) => r === 'Mornings averaged 19 higher than evenings.'))
assert.ok(rep.advice.reasons.includes('1 check was below 90/60.'))
assert.ok(rep.advice.questions.some((q) => /24-hour blood pressure monitor/.test(q)))
for (const t of [...rep.advice.reasons, ...rep.advice.questions]) assert.doesNotMatch(t, /hypertension|cortisol|surge|nocturnal|increase (her|the) dose|stop taking/i)

const week = (am, pm, extra = []) => { const l = []; for (let d = 6; d <= 12; d++) { l.push(R(2026, 12, d, 7, 30, ...am, 'morning')); l.push(R(2026, 12, d, 20, 0, ...pm, 'evening')) } return [...l, ...extra] }
let v = weeklyReport(week([118, 76], [114, 72]), sun).advice
assert.equal(v.level, 'ok'); assert.equal(v.headline, 'No call needed this week'); assert.deepEqual(v.questions, [])
v = weeklyReport(week([134, 82], [128, 79]), sun).advice
assert.equal(v.level, 'visit'); assert.equal(v.headline, 'Share at her next visit')
v = weeklyReport(week([128, 78], [122, 76], [R(2026, 12, 9, 7, 45, 186, 104, 'morning')]), sun).advice
assert.equal(v.level, 'today'); assert.equal(v.headline, 'Call her doctor today')
v = weeklyReport(week([118, 74], [112, 70], [R(2026, 12, 7, 21, 0, 88, 58, 'evening'), R(2026, 12, 11, 21, 0, 86, 56, 'evening')]), sun).advice
assert.equal(v.level, 'week'); assert.ok(v.reasons.some((r) => r.startsWith('2 checks were below 90/60')))
const dz = R(2026, 12, 8, 21, 0, 88, 58, 'evening'); dz.tags = ['dizzy']
v = weeklyReport(week([118, 74], [112, 70], [dz]), sun).advice
assert.equal(v.level, 'week'); assert.ok(v.reasons.some((r) => /she felt dizzy/.test(r)))
v = weeklyReport(week([128, 78], [124, 76]), sun, { sys: 115, dia: 75 }).advice
assert.equal(v.level, 'week'); assert.ok(v.reasons.includes('Above her target of 115/75.'))
v = weeklyReport([R(2026, 12, 7, 7, 0, 118, 76, 'morning'), R(2026, 12, 9, 7, 0, 116, 74, 'morning')], sun).advice
assert.equal(v.level, 'visit'); assert.ok(v.reasons.some((r) => r.startsWith('Only 2 of 14 checks')))

// No readings in the week: no report (never zeros)
assert.equal(weeklyReport(list.filter((r) => r.date < '2026-12-06' || r.date > '2026-12-12'), sun), null)
assert.equal(weeklyReport([], sun), null)
// The week before missing: no change line
const solo = weeklyReport(list.filter((r) => r.date >= '2026-12-06'), sun)
assert.equal(solo.before, null); assert.equal(changeText(solo.change), null)

// Change wording
assert.equal(changeText({ sys: 4, dia: 2 }), '4/2 higher than the week before')
assert.equal(changeText({ sys: -6, dia: -3 }), '6/3 lower than the week before')
assert.equal(changeText({ sys: 1, dia: -2 }), 'About the same as the week before')
assert.equal(changeText({ sys: 5, dia: -3 }), 'Top 5 higher, bottom 3 lower than the week before')

// Notification
assert.deepEqual(weeklyPush(rep, 'Sheri'), { title: "Sheri's week: Call her doctor this week", body: `Average ${rep.week.sys}/${rep.week.dia} · mornings 141/86 · evenings 122/75` })
assert.equal(weeklyPush(rep, 'Sheri', true).title, 'Your week: Call your doctor this week')
assert.equal(weeklyPush(null, 'Sheri'), null)
console.log('weekly ok')

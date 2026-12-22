// Run: TZ=America/Chicago node --experimental-strip-types --no-warnings tests/exercise.test.mjs
import assert from 'node:assert/strict'
import { EX_START, EX_GOAL_MIN, addSession, removeSession, cleanExercise, exerciseStats, exerciseLine, weekOf, weekSummary, clampMin } from '../src/lib/exercise.js'
import { dayKey } from '../src/lib/dates.js'
import { buildReportData, buildSummaryText } from '../src/lib/summaryText.js'

assert.deepEqual(EX_START, { sessions: 3, min: 15 }); assert.equal(EX_GOAL_MIN, 150)
const tue = new Date(2026, 11, 22, 15, 0) // Tue Dec 22, 2026
const { from, to } = weekOf(tue)
assert.equal(dayKey(from), '2026-12-20'); assert.equal(dayKey(to), '2026-12-26') // Sunday to Saturday

let list = addSession([], { min: 15, kind: 'bike' }, tue)
assert.equal(list.length, 1); assert.equal(list[0].date, '2026-12-22'); assert.equal(list[0].kind, 'bike')
assert.equal(weekSummary(list, tue), 'This week: 1 of 3 sessions · 15 minutes')
list = addSession(list, { min: 15, kind: 'swim' }, new Date(2026, 11, 22, 18, 0)) // two short sessions in a day both count
list = addSession(list, { min: 30, kind: 'nonsense' }, new Date(2026, 11, 24, 9, 0))
assert.equal(list[2].kind, 'other')
assert.equal(weekSummary(list, tue), 'This week: 3 sessions · 60 minutes · goal met')
assert.equal(exerciseLine(exerciseStats(list, from, to)), '3 sessions, 60 minutes')
assert.equal(exerciseLine(exerciseStats(list, new Date(2026, 11, 13), new Date(2026, 11, 19))), 'None logged')
assert.equal(removeSession(list, list[0].id).length, 2)
// Last week's sessions don't count toward this week
assert.equal(weekSummary(addSession([], { min: 15, kind: 'bike' }, new Date(2026, 11, 19, 9, 0)), tue), 'This week: 0 of 3 sessions · 0 minutes')
// Bad or shared junk is dropped
assert.deepEqual(cleanExercise([{ date: 'x', min: 15 }, { date: '2026-12-22', min: 0 }, null, { date: '2026-12-22', min: 20, kind: 'bike', id: 'a' }]),
  [{ id: 'a', date: '2026-12-22', min: 20, kind: 'bike' }])
assert.equal(cleanExercise('no').length, 0)
assert.equal(clampMin(3), 5); assert.equal(clampMin(500), 120); assert.equal(clampMin(17), 15)

// The doctor report says what was logged, only when she keeps an exercise log
const today = new Date()
const r = { id: '1', ts: today.toISOString(), date: dayKey(today), session: 'morning', sys: 128, dia: 80 }
assert.equal(buildReportData([r], 7).exercise, null)
assert.doesNotMatch(buildSummaryText(buildReportData([r], 7), { name: 'Mary' }), /Exercise/)
const mine = addSession(addSession([], { min: 15, kind: 'bike' }, today), { min: 15, kind: 'bike' }, today)
assert.equal(buildReportData([r], 7, mine).exercise, '2 sessions, 30 minutes')
assert.match(buildSummaryText(buildReportData([r], 7, mine), { name: 'Mary' }), /Exercise logged: 2 sessions, 30 minutes/)
const old = addSession([], { min: 15, kind: 'bike' }, new Date(today.getTime() - 20 * 86400000))
assert.equal(buildReportData([r], 7, old).exercise, 'None logged')
console.log('exercise tests passed')

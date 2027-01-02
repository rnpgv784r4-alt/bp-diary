// Run: node --experimental-strip-types --no-warnings tests/reacttext.test.mjs
// A family member's note, the tip for the day and the "Text it to Mom" words (Lee, Dec 23, 2026).
// The app and the server must use the same tips and the same note rules.
import assert from 'node:assert/strict'
import * as app from '../src/lib/reactText.js'
import * as srv from '../supabase/functions/notify-family/index.ts'
import { categorize } from '../src/lib/bpCategories.js'

assert.deepEqual(app.REACT_TIPS, srv.REACT_TIPS); assert.equal(app.NOTE_MAX, srv.NOTE_MAX)
for (let s = 60; s <= 220; s += 1) for (let d = 30; d <= 140; d += 1) {
  assert.equal(app.tipLevel(s, d), srv.tipLevel(s, d))
  for (const day of ['2026-12-23', '2026-12-24']) assert.equal(app.tipFor(s, d, day), srv.tipFor(s, d, day))
  // No tip exactly when the app calls the reading a crisis
  assert.equal(app.tipLevel(s, d) === 'crisis', categorize(s, d) === 'crisis', `${s}/${d}`)
}
for (const t of ['hi\nthere <b>', ' x '.repeat(100), 5, null]) assert.equal(app.cleanNote(t), srv.cleanNote(t))
assert.equal(app.cleanNote('hi\nthere <b>'), 'hi there b')
assert.equal(app.cleanNote('x'.repeat(300)).length, 140)
// Nothing about medicine in any tip
for (const t of Object.values(app.REACT_TIPS).flat()) assert.doesNotMatch(t, /medic|pill|dose|mg\b/i)
// Same tip all day, a different one the next day
assert.equal(app.tipFor(134, 82, '2026-12-23'), app.tipFor(134, 82, '2026-12-23'))
assert.notEqual(app.tipFor(134, 82, '2026-12-23'), app.tipFor(134, 82, '2026-12-24'))
assert.equal(app.tipFor(186, 114, '2026-12-23'), null)
assert.match(app.tipFor(86, 54, '2026-12-23'), /salty snack/)

// The text message
const r = { sys: 142, dia: 91, session: 'morning' }
const txt = app.reactionText({ emoji: 'meh', reading: r, note: 'Love you Mom', day: '2026-12-23' })
assert.deepEqual(txt.split('\n'), ['🧐 Your morning reading (142/91) could be better.', 'Love you Mom', `Tip for today: ${app.tipFor(142, 91, '2026-12-23')}`])
// With a reward painting attached, the last line says what the picture is; without one the words are unchanged
const good = { sys: 112, dia: 71, session: 'morning' }
assert.deepEqual(app.reactionText({ emoji: 'heart', reading: good, day: '2027-01-02', reward: true }).split('\n'),
  ['❤️ Looks good! Your morning reading was 112/71.', `Tip for today: ${app.tipFor(112, 71, '2027-01-02')}`, 'Good reading reward pic.'])
assert.doesNotMatch(app.reactionText({ emoji: 'heart', reading: good, day: '2027-01-02' }), /reward pic/)
assert.equal(app.REWARD_LINE, 'Good reading reward pic.')
const high = app.reactionText({ emoji: 'worried', reading: { sys: 186, dia: 114, session: 'evening' }, day: '2026-12-23' })
assert.equal(high, '😳 I’m worried about your evening reading (186/114). That is very high. Please call me now.')
assert.equal(app.cleanNumber('+1 (555) 123-4567'), '+15551234567')
assert.equal(app.smsHref('555 123 4567', 'a b', 'iPhone'), 'sms:5551234567&body=a%20b')
assert.equal(app.smsHref('', 'a&b', 'Android'), 'sms:?body=a%26b')

// Her notification: the note and the tip are added; without them it reads as before
const job = { name: 'Lee', emoji: 'meh', reading: { session: 'morning', systolic: 142, diastolic: 91 } }
assert.equal(srv.reactedMessage(job).body, 'They reacted with 🧐.')
const m = srv.reactedMessage(job, { note: 'Love you Mom', day: '2026-12-23' })
assert.equal(m.body, `They reacted with 🧐.\nLee says: “Love you Mom”\nTip for today: ${app.tipFor(142, 91, '2026-12-23')}`)
assert.doesNotMatch(srv.reactedMessage({ ...job, reading: { session: 'morning', systolic: 186, diastolic: 114 } }, { day: '2026-12-23' }).body, /Tip/)
console.log('reaction text tests passed')

// Run: node --experimental-strip-types --no-warnings tests/missed.test.mjs
// Family is told when she hasn't taken the morning reading by 10 AM or the evening reading by 9 PM (Chicago).
import assert from 'node:assert/strict'
globalThis.Deno ??= { serve() {}, env: { get: () => '' } }
const { missedSession, missedMessage, missedTestMessage, chicagoNow, MISSED_AT, handle } = await import('../supabase/functions/notify-family/index.ts')

assert.deepEqual([MISSED_AT.morning.hour, MISSED_AT.evening.hour], [10, 21])
const at = (iso) => missedSession(chicagoNow(new Date(iso)))

// Winter (CST = UTC-6): the cron runs at 15:00, 16:00, 02:00 and 03:00 UTC
assert.equal(at('2026-12-19T15:00:00Z'), null) // 9 AM: too early
assert.equal(at('2026-12-19T16:00:00Z'), 'morning') // 10 AM
assert.equal(at('2026-12-20T02:00:00Z'), null) // 8 PM: too early
assert.equal(at('2026-12-20T03:00:00Z'), 'evening') // 9 PM
// Summer (CDT = UTC-5): the first run is on time, the second only catches up
assert.equal(at('2027-07-10T15:00:00Z'), 'morning') // 10 AM
assert.equal(at('2027-07-10T16:00:00Z'), 'morning') // 11 AM catch-up
assert.equal(at('2027-07-11T02:00:00Z'), 'evening') // 9 PM
assert.equal(at('2027-07-11T03:00:00Z'), 'evening') // 10 PM catch-up
// Never at other times, even when called by hand
for (const h of ['00', '05', '08', '13', '14', '19', '20', '23']) assert.equal(at(`2026-12-19T${h}:30:00Z`), null, h)
assert.equal(at('2026-12-19T18:00:00Z'), null) // noon
assert.equal(at('2026-12-20T05:00:00Z'), null) // 11 PM

// The 9 PM check is for the Chicago day, not the UTC day
assert.equal(chicagoNow(new Date('2026-12-20T03:00:00Z')).toISOString().slice(0, 10), '2026-12-19')

// Wording
const m = missedMessage('Sheri', 'morning', '2026-12-19')
assert.deepEqual(m, { type: 'family', tag: 'bp-missed-2026-12-19-morning',
  title: "⏰ Sheri hasn't taken the morning reading yet",
  body: "It's past 10 AM and no morning reading has come in. You may want to check in with Sheri." })
const e = missedMessage('Sheri', 'evening', '2026-12-19')
assert.equal(e.title, "⏰ Sheri hasn't taken the evening reading yet")
assert.equal(e.body, "It's past 9 PM and no evening reading has come in. You may want to check in with Sheri.")
assert.equal(e.tag, 'bp-missed-2026-12-19-evening')
assert.ok(missedMessage('', 'morning', '2026-12-19').title.includes('Your family member'))
assert.ok(m.title.length <= 80 && m.body.length <= 200 && m.tag.length <= 64) // what the device will show in full

// The marked test can't be mistaken for the real thing
const t = missedTestMessage('Sheri', 'morning')
assert.equal(t.title, "🧪 Test: Sheri hasn't taken the morning reading yet")
assert.ok(t.body.startsWith('Only a test, nothing is wrong.'))
assert.ok(t.title.length <= 80 && t.body.length <= 200, `${t.title.length} ${t.body.length}`)

// The action: asks the database only inside the two windows, and sends to each family's follower devices
const realNow = Date
const calls = []
globalThis.Deno = { serve() {}, env: { get: (k) => (k === 'SUPABASE_URL' ? 'https://db.test' : 'svc') } }
const realFetch = globalThis.fetch
globalThis.fetch = async (url, init) => {
  calls.push([String(url), init?.body ? JSON.parse(init.body) : null])
  if (String(url).endsWith('/rpc/bp_missed_due')) return new Response('[]', { status: 200 })
  return new Response('null', { status: 200 })
}
const freeze = (iso) => { globalThis.Date = class extends realNow { constructor(...a) { super(...(a.length ? a : [iso])) } static now() { return new realNow(iso).getTime() } } }
const call = async () => (await handle(new Request('https://x.test/', { method: 'POST', body: JSON.stringify({ action: 'missed' }) }))).json()

freeze('2026-12-19T15:00:00Z') // 9 AM
assert.deepEqual(await call(), { skipped: true })
assert.equal(calls.length, 0)
freeze('2026-12-19T16:00:00Z') // 10 AM
assert.deepEqual(await call(), { ok: true, day: '2026-12-19', session: 'morning', families: 0, sent: 0 })
assert.deepEqual(calls.pop(), ['https://db.test/rest/v1/rpc/bp_missed_due', { p_day: '2026-12-19', p_session: 'morning' }])
freeze('2026-12-20T03:00:00Z') // 9 PM, still Dec 19 in Chicago
assert.deepEqual(await call(), { ok: true, day: '2026-12-19', session: 'evening', families: 0, sent: 0 })
assert.deepEqual(calls.pop(), ['https://db.test/rest/v1/rpc/bp_missed_due', { p_day: '2026-12-19', p_session: 'evening' }])
// The test needs a pass the database accepts
const post = (b) => handle(new Request('https://x.test/', { method: 'POST', body: JSON.stringify(b) }))
assert.equal((await post({ action: 'missed_test' })).status, 400)
assert.equal((await post({ action: 'missed_test', pass: 'short' })).status, 400)
assert.equal((await post({ action: 'missed_test', pass: 'p'.repeat(32) })).status, 403) // the database said no (null)
assert.deepEqual(calls.pop(), ['https://db.test/rest/v1/rpc/bp_missed_test', { p_pass: 'p'.repeat(32) }])
globalThis.Date = realNow
globalThis.fetch = realFetch

console.log('missed reading: all checks passed')

// A one-time news notice (Dec 22): words come from the database row and are tidied; empty words send nothing.
{
  const { newsMessage } = await import('../supabase/functions/notify-family/index.ts')
  const m = newsMessage({ title: ' New in  BP Diary\n', body: 'A <b>low</b> reading alert. ' + 'x'.repeat(400) })
  assert.equal(m.title, 'New in BP Diary'); assert.equal(m.tag, 'bp-news'); assert.equal(m.url, './')
  assert.equal(m.body.length, 240); assert.doesNotMatch(m.body, /[<>]/)
  assert.equal(newsMessage({ title: '', body: 'x' }), null); assert.equal(newsMessage(null), null)
  console.log('news notice: passed')
}

// Run: node --experimental-strip-types --no-warnings tests/cuffmsg.test.mjs
import assert from 'node:assert/strict'
globalThis.Deno ??= { serve() {}, env: { get: () => '' } }
const { cuffOwnerMessage } = await import('../supabase/functions/notify-family/index.ts')
const r = (sys, dia, session, pulse = 70) => ({ systolic: sys, diastolic: dia, session, pulse })
let m = cuffOwnerMessage([r(128, 82, 'evening')], 'Sheri Lohnes')
assert.equal(m.title, '🌙 Thank you for your readings today, Sheri!')
assert.match(m.body, /evening Bible verse is ready/)
assert.match(m.body, /128\/82, pulse 70/)
assert.equal(m.url, './?verse=1')
m = cuffOwnerMessage([r(118, 76, 'morning')], 'Sheri')
assert.equal(m.title, '☀️ Thank you for your morning reading, Sheri')
assert.equal(m.url, undefined)
m = cuffOwnerMessage([r(190, 110, 'evening')], 'Sheri')
assert.match(m.title, /Very high reading/)
assert.doesNotMatch(`${m.title} ${m.body}`, /verse|Thank/)
m = cuffOwnerMessage([r(120, 80, 'evening')], '')
assert.equal(m.title, '🌙 Thank you for your readings today!')
console.log('cuff owner messages: passed')

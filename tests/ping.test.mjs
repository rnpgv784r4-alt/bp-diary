// Run: node --experimental-strip-types --no-warnings tests/ping.test.mjs
// "Send a test to this phone": delivered → ok; Apple says gone → the address is removed and the phone is told.
import assert from 'node:assert/strict'
globalThis.Deno ??= { serve() {}, env: { get: (k) => ({ SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'svc' })[k] || '' } }
const fn = await import('../supabase/functions/notify-family/index.ts')
const vapid = await fn.makeVapidKeys()
const phone = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
const b64 = (u) => Buffer.from(u).toString('base64url')
const p256dh = b64(new Uint8Array(await crypto.subtle.exportKey('raw', phone.publicKey)))
const auth = b64(crypto.getRandomValues(new Uint8Array(16)))
const endpoint = 'https://web.push.apple.com/test-phone'
let pushStatus = 201, rpcs = [], job = { endpoint, p256dh, auth, name: 'Sheri' }
globalThis.fetch = async (url, opts) => {
  url = String(url)
  if (url.startsWith('https://db.test/rest/v1/rpc/')) {
    const name = url.split('/').pop(); rpcs.push(name)
    const data = name === 'bp_push_config' ? { public_key: vapid.publicKey, private_jwk: vapid.privateJwk } : name === 'bp_ping_job' ? job : 1
    return new Response(JSON.stringify(data), { status: 200 })
  }
  if (url === endpoint) return new Response('', { status: pushStatus })
  throw new Error('unexpected fetch ' + url)
}
const call = async (body) => (await fn.handle(new Request('https://fn.test', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }))).json()
let r = await call({ action: 'ping', code: 'ABCD', endpoint })
assert.deepEqual(r, { ok: true, gone: false, status: 201 }); assert.ok(!rpcs.includes('bp_push_drop'))
pushStatus = 410; rpcs = []
r = await call({ action: 'ping', code: 'ABCD', endpoint })
assert.deepEqual(r, { ok: false, gone: true, status: 410 }); assert.ok(rpcs.includes('bp_push_drop'))
// Apple refusing without saying "gone" (e.g. 403): also dead, also dropped
pushStatus = 403; rpcs = []
r = await call({ action: 'ping', code: 'ABCD', endpoint })
assert.deepEqual(r, { ok: false, gone: true, status: 403 }); assert.ok(rpcs.includes('bp_push_drop'))
// A passing hiccup (e.g. 500) is not treated as dead
pushStatus = 500; rpcs = []
r = await call({ action: 'ping', code: 'ABCD', endpoint })
assert.deepEqual(r, { ok: false, gone: false, status: 500 }); assert.ok(!rpcs.includes('bp_push_drop'))
job = null
assert.deepEqual(await call({ action: 'ping', code: 'ABCD', endpoint }), { ok: false, missing: true })
job = { limited: true }
assert.deepEqual(await call({ action: 'ping', code: 'ABCD', endpoint }), { ok: false, limited: true })
assert.equal((await call({ action: 'ping', code: 5, endpoint })).error, 'bad request')
console.log('ping ok')

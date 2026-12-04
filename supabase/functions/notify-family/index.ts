// @ts-nocheck  (plain JavaScript; keeps the editor and deploy step from type-checking)
// My BP Diary: "notify-family" Edge Function
// ---------------------------------------------------------------------------
// Sends a push notification to every phone that follows a family code when the
// owner saves or edits a reading. Standard Web Push (RFC 8030 / 8291 / 8292),
// written with the built-in Web Crypto API, so there is nothing else to install.
//
//   { action: 'key' }                                  → { publicKey }
//   { action: 'notify', code, ownerKey, events: [...] } → { sent, failed }   (to followers)
//   { action: 'followed', code, follower }              → { sent, failed }   (to the owner)
//   { action: 'reacted', code, followerId, readingId }  → { sent, failed }   (to the owner)
//
// The notification keys are made automatically the first time and kept in the
// database (table push_config), which only this function can read.
// Uses the SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY values every Edge Function has.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const ALLOWED_PUSH_HOST = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//

// ------------------------------------------------------------ helpers ----
const enc = new TextEncoder()
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}
export const b64url = (bytes) => {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export const fromB64url = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}
const hmac = async (key, data) => {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data))
}

// ------------------------------------------------------ VAPID (8292) ----
export async function makeVapidKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const publicKey = b64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return { publicKey, privateJwk }
}

export async function vapidHeader(endpoint, publicKey, privateJwk, subject) {
  const aud = new URL(endpoint).origin
  const header = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })))
  const key = await crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`)))
  return `vapid t=${header}.${claims}.${b64url(sig)}, k=${publicKey}`
}

// ---------------------------------------------- message encryption (8291) ----
/** Encrypts `plaintext` for one phone. `testing` lets the self-test fix the random parts. */
export async function encryptForPhone(plaintext, p256dh, authSecret, testing = {}) {
  const uaPublic = fromB64url(p256dh)
  const auth = fromB64url(authSecret)
  const asPair = testing.asPair ||
    await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', asPair.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asPair.privateKey, 256))

  const prkKey = await hmac(auth, ecdhSecret)
  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic)
  const ikm = await hmac(prkKey, concat(keyInfo, new Uint8Array([1])))

  const salt = testing.salt || crypto.getRandomValues(new Uint8Array(16))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16)
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12)

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const padded = concat(enc.encode(plaintext), new Uint8Array([2])) // 0x02 = last (and only) record
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, padded))

  const rs = new Uint8Array([0, 0, 16, 0]) // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher)
}

async function sendPush(sub, payload, keys, subject) {
  if (!ALLOWED_PUSH_HOST.test(sub.endpoint)) return { gone: true }
  const body = await encryptForPhone(JSON.stringify(payload), sub.p256dh, sub.auth)
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(sub.endpoint, keys.public_key, keys.private_jwk, subject),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high',
    },
    body,
  })
  await res.body?.cancel()
  return { ok: res.ok, gone: res.status === 404 || res.status === 410, status: res.status }
}

// ------------------------------------------------------------ wording ----
const category = (s, d) =>
  s > 180 || d > 120 ? 'Severe' : s >= 140 || d >= 90 ? 'High: Stage 2' : s >= 130 || d >= 80 ? 'High: Stage 1'
    : s < 90 || d < 60 ? 'Low' : s >= 120 ? 'Elevated' : 'Normal'

export function message(name, r, kind) {
  const who = (name || '').trim().slice(0, 40) || 'Your family member'
  const session = r.session === 'evening' ? 'evening' : 'morning'
  const cat = category(r.systolic, r.diastolic)
  const pulse = r.pulse ? ` · Pulse ${r.pulse}` : ''
  const icon = session === 'evening' ? '🌙' : '☀️'
  const severe = cat === 'Severe' ? ` Please check in with ${who}.` : ''
  return kind === 'edit'
    ? { type: 'family', tag: `bp-${r.id}`, title: `${icon} ${who} updated the ${session} reading`,
        body: `Now ${r.systolic}/${r.diastolic} (${cat})${pulse}.${severe}` }
    : { type: 'family', tag: `bp-${r.id}`, title: `${icon} ${who} logged the ${session} reading`,
        body: `${r.systolic}/${r.diastolic} (${cat})${pulse}.${severe}` }
}

export function followedMessage(follower) {
  const who = String(follower || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40) || 'Someone'
  return {
    type: 'family',
    tag: 'bp-follow',
    title: `👋 ${who} is now following your diary`,
    body: 'They can see your readings. Don’t recognize them? Make a new code under Me → Family sharing.',
  }
}

export function reactedMessage(job) {
  const who = String(job.name || '').trim() || 'A family member'
  const r = job.reading || {}
  const session = r.session === 'evening' ? 'evening' : 'morning'
  const nums = r.systolic ? ` (${r.systolic}/${r.diastolic})` : ''
  if (job.emoji === 'worried') {
    return { type: 'family', tag: `bp-react-${who}`, title: `😳 ${who} is worried about your ${session} reading${nums}`,
      body: 'They reacted with 😳. You might want to give them a call.' }
  }
  if (job.emoji === 'better') {
    return { type: 'family', tag: `bp-react-${who}`, title: `🤠 ${who} says your ${session} reading is looking better!${nums}`,
      body: 'They reacted with 🤠. Keep it up!' }
  }
  return { type: 'family', tag: `bp-react-${who}`, title: `❤️ ${who} loved your ${session} reading${nums}`,
    body: 'They reacted with ❤️.' }
}

// ------------------------------------------------------------ database ----
async function rpc(fn, args) {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw Object.assign(new Error(data?.message || `database error ${res.status}`), { status: res.status, code: data?.code })
  return data
}

async function loadKeys() {
  const cfg = await rpc('bp_push_config', {})
  if (cfg?.public_key) return cfg
  const made = await makeVapidKeys()
  return rpc('bp_push_config', { p_public_key: made.publicKey, p_private_jwk: made.privateJwk })
}

/** Sends one message to every phone in `subs`; forgets phones that are gone. */
async function sendToAll(subs, msg, req) {
  if (!subs.length || !msg) return { sent: 0, failed: 0 }
  const keys = await loadKeys()
  const origin = req.headers.get('origin') || ''
  const subject = /^https:\/\//.test(origin) ? origin : 'mailto:bp-diary@users.noreply.github.com'
  let sent = 0
  let failed = 0
  const gone = new Set()
  await Promise.all(subs.map(async (sub) => {
    try {
      const res = await sendPush(sub, msg, keys, subject)
      if (res.ok) sent++
      else failed++
      if (res.gone) gone.add(sub.endpoint)
    } catch {
      failed++
    }
  }))
  if (gone.size) await rpc('bp_push_drop', { p_endpoints: [...gone] }).catch(() => {})
  return { sent, failed }
}

// ------------------------------------------------------------- server ----
const reply = (status, data) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

export async function handle(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })
  let body
  try { body = await req.json() } catch { return reply(400, { error: 'bad request' }) }

  try {
    if (body?.action === 'key') {
      const keys = await loadKeys()
      return reply(200, { publicKey: keys.public_key })
    }

    if (body?.action === 'notify') {
      const { code, ownerKey } = body
      const events = Array.isArray(body.events) ? body.events.slice(0, 5) : []
      if (typeof code !== 'string' || typeof ownerKey !== 'string' || code.length > 40 || ownerKey.length > 80 ||
          !events.every((e) => e && typeof e.id === 'string' && e.id.length <= 64 && (e.kind === 'new' || e.kind === 'edit'))) {
        return reply(400, { error: 'bad request' })
      }
      const job = await rpc('bp_push_job', { p_code: code, p_owner_key: ownerKey, p_ids: events.map((e) => e.id) })
      const subs = job?.subs || []
      if (!subs.length || !job.readings?.length) return reply(200, { sent: 0, failed: 0 })

      const keys = await loadKeys()
      const origin = req.headers.get('origin') || ''
      const subject = /^https:\/\//.test(origin) ? origin : 'mailto:bp-diary@users.noreply.github.com'
      const messages = events
        .map((e) => ({ e, r: job.readings.find((r) => r.id === e.id) }))
        .filter((x) => x.r)
        .map(({ e, r }) => message(job.name, r, e.kind))

      let sent = 0
      let failed = 0
      const gone = new Set()
      await Promise.all(subs.flatMap((sub) => messages.map(async (m) => {
        try {
          const res = await sendPush(sub, m, keys, subject)
          if (res.ok) sent++
          else failed++
          if (res.gone) gone.add(sub.endpoint)
        } catch {
          failed++
        }
      })))
      if (gone.size) await rpc('bp_push_drop', { p_endpoints: [...gone] }).catch(() => {})
      return reply(200, { sent, failed })
    }

    if (body?.action === 'reacted') {
      const { code, followerId, readingId } = body
      if (typeof code !== 'string' || code.length > 40 || typeof followerId !== 'string' || followerId.length > 64 ||
          typeof readingId !== 'string' || readingId.length > 64) {
        return reply(400, { error: 'bad request' })
      }
      const job = await rpc('bp_react_job', { p_code: code, p_follower_id: followerId, p_reading_id: readingId })
      return reply(200, await sendToAll(job?.subs || [], job?.subs?.length ? reactedMessage(job) : null, req))
    }

    if (body?.action === 'followed') {
      const { code, follower } = body
      if (typeof code !== 'string' || code.length > 40 || (follower != null && typeof follower !== 'string')) {
        return reply(400, { error: 'bad request' })
      }
      const job = await rpc('bp_follow_job', { p_code: code })
      const subs = job?.subs || []
      if (!subs.length) return reply(200, { sent: 0, failed: 0 })
      const keys = await loadKeys()
      const origin = req.headers.get('origin') || ''
      const subject = /^https:\/\//.test(origin) ? origin : 'mailto:bp-diary@users.noreply.github.com'
      const msg = followedMessage(follower)
      let sent = 0
      let failed = 0
      const gone = new Set()
      await Promise.all(subs.map(async (sub) => {
        try {
          const res = await sendPush(sub, msg, keys, subject)
          if (res.ok) sent++
          else failed++
          if (res.gone) gone.add(sub.endpoint)
        } catch {
          failed++
        }
      }))
      if (gone.size) await rpc('bp_push_drop', { p_endpoints: [...gone] }).catch(() => {})
      return reply(200, { sent, failed })
    }

    return reply(400, { error: 'unknown action' })
  } catch (e) {
    return reply(e.code === '42501' ? 403 : 500, { error: e.code === '42501' ? 'not allowed' : 'server error' })
  }
}

if (typeof Deno !== 'undefined') Deno.serve(handle)

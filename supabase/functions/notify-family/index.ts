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
//   POST ?cuff=<owner key>  { sys, dia, pulse? }         → plain-text result   (cuff readings
//        from the iPhone Shortcut; each field is "value|ISO date" lines, see parseSamples)
//   { action: 'scan', code, ownerKey, image }          → { ok, fields, unreadable, isLabel }
//   { action: 'scan', deviceKey, image }               → same, for a phone without family sharing (20 a day)
//        (reads a pill bottle photo; needs the ANTHROPIC_API_KEY secret, 40 scans a day)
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

// ----------------------------------------------------- two readings ----
// Mom takes two readings a minute apart (AHA). The first reading's family alert is held for up to
// HOLD_MINUTES; when the second arrives, family get ONE alert with the average. Skip (in the app)
// or the end of the wait sends the single reading. Very high readings are never held.
export const HOLD_MINUTES = 5
const CHECK_GAP = 10 * 60000
const severe = (r) => category(r.systolic, r.diastolic) === 'Severe'
const validAvg = (a) => a && Number.isInteger(a.n) && a.n >= 2 && a.n <= 5 &&
  Number.isInteger(a.sys) && a.sys >= 40 && a.sys <= 300 && Number.isInteger(a.dia) && a.dia >= 20 && a.dia <= 200
const validIds = (ids) => Array.isArray(ids) && ids.length <= 5 && ids.every((x) => typeof x === 'string' && x.length <= 64)

/** One alert for a check of two or more readings: the average, then each reading. */
export function averageMessage(name, group) {
  const who = (name || '').trim().slice(0, 40) || 'Your family member'
  const last = group[group.length - 1]
  const session = last.session === 'evening' ? 'evening' : 'morning'
  const icon = session === 'evening' ? '🌙' : '☀️'
  const n = group.length
  const sys = Math.round(group.reduce((a, g) => a + g.systolic, 0) / n)
  const dia = Math.round(group.reduce((a, g) => a + g.diastolic, 0) / n)
  const cat = category(sys, dia)
  const warn = cat === 'Severe' || group.some(severe) ? ` Please check in with ${who}.` : ''
  return { type: 'family', tag: `bp-${last.id}`, title: `${icon} ${who}'s ${session} reading: average of ${n}`,
    body: `${sys}/${dia} (${cat}). Readings: ${group.map((g) => `${g.systolic}/${g.diastolic}`).join(', ')}.${warn}` }
}

/** Readings in the same session within 10 minutes of each other, ending with `r` (from `pool`). */
export function checkEndingAt(r, pool) {
  const t = (x) => new Date(x.taken_at).getTime()
  const sorted = [...pool].filter((x) => x.session === r.session && t(x) <= t(r)).sort((a, b) => t(a) - t(b))
  const group = [r]
  let cur = t(r)
  for (let i = sorted.length - 1; i >= 0; i--) {
    const x = sorted[i]
    if (group.some((g) => g.id === x.id)) continue
    if (cur - t(x) > CHECK_GAP) break
    group.unshift(x)
    cur = t(x)
  }
  return group
}

/**
 * What to do with newly arrived readings: `now` = messages to send right away, `hold` = reading ids
 * whose alert waits, `release` = held ids to drop because their check's average alert is going out.
 */
export function planAlerts(name, fresh, pool) {
  const plan = { now: [], hold: [], release: [] }
  const covered = new Set()
  for (const r of [...fresh].reverse()) {
    if (covered.has(r.id)) continue
    const group = checkEndingAt(r, [...pool, ...fresh])
    group.forEach((g) => covered.add(g.id))
    if (group.length > 1) {
      plan.now.unshift(averageMessage(name, group))
      plan.release.push(...group.slice(0, -1).map((g) => g.id))
    } else if (severe(r)) {
      plan.now.unshift(message(name, r, 'new'))
    } else {
      plan.hold.push(r.id)
    }
  }
  return plan
}

export function heldMessage(name, r) {
  return message(name, r, 'new') // a single reading whose wait ended or that she skipped the second for
}

export function twoReadingsNotice(name) {
  const who = (name || '').trim().slice(0, 40) || 'Your family member'
  return { type: 'family', tag: 'bp-two-readings',
    title: `💙 ${who} now takes 2 readings`,
    body: `${who} takes two readings a minute apart, as the American Heart Association suggests. You'll get one update with the average, usually within 5 minutes. Very high readings still come right away.` }
}

/** Hold, release and send according to a plan. If holding isn't set up yet, send right away. */
async function carryOut(plan, { ownerKey, name, subs, byId }, req) {
  const now = [...plan.now]
  if (plan.release.length) await rpc('bp_alert_release', { p_owner_key: ownerKey, p_ids: plan.release.slice(0, 5) }).catch(() => null)
  if (plan.hold.length) {
    try {
      await rpc('bp_alert_hold', { p_owner_key: ownerKey, p_ids: plan.hold.slice(0, 5), p_minutes: HOLD_MINUTES })
    } catch {
      plan.hold.forEach((id) => byId(id) && now.push(heldMessage(name, byId(id))))
    }
  }
  await Promise.all(now.map((m) => sendToAll(subs, m, req).catch(() => null)))
  return now.length
}

/** Send every alert whose wait is over (every minute from Supabase Cron, and opportunistically). */
async function flushDue(req) {
  const fams = await rpc('bp_alert_due', {})
  let sent = 0
  for (const f of Array.isArray(fams) ? fams : []) {
    for (const r of f.readings || []) {
      await sendToAll(f.subs || [], heldMessage(f.name, r), req).catch(() => null)
      sent++
    }
  }
  return sent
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
  if (job.emoji === 'meh') {
    return { type: 'family', tag: `bp-react-${who}`, title: `🧐 ${who} thinks your ${session} reading could be better${nums}`,
      body: 'They reacted with 🧐.' }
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


// ------------------------------------------------------ cuff import ----
// The Shortcut sends Apple Health samples as text, one per line: "128|2026-12-04T09:15:02-06:00".
// Systolic and diastolic halves of one reading share the same time, so they're matched on it.
const ISO = /(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,]\d+)?\s*(Z|[+-]\d{2}:?\d{2})/i

/** Local wall-clock parts of `ms` in time zone `tz` (only needed if a date came without an offset). */
function wallClock(ms, tz, detailed = false) {
  let p
  try {
    p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  } catch {
    const d = new Date(ms).toISOString()
    p = { year: d.slice(0, 4), month: d.slice(5, 7), day: d.slice(8, 10), hour: d.slice(11, 13), minute: d.slice(14, 16), second: d.slice(17, 19) }
  }
  if (detailed) return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second }
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 }
}

// iPhone's default date style, in case the ISO 8601 setting was skipped: "Dec 4, 2026 at 9:15 AM".
const US_DATE = /([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})(?:,|\s+at)?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?[\s  ]*([AaPp])\.?[Mm]\.?/
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Milliseconds for a wall-clock time in time zone `tz`. */
function fromWallClock(y, mo, d, h, mi, sec, tz) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, sec)
  let ms = guess
  for (let i = 0; i < 3; i++) {
    const w = wallClock(ms, tz, true)
    const diff = Date.UTC(y, mo - 1, d, h, mi, sec) - Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s)
    if (!diff) break
    ms += diff
  }
  return ms
}

export function parseSamples(input, tz = 'America/Chicago') {
  const lines = Array.isArray(input) ? input.map(String) : String(input ?? '').split(/[\r\n]+/)
  const out = []
  let unreadable = 0
  for (const line of lines.slice(0, 400)) {
    if (!line.trim()) continue
    let ms
    let local
    let match
    const m = ISO.exec(line)
    if (m) {
      match = m[0]
      const [, y, mo, d, h, mi, sec = '0', off] = m
      let offMin = 0
      if (off.toUpperCase() !== 'Z') {
        const o = off.replace(':', '')
        offMin = (o[0] === '-' ? -1 : 1) * (Number(o.slice(1, 3)) * 60 + Number(o.slice(3, 5)))
      }
      ms = Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec) - offMin * 60000
      local = off.toUpperCase() === 'Z' ? wallClock(ms, tz) : { day: `${y}-${mo}-${d}`, hour: Number(h) }
    } else {
      const u = US_DATE.exec(line)
      const month = u ? MONTHS.indexOf(u[1].slice(0, 3).toLowerCase()) + 1 : 0
      if (!u || !month) { unreadable++; continue }
      match = u[0]
      let h = Number(u[4]) % 12
      if (/p/i.test(u[7])) h += 12
      ms = fromWallClock(+u[3], month, +u[2], h, +u[5], +(u[6] || 0), tz)
      local = wallClock(ms, tz)
    }
    const num = /(\d{2,3}(?:\.\d+)?)/.exec(line.replace(match, ' '))
    if (!num) { unreadable++; continue }
    out.push({ value: Math.round(Number(num[1])), ms, day: local.day, hour: local.hour })
  }
  out.unreadable = unreadable
  return out
}

/** Pairs systolic + diastolic (+ pulse) samples into BP Diary readings. */
export function pairReadings(sysIn, diaIn, pulseIn, now = Date.now(), tz) {
  const sys = parseSamples(sysIn, tz)
  const dia = parseSamples(diaIn, tz)
  const pulse = parseSamples(pulseIn, tz)
  const rows = []
  const seen = new Set()
  for (const s of sys.sort((a, b) => a.ms - b.ms)) {
    const d = dia.find((x) => Math.abs(x.ms - s.ms) <= 2000)
    if (!d) continue
    if (s.ms > now + 10 * 60000 || s.ms < now - 14 * 86400000) continue
    if (s.value < 40 || s.value > 300 || d.value < 20 || d.value > 200 || d.value >= s.value) continue
    const id = `hk-${Math.round(s.ms / 1000)}`
    if (seen.has(id)) continue
    seen.add(id)
    let p = null
    for (const x of pulse) {
      const gap = Math.abs(x.ms - s.ms)
      if (gap <= 120000 && x.value >= 25 && x.value <= 250 && (!p || gap < Math.abs(p.ms - s.ms))) p = x
    }
    rows.push({
      id, taken_at: new Date(s.ms).toISOString(), day: s.day, session: s.hour < 15 ? 'morning' : 'evening',
      systolic: s.value, diastolic: d.value, pulse: p ? p.value : null,
    })
  }
  return { rows: rows.slice(-60), found: { sys: sys.length, dia: dia.length, pulse: pulse.length, unreadable: sys.unreadable + dia.unreadable } }
}

export function cuffOwnerMessage(added) {
  const last = added[added.length - 1]
  const cat = category(last.systolic, last.diastolic)
  const more = added.length > 1 ? ` (and ${added.length - 1} more)` : ''
  return {
    type: 'family', tag: 'bp-cuff',
    title: `🩺 Cuff reading saved: ${last.systolic}/${last.diastolic}${more}`,
    body: `${cat}. It’s in your BP Diary${last.pulse ? ` with pulse ${last.pulse}` : ''}.`,
  }
}

const text = (status, msg) =>
  new Response(msg, { status, headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' } })

async function handleImport(req, body, cuffKey) {
  const key = String(cuffKey || '').trim()
  if (!/^[A-Za-z0-9]{24,80}$/.test(key)) {
    return text(403, 'BP Diary: this cuff link isn’t right. In BP Diary go to Me → Blood pressure cuff, tap Copy cuff link, and paste it again.')
  }
  const tz = typeof body?.tz === 'string' && body.tz.length < 60 ? body.tz : 'America/Chicago'
  const { rows, found } = pairReadings(body?.sys, body?.dia, body?.pulse, Date.now(), tz)
  if (!found.sys || !found.dia) {
    return text(200, found.unreadable
      ? 'BP Diary couldn’t read the times. In both Text steps, tap Start Date and set Date Format to ISO 8601 with time included.'
      : found.sys + found.dia === 0
      ? 'BP Diary: no cuff readings from the last few days were sent. Take a reading, open Omron Connect so it saves to Apple Health, then try again.'
      : 'BP Diary only got half of each reading. Check the Diastolic steps match the Systolic ones.')
  }
  let job
  try {
    job = await rpc('bp_import', { p_owner_key: key, p_rows: rows })
  } catch (e) {
    if (e.code === '42501') {
      return text(403, 'BP Diary: this cuff link doesn’t work anymore (family sharing may have been turned off). In BP Diary go to Me → Blood pressure cuff and copy the link again.')
    }
    throw e
  }
  const added = job?.added || []
  if (!added.length) return text(200, 'BP Diary is up to date. No new cuff readings.')
  // Family phones hear about the newest few, like a typed reading; her phone gets a "saved" note.
  // Family alerts: the first reading of a check waits up to 5 minutes for the second (one alert
  // with the average). Very high readings go right away.
  const recent = added.filter((r) => Date.now() - new Date(r.taken_at).getTime() < 12 * 3600000).slice(-3)
  const all = [...rows, ...added]
  const plan = planAlerts(job.name, recent, rows)
  await Promise.all([
    carryOut(plan, { ownerKey: key, name: job.name, subs: job.followers || [], byId: (id) => all.find((r) => r.id === id) }, req),
    sendToAll(job.owners || [], cuffOwnerMessage(added), req).catch(() => null),
  ])
  await flushDue(req).catch(() => null)
  const last = added[added.length - 1]
  return text(200, added.length === 1
    ? `Sent to BP Diary: ${last.systolic}/${last.diastolic}${last.pulse ? `, pulse ${last.pulse}` : ''}.`
    : `Sent ${added.length} new readings to BP Diary. Latest: ${last.systolic}/${last.diastolic}.`)
}

// ------------------------------------------------- pill bottle scanner ----
export const SCAN_FIELDS = ['name', 'strength', 'directions', 'prescriber', 'pharmacy', 'pharmacyPhone', 'rx', 'refills']
const SCAN_LIMITS = { name: 80, strength: 40, directions: 200, prescriber: 60, pharmacy: 60, pharmacyPhone: 30, rx: 30, refills: 60 }

const SCAN_TOOL = {
  name: 'record_label',
  description: 'Record what is printed on the prescription label in the photo.',
  input_schema: {
    type: 'object',
    properties: {
      isLabel: { type: 'boolean', description: 'true if the photo shows a medicine or prescription label' },
      name: { type: 'string', description: 'Medicine name as printed, e.g. "Lisinopril" or "Amlodipine Besylate". Empty if not readable.' },
      strength: { type: 'string', description: 'Strength as printed, e.g. "10 mg". Empty if not readable.' },
      directions: { type: 'string', description: 'Directions as printed, e.g. "Take 1 tablet by mouth once daily". Empty if not readable.' },
      prescriber: { type: 'string', description: 'Prescribing doctor as printed, e.g. "Dr. Jane Patel". Empty if not readable.' },
      pharmacy: { type: 'string', description: 'Pharmacy name. Empty if not readable.' },
      pharmacyPhone: { type: 'string', description: 'Pharmacy phone number. Empty if not readable.' },
      rx: { type: 'string', description: 'Prescription (Rx) number. Empty if not readable.' },
      refills: { type: 'string', description: 'Refills as printed, e.g. "2 refills before 03/01/2027". Empty if not readable.' },
      unreadable: {
        type: 'array',
        items: { type: 'string', enum: SCAN_FIELDS },
        description: 'Fields that appear on the label but could not be read with confidence (blurry, cut off, glare, curved away).',
      },
    },
    required: ['isLabel', 'unreadable'],
  },
}

const SCAN_PROMPT =
  'This is a photo of a prescription pill bottle, taken by an older adult for her medication list. ' +
  'Copy what is printed on the label into record_label. Copy text exactly as printed. Never guess, never fill ' +
  'anything in from your own knowledge of medicines, and never correct spelling: if a field is blurry, cut off, ' +
  'covered by glare or curved out of view, leave it empty and list it in unreadable. A wrong value is worse ' +
  'than an empty one, because she will type in anything that is missing.'

/** Keeps only the known fields, as short plain text. */
export function cleanScan(input) {
  const fields = {}
  for (const k of SCAN_FIELDS) {
    let v = String(input?.[k] ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim()
    if (k === 'pharmacyPhone') v = v.replace(/[^0-9+()., #*xX-]/g, '').replace(/[\s.,xX-]+$/, '').trim()
    fields[k] = v.slice(0, SCAN_LIMITS[k])
  }
  const unreadable = Array.isArray(input?.unreadable) ? [...new Set(input.unreadable.filter((k) => SCAN_FIELDS.includes(k)))] : []
  return { fields, unreadable, isLabel: input?.isLabel !== false }
}

async function handleScan(body) {
  const { code, ownerKey, deviceKey, image } = body
  // With family sharing: the family code + owner key. Without: this phone's own scan key.
  const family = typeof code === 'string' && typeof ownerKey === 'string'
  const device = !family && typeof deviceKey === 'string' && deviceKey.length >= 20 && deviceKey.length <= 80
  if ((!family && !device) || (family && (code.length > 40 || ownerKey.length > 80)) ||
      typeof image !== 'string' || image.length < 100 || image.length > 4_000_000 || !/^[A-Za-z0-9+/]+=*$/.test(image)) {
    return reply(400, { error: 'bad request' })
  }
  const apiKey = (Deno.env.get('ANTHROPIC_API_KEY') || '').trim()
  if (!apiKey) return reply(503, { error: 'not_configured' })
  const gate = family
    ? await rpc('bp_scan_job', { p_code: code, p_owner_key: ownerKey })
    : await rpc('bp_scan_device', { p_device_key: deviceKey })
  if (gate === 'not_allowed') return reply(403, { error: 'not_allowed' })
  if (gate === 'limit') return reply(429, { error: 'limit' })
  if (gate === 'busy') return reply(429, { error: 'busy' })
  if (gate !== 'ok') return reply(500, { error: 'failed' })

  const mediaType = image.startsWith('iVBOR') ? 'image/png' : image.startsWith('UklGR') ? 'image/webp' : 'image/jpeg'
  let res
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('SCAN_MODEL') || 'claude-sonnet-5-5',
        max_tokens: 1024,
        tools: [SCAN_TOOL],
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
            { type: 'text', text: SCAN_PROMPT },
          ],
        }],
      }),
      signal: AbortSignal.timeout(45_000),
    })
  } catch (e) {
    console.error('label reader unreachable', String(e?.name || ''), String(e?.message || e).slice(0, 200))
    return reply(502, { error: 'failed' })
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    console.error('label reader error', res.status, data?.error?.type, data?.error?.message)
    return reply(502, { error: 'failed' })
  }
  const use = Array.isArray(data?.content) ? data.content.find((c) => c.type === 'tool_use' && c.name === 'record_label') : null
  if (!use) {
    console.error('label reader gave no answer', data?.stop_reason)
    return reply(502, { error: 'failed' })
  }
  return reply(200, { ok: true, ...cleanScan(use.input) })
}

// ------------------------------------------------------------- server ----
const reply = (status, data) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

export async function handle(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (req.method !== 'POST') return reply(405, { error: 'POST only' })
  const cuffKey = new URL(req.url).searchParams.get('cuff')
  let body
  try { body = await req.json() } catch {
    if (cuffKey) return text(400, 'BP Diary: the Shortcut didn’t send its readings. In “Get Contents of URL”, set Request Body to JSON.')
    return reply(400, { error: 'bad request' })
  }

  try {
    if (cuffKey || body?.action === 'import') {
      return await handleImport(req, body, cuffKey || body?.cuff)
    }

    if (body?.action === 'scan') {
      return await handleScan(body)
    }

    if (body?.action === 'key') {
      const keys = await loadKeys()
      return reply(200, { publicKey: keys.public_key })
    }

    if (body?.action === 'notify') {
      const { code, ownerKey } = body
      const events = Array.isArray(body.events) ? body.events.slice(0, 5) : []
      if (typeof code !== 'string' || typeof ownerKey !== 'string' || code.length > 40 || ownerKey.length > 80 ||
          !events.every((e) => e && typeof e.id === 'string' && e.id.length <= 64 && (e.kind === 'new' || e.kind === 'edit') &&
            (e.prev === undefined || validIds(e.prev)))) {
        return reply(400, { error: 'bad request' })
      }
      const ids = [...new Set(events.flatMap((e) => [...(e.prev || []), e.id]))].slice(0, 5)
      const job = await rpc('bp_push_job', { p_code: code, p_owner_key: ownerKey, p_ids: ids })
      const subs = job?.subs || []
      if (!subs.length || !job.readings?.length) return reply(200, { sent: 0 })
      const byId = (id) => job.readings.find((r) => r.id === id)
      const plan = { now: [], hold: [], release: [] }
      for (const e of events) {
        const r = byId(e.id)
        if (!r) continue
        if (e.kind === 'edit') {
          plan.now.push(message(job.name, r, 'edit'))
        } else if (validAvg(e.avg) && e.prev?.length) {
          // Second reading of a check: one alert with the average; drop the held first one.
          const group = [...e.prev.map(byId).filter(Boolean), r]
          plan.now.push(group.length > 1 ? averageMessage(job.name, group) : message(job.name, r, 'new'))
          plan.release.push(...e.prev)
        } else if (e.hold === false || severe(r)) {
          plan.now.push(message(job.name, r, 'new'))
        } else {
          plan.hold.push(r.id)
        }
      }
      const sent = await carryOut(plan, { ownerKey, name: job.name, subs, byId }, req)
      await flushDue(req).catch(() => null)
      return reply(200, { sent, held: plan.hold.length })
    }

    // She tapped Skip: send the held alert for this reading now.
    if (body?.action === 'release') {
      const { code, ownerKey, ids } = body
      if (typeof code !== 'string' || typeof ownerKey !== 'string' || ownerKey.length > 80 || !validIds(ids)) {
        return reply(400, { error: 'bad request' })
      }
      const job = await rpc('bp_alert_release', { p_owner_key: ownerKey, p_ids: ids })
      let sent = 0
      for (const r of job?.readings || []) {
        await sendToAll(job.subs || [], heldMessage(job.name, r), req).catch(() => null)
        sent++
      }
      return reply(200, { ok: true, sent })
    }

    // Every minute from Supabase Cron. Only sends alerts whose wait is already over, so it needs no key.
    if (body?.action === 'flush') {
      return reply(200, { ok: true, sent: await flushDue(req) })
    }

    // Once, from Mom's phone after the update: tell family how alerts work now.
    if (body?.action === 'announce') {
      const { ownerKey } = body
      if (typeof ownerKey !== 'string' || ownerKey.length > 80) return reply(400, { error: 'bad request' })
      const job = await rpc('bp_family_subs', { p_owner_key: ownerKey })
      await sendToAll(job?.subs || [], twoReadingsNotice(job?.name), req)
      return reply(200, { ok: true })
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
    if (cuffKey) return text(500, 'BP Diary’s server had a problem. It will try again next time.')
    return reply(e.code === '42501' ? 403 : 500, { error: e.code === '42501' ? 'not allowed' : 'server error' })
  }
}

if (typeof Deno !== 'undefined') Deno.serve(handle)

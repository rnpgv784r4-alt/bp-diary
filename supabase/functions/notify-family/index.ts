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
//   { action: 'reacted', code, followerId, readingId, note?, day? }  → { sent, failed, note, tips }   (to the owner)
//   POST ?cuff=<owner key>  { sys, dia, pulse? }         → plain-text result   (cuff readings
//        from the iPhone Shortcut; each field is "value|ISO date" lines, see parseSamples)
//   { action: 'scan', code, ownerKey, image }          → { ok, fields, unreadable, isLabel }
//   { action: 'scan', deviceKey, image }               → same, for a phone without family sharing (20 a day)
//        (reads a pill bottle photo; needs the ANTHROPIC_API_KEY secret, 40 scans a day)
//   { action: 'photo_ai', code+ownerKey | code (family member) | deviceKey, title, ingredients } → { ok, photo: { src } }  (OpenAI picture,
//        saved once in Storage bucket recipe-photos; needs the OPENAI_API_KEY secret)
//   { action: 'credits_daily' }                          → morning AI-credits notice (Supabase Cron, from 7 AM Chicago)
//   { action: 'credits_test', key }                      → the same notice now, to the credits devices
//   { action: 'missed' }                                 → "hasn't taken the morning / evening reading yet" to family devices
//        (Supabase Cron; only sends from 10 AM and from 9 PM Chicago time, once per family, day and reading)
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

// ---- weekly report: generated from src/lib by guard/sync_weekly.py, do not edit by hand ----
const WEEKLY = (() => {
// from src/lib/dates.js
const pad = (n) => String(n).padStart(2, '0')

/** Local calendar day, e.g. "2026-12-02". */
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const keyToDate = (k) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const addDays = (d, n) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

const fmtLongDate = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
const fmtShortDate = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
const fmtDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const fmtTime = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/** Today at the given "HH:MM". */
const timeToday = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date()
  d.setHours(h, m, 0, 0)
  return d
}

/** "20:00" -> "8:00 PM" */
const fmtClock = (hhmm) => fmtTime(timeToday(hhmm))

/** "just now", "5 min ago", "2 hr ago", "Dec 1" */
function fmtAgo(ts, now = Date.now()) {
  if (!ts) return ''
  const m = Math.round((now - ts) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hr ago`
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** "Wednesday, Dec 2, 2026" */
const fmtFullDate = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })
/** "Tue, Dec 1" */
const fmtDayShort = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
/** "Nov 26" */
const fmtMonthDay = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }

// from src/lib/checks.js
/**
 * A "check" is one sitting: the readings taken in the same morning or evening session within
 * a few minutes of each other. The American Heart Association suggests two readings one minute
 * apart, averaged. Grouping is worked out from the times, so nothing extra is stored and it works
 * for typed readings and cuff readings alike.
 */
const CHECK_GAP_MS = 10 * 60 * 1000

const mean = (list, f) => Math.round(list.reduce((a, r) => a + r[f], 0) / list.length)

function groupChecks(readings) {
  const sorted = [...(readings || [])].filter((r) => r && r.ts).sort((a, b) => a.ts.localeCompare(b.ts))
  const groups = []
  for (const r of sorted) {
    const g = groups[groups.length - 1]
    const prev = g?.[g.length - 1]
    if (prev && prev.date === r.date && prev.session === r.session && Date.parse(r.ts) - Date.parse(prev.ts) <= CHECK_GAP_MS) g.push(r)
    else groups.push([r])
  }
  return groups.map((list) => {
    const pulses = list.filter((r) => r.pulse)
    return {
      readings: list,
      date: list[0].date,
      session: list[0].session,
      ts: list[list.length - 1].ts,
      sys: mean(list, 'sys'),
      dia: mean(list, 'dia'),
      pulse: pulses.length ? mean(pulses, 'pulse') : null,
    }
  })
}

/** The check a reading belongs to. */
function checkOf(readings, reading) {
  if (!reading) return null
  return groupChecks(readings).find((c) => c.readings.some((r) => r.id === reading.id)) || null
}

/** Average across checks, so two readings taken one minute apart count once. */
function checkAvg(readings, field) {
  const checks = groupChecks(readings)
  return checks.length ? mean(checks, field) : null
}

// from src/lib/periods.js
/**
 * Morning and evening averages for the History screen (Dec 13, 2026).
 *
 * Which period a reading belongs to:
 *  1. Its own Morning/Evening choice. Every saved reading has one: the reading form sets it (a new reading defaults
 *     to Evening from 3 PM on), cuff readings are filed by the same 3 PM rule, and it can be corrected any time by
 *     editing the reading and tapping Morning or Evening. Family sync only accepts readings that have it.
 *  2. Only if a reading somehow has neither (an old or damaged record): its LOCAL clock time on the phone viewing it,
 *     before 3:00 PM = morning, from 3:00 PM on = evening. This is worked out for display only; the record itself is
 *     never changed.
 *
 * Averages count each check once (two readings a minute apart = one check, as everywhere else in the app), skip
 * readings without valid numbers, and are null (never 0) when a period has no readings.
 */

const EVENING_FROM_HOUR = 15 // 3:00 PM local time

const valid = (r) => r && Number.isFinite(r.sys) && Number.isFinite(r.dia) && r.sys > 0 && r.dia > 0

/** 'morning' or 'evening' for one reading (see the rules above); null if it can't be placed at all. */
function periodOf(r) {
  if (r?.session === 'morning' || r?.session === 'evening') return r.session
  const t = Date.parse(r?.ts)
  if (!Number.isFinite(t)) return null
  return new Date(t).getHours() < EVENING_FROM_HOUR ? 'morning' : 'evening'
}

/** The readings of one period ('all', 'morning' or 'evening'), valid numbers only, in their original order. */
function readingsIn(list, period) {
  return (list || []).filter((r) => valid(r) && (period === 'all' || periodOf(r) === period))
}

/** { n, sys, dia } for one period. n = readings counted; sys/dia = null when there are none. */
function periodStats(list, period) {
  const rs = readingsIn(list, period)
  return { n: rs.length, sys: rs.length ? checkAvg(rs, 'sys') : null, dia: rs.length ? checkAvg(rs, 'dia') : null }
}

// from src/lib/weekly.js
/**
 * The Sunday weekly report (Lee, Dec 13, 2026): facts from the past week only, for her and everyone who follows her.
 *
 * - The week is the last full Sunday–Saturday before the day it is shown (on Sunday Dec 13: Dec 6–12), in local time.
 * - Averages count each check once (as everywhere in the app); morning/evening use lib/periods.js.
 * - "Checks done" = how many of the 14 morning/evening slots have at least one reading.
 * - It says whether to call her doctor (see assess() below) and why, from fixed, sourced rules. It never diagnoses
 *   or tells anyone to change a medicine.
 */


/** { from, to, key } of the last full Sunday–Saturday week before `now` (key = the Sunday it starts, YYYY-MM-DD). */
function lastWeek(now = new Date()) {
  const today = startOfDay(now)
  const to = addDays(today, -(today.getDay() === 0 ? 1 : today.getDay() + 1)) // the Saturday before today
  const from = addDays(to, -6)
  return { from, to, key: dayKey(from) }
}

const inWeek = (list, from, to) => {
  const a = dayKey(from), b = dayKey(to)
  return readingsIn(list, 'all').filter((r) => r.date >= a && r.date <= b)
}
const avg = (list) => (list.length ? { sys: checkAvg(list, 'sys'), dia: checkAvg(list, 'dia') } : null)
const ownTarget = (t) => (t && Number.isFinite(t.sys) && Number.isFinite(t.dia) && !(t.sys === 120 && t.dia === 80) ? t : null)

/** Everything the weekly card and the Sunday notification show. null when the week has no readings. */
/** `target`: her own target from Me, when it was changed from the 120/80 default (her doctor's goal); else the AHA line. */
function weeklyReport(readings, now = new Date(), target = null) {
  const { from, to, key } = lastWeek(now)
  const list = inWeek(readings, from, to)
  if (!list.length) return null
  const before = avg(inWeek(readings, addDays(from, -7), addDays(to, -7)))
  const week = avg(list)
  const am = periodStats(list, 'morning'), pm = periodStats(list, 'evening')
  const checks = groupChecks(list)
  const hi = [...checks].sort((x, y) => y.sys - x.sys || y.dia - x.dia)[0]
  const lo = [...checks].sort((x, y) => x.sys - y.sys || x.dia - y.dia)[0]
  const slots = new Set(list.map((r) => `${r.date}|${readingsIn([r], 'morning').length ? 'm' : 'e'}`))
  const change = before ? { sys: week.sys - before.sys, dia: week.dia - before.dia } : null

  const advice = assess({ week, am, pm, checks, change, list, slotsDone: slots.size, own: ownTarget(target) })
  return {
    key, from, to, label: `${fmtMonthDay(from)} – ${fmtMonthDay(to)}`,
    week, before, change, am, pm,
    highest: { ...hi, day: keyToDate(hi.date) }, lowest: { ...lo, day: keyToDate(lo.date) },
    slotsDone: slots.size, slotsTotal: 14, readings: list.length, advice, notes: advice.reasons,
  }
}

/*
 * Should she call her doctor? (Lee, Dec 13) Fixed rules, so the same numbers always give the same advice and every
 * verdict says why. Sources: American Heart Association blood pressure categories (Stage 1 130–139 or 80–89, Stage 2
 * 140+/90+, severe 180+/120+), below 90/60 counted as low, and her own target when she has set one. It names what to
 * ask her doctor; it never names a cause or a medicine change.
 */
const LEVELS = {
  today: { rank: 3, headline: 'Call her doctor today' },
  week: { rank: 2, headline: 'Call her doctor this week' },
  visit: { rank: 1, headline: 'Share at her next visit' },
  ok: { rank: 0, headline: 'No call needed this week' },
}
const bp = (x) => `${x.sys}/${x.dia}`
function assess({ week, am, pm, checks, change, list, slotsDone, own }) {
  let level = 'ok'
  const reasons = [], questions = []
  const raise = (l) => { if (LEVELS[l].rank > LEVELS[level].rank) level = l }
  const stage2 = (x) => x.sys >= 140 || x.dia >= 90
  const stage1 = (x) => x.sys >= 130 || x.dia >= 80

  const severe = checks.filter((c) => c.sys >= 180 || c.dia >= 120)
  if (severe.length) { raise('today'); reasons.push(`${severe.length} ${severe.length === 1 ? 'check was' : 'checks were'} 180/120 or higher (severe range).`) }

  const periods = [['Weekly', week], ['Morning', am.n ? am : null], ['Evening', pm.n ? pm : null]].filter(([, x]) => x)
  const s2 = periods.filter(([, x]) => stage2(x))
  if (s2.length) {
    raise('week')
    reasons.push(`${s2.map(([l, x]) => `${l} average ${bp(x)}`).join(', ')}: in the Stage 2 high range (140/90 or higher).`)
  } else {
    const s1 = periods.filter(([, x]) => stage1(x))
    if (s1.length) { raise('visit'); reasons.push(`${s1.map(([l, x]) => `${l} average ${bp(x)}`).join(', ')}: in the Stage 1 high range (130/80 or higher).`) }
  }
  if (own) {
    const over = periods.filter(([, x]) => x.sys > own.sys || x.dia > own.dia)
    if (over.length) { raise(over.some(([, x]) => x.sys >= own.sys + 10 || x.dia >= own.dia + 10) ? 'week' : 'visit'); reasons.push(`Above her target of ${own.sys}/${own.dia}.`) }
  }
  if (change && change.sys >= 10 && stage1(week)) { raise('week'); reasons.push(`Up ${change.sys}/${change.dia} from the week before.`); questions.push('Ask whether her plan should change, since her average went up this week.') }
  else if (change && change.sys >= 5) reasons.push(`Up ${change.sys}/${change.dia} from the week before.`)

  const lows = checks.filter((c) => c.sys < 90 || c.dia < 60)
  const dizzyLow = lows.some((c) => c.readings.some((r) => (r.tags || []).includes('dizzy')))
  if (lows.length >= 2 || dizzyLow) { raise('week'); reasons.push(`${lows.length} ${lows.length === 1 ? 'check was' : 'checks were'} below 90/60${dizzyLow ? ', and she felt dizzy' : ''}.`) }
  else if (lows.length) reasons.push('1 check was below 90/60.')
  if (lows.length) questions.push('Ask whether her low readings could make her dizzy or unsteady.')

  const dizzy = list.filter((r) => (r.tags || []).includes('dizzy')).length
  if (dizzy && !dizzyLow) reasons.push(`She marked "Felt dizzy" ${dizzy === 1 ? 'once' : `${dizzy} times`}.`)

  if (am.n && pm.n && am.sys - pm.sys >= 10) {
    raise('visit')
    reasons.push(`Mornings averaged ${am.sys - pm.sys} higher than evenings.`)
    questions.push('Ask whether her medicine schedule covers the morning hours, and whether a 24-hour blood pressure monitor would help.')
  }
  if (slotsDone < 8) { raise('visit'); reasons.push(`Only ${slotsDone} of 14 checks were done, so the picture is incomplete.`) }
  if (level === 'ok') reasons.push('Her averages were under 130/80 and no check was very high or low.')
  if (level !== 'ok') questions.push('Bring this week\'s numbers or the doctor report from the Doctor tab.')
  return { level, headline: LEVELS[level].headline, reasons, questions }
}

/** "4/2 higher than the week before", "about the same as the week before", or null with no earlier week. */
function changeText(change) {
  if (!change) return null
  const { sys, dia } = change
  if (Math.abs(sys) <= 2 && Math.abs(dia) <= 2) return 'About the same as the week before'
  if (sys >= 0 && dia >= 0) return `${sys}/${dia} higher than the week before`
  if (sys <= 0 && dia <= 0) return `${-sys}/${-dia} lower than the week before`
  return `${sys > 0 ? `Top ${sys} higher` : `Top ${-sys} lower`}, bottom ${dia > 0 ? `${dia} higher` : `${-dia} lower`} than the week before`
}

/** The Sunday notification: { title, body }, e.g. "Sheri's week: Call her doctor this week" / "Average 138/84 · mornings 145/87 · evenings 131/80". */
function weeklyPush(rep, name, self = false) {
  if (!rep) return null
  const head = self ? rep.advice.headline.replace('her doctor', 'your doctor').replace('her next', 'your next') : rep.advice.headline
  const parts = [`Average ${rep.week.sys}/${rep.week.dia}`]
  if (rep.am.n) parts.push(`mornings ${rep.am.sys}/${rep.am.dia}`)
  if (rep.pm.n) parts.push(`evenings ${rep.pm.sys}/${rep.pm.dia}`)
  return { title: `${self || !name ? 'Your week' : `${name}'s week`}: ${head}`, body: parts.join(' · ') }
}

return { weeklyReport, weeklyPush, lastWeek, dayKey, addDays }
})()
// ---- end of generated weekly report ----

// ------------------------------------------------------------ wording ----
const category = (s, d) =>
  s > 180 || d > 120 ? 'Severe' : s >= 140 || d >= 90 ? 'High: Stage 2' : s >= 130 || d >= 80 ? 'High: Stage 1'
    : s < 90 || d < 60 ? 'Low' : s >= 120 ? 'Elevated' : 'Normal'

// A low reading (her doctor, Dec 22, 2026): top number under 90 OR bottom number under 60. Either one alone counts,
// even when the other number puts the reading in a higher group (135/58). Family are told right away and asked to
// check in. Same rule as src/lib/lowReading.js (tests/low.test.mjs keeps both equal). Never for a very high reading.
export const lowReading = (s, d) => !(s > 180 || d > 120) && (s < 90 || d < 60)
export const lowNote = (s, d) => (s < 90 && d < 60 ? 'Both numbers are low' : s < 90 ? 'The top number is under 90' : 'The bottom number is under 60')

export function message(name, r, kind) {
  const who = (name || '').trim().slice(0, 40) || 'Your family member'
  const session = r.session === 'evening' ? 'evening' : 'morning'
  const cat = category(r.systolic, r.diastolic)
  const pulse = r.pulse ? ` · Pulse ${r.pulse}` : ''
  const icon = session === 'evening' ? '🌙' : '☀️'
  const severe = cat === 'Severe' ? ` Please check in with ${who}.`
    : lowReading(r.systolic, r.diastolic) ? ` ${lowNote(r.systolic, r.diastolic)}. Please check in with ${who}.` : ''
  return kind === 'edit'
    ? { type: 'family', tag: `bp-${r.id}`, title: `${icon} ${who} updated the ${session} reading`,
        body: `Now ${r.systolic}/${r.diastolic} (${cat})${pulse}.${severe}` }
    : { type: 'family', tag: `bp-${r.id}`, title: `${icon} ${who} logged the ${session} reading`,
        body: `${r.systolic}/${r.diastolic} (${cat})${pulse}.${severe}` }
}

// --------------------------------------------- take-when-high medicine ----
// Dec 16 (Lee): Mom's Hydralazine says "take 1 tablet daily when blood pressure is above 180". When a reading
// reaches a medicine's level, family phones are told right away, with the doctor's own directions; when she taps
// "I took it", they are told that too. The level is the one typed on the medicine, else the one in its directions
// (same rules as src/lib/meds.js levelFromDirections; tests/medlevel.test.mjs keeps them equal).
export function levelFromDirections(text) {
  const s = String(text || '').toLowerCase().replace(/\s+/g, ' ')
  if (!/(blood pressure|\bbp\b|top number|systolic|\bsbp\b)/.test(s)) return null
  const ok = (n) => n >= 100 && n <= 250
  const incl = s.match(/(?:at or above|at or over|at least|>=|\u2265)\s*(\d{3})\b/) ||
    s.match(/\b(\d{3})\s*(?:mm ?hg\s*)?(?:or|and)\s*(?:above|higher|more|over|greater|up)\b/)
  if (incl && ok(+incl[1])) return { level: +incl[1], said: +incl[1], strict: false }
  const strict = s.match(/(?:above|over|greater than|higher than|more than|exceeds|exceeding|>)\s*(\d{3})\b/)
  if (strict && ok(+strict[1])) return { level: +strict[1] + 1, said: +strict[1], strict: true }
  return null
}
export function medLevel(m) {
  const typed = Math.round(Number(m?.takeIfSys))
  if (typed >= 100 && typed <= 250) return { level: typed, said: typed, strict: false }
  return levelFromDirections(m?.directions)
}
const levelText = (lv) => (lv.strict ? `above ${lv.said}` : `${lv.level} or higher`)
const medName = (m) => [m?.name, m?.strength].filter(Boolean).join(' ').trim().slice(0, 60) || 'her medicine'

/** The medicine (highest level first) whose level this reading reaches, or null. */
export function medFor(meds, sys) {
  return (Array.isArray(meds) ? meds : [])
    .map((m) => ({ m, lv: medLevel(m) }))
    .filter(({ lv }) => lv && Number(sys) >= lv.level)
    .sort((a, b) => b.lv.level - a.lv.level)[0] || null
}

/** Family: a reading reached a take-when-high medicine's level. */
export function medAlertMessage(name, r, hit) {
  const who = (name || '').trim().slice(0, 40) || 'Your family member'
  const dir = String(hit.m.directions || '').trim().replace(/\s+/g, ' ').slice(0, 160)
  return { type: 'family', tag: `med-${r.id}`,
    title: `💊 ${who} needs to take ${medName(hit.m)}`,
    body: `Her reading is ${r.systolic}/${r.diastolic}, ${levelText(hit.lv)}.${dir ? ` Her directions: "${dir}"` : ''} Please check in with ${who}.` }
}

/** Her own device, for cuff readings (a typed reading already opens the medicine screen in the app). */
export function medOwnerMessage(r, hit) {
  const dir = String(hit.m.directions || '').trim().replace(/\s+/g, ' ').slice(0, 160)
  return { type: 'family', tag: `med-${r.id}`, url: './',
    title: `💊 Time to take your ${medName(hit.m)}`,
    body: `Your reading is ${r.systolic}/${r.diastolic}, ${levelText(hit.lv)}.${dir ? ` Your directions: "${dir}"` : ''} Open BP Diary and tap I took it.` }
}

/** Family alerts for the newest readings that reach a medicine's level (one per reading). */
export function medAlerts(name, readings, meds) {
  const out = []
  for (const r of readings || []) {
    const hit = medFor(meds, r.systolic)
    if (hit) out.push(medAlertMessage(name, r, hit))
  }
  return out.slice(0, 3)
}

/** Family: she tapped "I took it". */
export function tookMessage(name, med, at, r) {
  const who = (name || '').trim().slice(0, 40) || 'Your family member'
  const when = new Date(at)
  const time = isNaN(when) ? '' : new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }).format(when)
  const m = String(med || '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'her medicine'
  return { type: 'family', tag: `took-${r?.id || 'x'}`,
    title: `✅ ${who} took ${m}`,
    body: `${time ? `At ${time}` : 'Just now'}${r ? `, for a top number of ${r.systolic}` : ''}.` }
}

// ----------------------------------------------------- two readings ----
// Mom takes two readings a minute apart (AHA). The first reading's family alert is held for up to
// HOLD_MINUTES; when the second arrives, family get ONE alert with the average. Skip (in the app)
// or the end of the wait sends the single reading. Very high readings are never held.
export const HOLD_MINUTES = 5
const CHECK_GAP = 10 * 60000
const severe = (r) => category(r.systolic, r.diastolic) === 'Severe'
const low = (r) => lowReading(r.systolic, r.diastolic)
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
  const warn = cat === 'Severe' || group.some(severe) ? ` Please check in with ${who}.`
    : lowReading(sys, dia) ? ` ${lowNote(sys, dia)}. Please check in with ${who}.`
    : group.some(low) ? ` One reading was low. Please check in with ${who}.` : ''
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
    } else if (severe(r) || low(r)) {
      plan.now.unshift(message(name, r, 'new')) // very high or low: never held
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

/** Chicago wall-clock time as a Date whose UTC fields read like local time (the function runs in UTC). */
export function chicagoNow(at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at).map((x) => [x.type, x.value]))
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute))
}
const asReadings = (rows) => (Array.isArray(rows) ? rows : []).map((r) => ({ id: r.id, ts: r.taken_at, date: String(r.day).slice(0, 10),
  session: r.session, sys: r.systolic, dia: r.diastolic, tags: r.tags || [] }))

/** The Sunday notification for one phone: her own phones read "Your week…", family phones "Sheri's week…". */
export function weeklyMessage(rows, name, role, now) {
  const rep = WEEKLY.weeklyReport(asReadings(rows), now)
  const who = (name || '').trim().slice(0, 40)
  const m = rep && WEEKLY.weeklyPush(rep, who, role === 'owner')
  return m && { type: 'family', tag: `bp-weekly-${rep.key}`, title: m.title, body: m.body, url: './?weekly=show' }
}

/** Sending is open on Sunday from 9 AM to midnight, Chicago time. */
export const weeklyOpen = (now) => now.getUTCDay() === 0 && now.getUTCHours() >= 9

/** Sunday from 9 AM Chicago (Supabase Cron runs at 14:00 and 15:00 UTC; the first run at or after 9 AM sends).
 *  Once per family per week (weekly_sent), so a later run that Sunday, or a call by hand, only catches up. */
async function sendWeekly(req, at = new Date()) {
  const now = chicagoNow(at)
  if (!weeklyOpen(now)) return { skipped: true }
  const wk = WEEKLY.lastWeek(now)
  const fams = await rpc('bp_weekly_due', { p_week: wk.key, p_from: WEEKLY.dayKey(WEEKLY.addDays(wk.from, -7)) })
  let sent = 0
  for (const f of Array.isArray(fams) ? fams : []) {
    for (const role of ['follower', 'owner']) {
      const subs = (f.subs || []).filter((s) => s.role === role)
      const msg = subs.length && weeklyMessage(f.readings, f.name, role, now)
      if (msg) { await sendToAll(subs, msg, req).catch(() => null); sent += subs.length }
    }
  }
  return { ok: true, week: wk.key, sent }
}

// ------------------------------------------- missed reading (Lee, Dec 19) ----
// If she hasn't taken the morning reading by 10 AM, or the evening reading by 9 PM (Chicago time), every device
// that follows her is told once. Her own devices are not sent this.
export const MISSED_AT = { morning: { hour: 10, label: '10 AM' }, evening: { hour: 21, label: '9 PM' } }

/** Which reading is being checked right now: the hour it is due, and the hour after as a catch-up
 *  (Supabase Cron runs at two UTC hours because of daylight time; missed_sent stops a second send). */
export function missedSession(now) {
  const h = now.getUTCHours()
  for (const s of ['morning', 'evening']) if (h === MISSED_AT[s].hour || h === MISSED_AT[s].hour + 1) return s
  return null
}

export function missedMessage(name, session, day) {
  const who = (name || '').trim().slice(0, 40) || 'Your family member'
  const s = session === 'evening' ? 'evening' : 'morning'
  return { type: 'family', tag: `bp-missed-${day}-${s}`,
    title: `⏰ ${who} hasn't taken the ${s} reading yet`,
    body: `It's past ${MISSED_AT[s].label} and no ${s} reading has come in. You may want to check in with ${who}.` }
}

/** A test of the notice, clearly marked, so nobody thinks a reading was really missed. */
export function missedTestMessage(name, session) {
  const who = (name || '').trim().slice(0, 40) || 'Your family member'
  const s = session === 'evening' ? 'evening' : 'morning'
  return { type: 'family', tag: 'bp-missed-test',
    title: `🧪 Test: ${who} hasn't taken the ${s} reading yet`,
    body: `Only a test, nothing is wrong. From now on you'll get this if ${who} hasn't taken the morning reading by 10 AM or the evening reading by 9 PM.` }
}

/**
 * A one-time news notice (Lee, Dec 22, 2026: "send an update through notifications about the changes made").
 * The words are written by the database owner in table news_pass (never by a caller); this only tidies them.
 */
export function newsMessage(job) {
  const tidy = (t, n) => String(t || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
  const title = tidy(job?.title, 80), body = tidy(job?.body, 240)
  return title && body ? { type: 'family', tag: 'bp-news', url: './', title, body } : null
}

async function sendMissed(req, at = new Date()) {
  const now = chicagoNow(at)
  const session = missedSession(now)
  if (!session) return { skipped: true }
  const day = now.toISOString().slice(0, 10)
  const fams = await rpc('bp_missed_due', { p_day: day, p_session: session })
  let sent = 0
  for (const f of Array.isArray(fams) ? fams : []) {
    const res = await sendToAll(f.subs || [], missedMessage(f.name, session, day), req).catch(() => null)
    sent += res?.sent || 0
  }
  return { ok: true, day, session, families: Array.isArray(fams) ? fams.length : 0, sent }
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

// A family member's note and the tip for the day (Lee, Dec 23). Same tips and rules as src/lib/reactText.js
// (tests/reacttext.test.mjs keeps both equal). Everyday habits only, nothing about medicine, and no tip for a
// very high reading: there the crisis steps come first.
export const NOTE_MAX = 140
export const REACT_TIPS = {
  normal: [
    'Right where we want it. Keep doing what you’re doing.',
    'A short walk or bike ride today helps keep it there.',
    'Taking it at the same times each day keeps the picture clear.',
  ],
  elevated: [
    'A 10-minute walk or an easy bike ride today can help.',
    'Go easy on salty foods today.',
    'Sit and rest quietly for a few minutes before the next reading.',
  ],
  stage1: [
    'One reading is just a snapshot. Keep logging morning and evening.',
    'Go easy on salty foods today.',
    'A 10-minute walk or an easy bike ride today can help.',
    'A few minutes of slow, easy breathing can help you relax.',
  ],
  stage2: [
    'Take it easy today and go light on salt.',
    'Rest quietly for a while, then take another reading later today.',
    'Skip the cheat meal today and keep meals light on salt.',
  ],
  low: ['Sit down, have a small salty snack with water, and stand up slowly.'],
}
export function tipLevel(sys, dia) {
  if (!Number.isFinite(sys) || !Number.isFinite(dia)) return null
  if (sys > 180 || dia > 120) return 'crisis'
  if (sys < 90 || dia < 60) return 'low'
  if (sys >= 140 || dia >= 90) return 'stage2'
  if (sys >= 130 || dia >= 80) return 'stage1'
  if (sys >= 120) return 'elevated'
  return 'normal'
}
export function tipFor(sys, dia, day) {
  const list = REACT_TIPS[tipLevel(sys, dia)]
  if (!list) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''))
  const n = m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : 0
  return list[((n % list.length) + list.length) % list.length]
}
export function cleanNote(text) {
  if (typeof text !== 'string') return ''
  return text.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX)
}

/** Her notification when a family member reacts. extra: { note, day } adds their note and the tip for the day. */
export function reactedMessage(job, extra = {}) {
  const who = String(job.name || '').trim() || 'A family member'
  const r = job.reading || {}
  const session = r.session === 'evening' ? 'evening' : 'morning'
  const nums = r.systolic ? ` (${r.systolic}/${r.diastolic})` : ''
  const note = cleanNote(extra.note)
  const tip = extra.day ? tipFor(r.systolic, r.diastolic, extra.day) : null
  const more = `${note ? `\n${who} says: “${note}”` : ''}${tip ? `\nTip for today: ${tip}` : ''}`
  if (job.emoji === 'worried') {
    return { type: 'family', tag: `bp-react-${who}`, title: `😳 ${who} is worried about your ${session} reading${nums}`,
      body: `They reacted with 😳. You might want to give them a call.${more}` }
  }
  if (job.emoji === 'meh') {
    return { type: 'family', tag: `bp-react-${who}`, title: `🧐 ${who} thinks your ${session} reading could be better${nums}`,
      body: `They reacted with 🧐.${more}` }
  }
  if (job.emoji === 'better') {
    return { type: 'family', tag: `bp-react-${who}`, title: `🤠 ${who} says your ${session} reading is looking better!${nums}`,
      body: `They reacted with 🤠. Keep it up!${more}` }
  }
  return { type: 'family', tag: `bp-react-${who}`, title: `❤️ ${who} loved your ${session} reading${nums}`,
    body: `They reacted with ❤️.${more}` }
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
async function sendToAll(subs, msg, req, drop = 'bp_push_drop') {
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
  if (gone.size) await rpc(drop, { p_endpoints: [...gone] }).catch(() => {})
  return { sent, failed }
}


// ------------------------------------------------------ AI credits (Lee, Dec 14) ----
// Prepaid Anthropic credits pay for the label scan and the recipe helpers. Anthropic can't tell an app the
// balance, so each call's cost is written down here, and Lee's device gets "about $X left" every morning.
// Prices in US dollars per million tokens: [input, output, cache read, cache write (5 min)].
// Claude Sonnet 5.5 (the model used): $2 / $10, platform.claude.com/docs/en/about-claude/pricing (checked Dec 14, 2026).
export const AI_PRICES = {
  'claude-sonnet': [2, 10, 0.2, 2.5], // cache reads are a tenth of the input price (was 0.1 by mistake, Dec 15)
  'claude-opus': [5, 25, 0.5, 6.25],
  'claude-haiku': [1, 5, 0.1, 1.25],
}
export function aiCost(model, usage) {
  const m = String(model || '')
  const p = AI_PRICES[Object.keys(AI_PRICES).find((k) => m.startsWith(k)) || 'claude-sonnet']
  const n = (x) => (Number.isFinite(x) && x > 0 ? x : 0)
  const u = usage || {}
  return (n(u.input_tokens) * p[0] + n(u.output_tokens) * p[1] + n(u.cache_read_input_tokens) * p[2] + n(u.cache_creation_input_tokens) * p[3]) / 1e6
}
// Dec 17: Claude Sonnet 5.5 thinks before it answers unless told otherwise (effort "high"), and that thinking
// counts against max_tokens and is paid for as output. About half the recipe answers ran out at 12,000 tokens
// before the recipes were written ("That didn't work this time"), and a label scan ran out at 1,024.
// (Forcing the tool with tool_choice is not allowed on this model.) So every quick job says how much to think:
//   'none'   = no thinking before the answer (reading a label, sorting her own words into the list);
//   'little' = a little, only when it helps (recipes: the sodium and carbohydrate sums).
// Only sent to the model these settings were checked on; another model set by secret gets none of it.
export function thinkingFor(model, how) {
  if (!/^claude-sonnet-5-5/.test(String(model || ''))) return {}
  return how === 'none'
    ? { thinking: { type: 'between_tools' }, output_config: { effort: 'low' } }
    : { thinking: { type: 'adaptive' }, output_config: { effort: 'medium' } }
}
/** Writes down what one AI answer cost. Never stops the answer from going back. */
async function logAi(kind, data) {
  try {
    const u = data?.usage
    if (!u) return
    await rpc('bp_ai_log', { p_kind: kind, p_model: String(data?.model || ''), p_in: u.input_tokens || 0, p_out: u.output_tokens || 0,
      p_cache_read: u.cache_read_input_tokens || 0, p_cache_write: u.cache_creation_input_tokens || 0, p_cost: aiCost(data?.model, u) })
  } catch (e) {
    console.error('ai cost not logged', String(e?.message || e).slice(0, 200))
  }
}
const AI_KIND_WORDS = { scan: ['label scan', 'label scans'], recipes: ['recipe batch', 'recipe batches'], diet: ['diet note', 'diet notes'],
  review: ['medicine check', 'medicine checks'], facts: ['nutrition check', 'nutrition checks'], photo: ['recipe picture', 'recipe pictures'] }
const money = (x) => `$${(Math.max(0, Number(x) || 0)).toFixed(2)}`
/**
 * The morning notice. n = bp_credits_numbers. Claude and OpenAI each have an estimated balance (Lee, Dec 15); when
 * one is low it asks him to approve a top-up (the card's Approve button opens that Billing page; nothing is bought
 * without him).
 */
export function creditsMessage(n, test = false) {
  if (!n) return null
  const co = (name, bal, low, topup) => {
    const left = bal == null ? null : Number(bal)
    return { name, left, low: left != null && left <= Number(low), topup: Number(topup) || 0 }
  }
  const cl = co('Claude', n.balance, n.low_at ?? 5, n.topup ?? 20)
  const oa = co('OpenAI', n.openai_balance, n.openai_low_at ?? 3, n.openai_topup ?? 10)
  const parts = Object.entries(n.kinds || {}).filter(([, c]) => c > 0)
    .map(([k, c]) => `${c} ${(AI_KIND_WORDS[k] || [k, k])[c === 1 ? 0 : 1]}`)
  const used = `Used ${money((Number(n.yesterday) || 0) + (Number(n.openai_yesterday) || 0))} yesterday${parts.length ? ` (${parts.join(', ')})` : ''}.`
  const lows = [cl, oa].filter((x) => x.low)
  const unset = [cl, oa].filter((x) => x.left == null)
  const t = test ? 'Test: ' : ''
  const base = { type: 'family', tag: 'bp-credits', url: './?credits=open' }
  if (lows.length) {
    const title = lows.length === 2 ? `${t}⚠️ Approve AI credits: Claude and OpenAI are low`
      : `${t}⚠️ Approve AI credits: ${lows[0].name} about ${money(lows[0].left)} left`
    const ask = lows.map((x) => `${money(x.topup)} for ${x.name}`).join(' and ')
    return { ...base, title, body: `Tap to approve adding ${ask}. ${used}` }
  }
  const known = [cl, oa].filter((x) => x.left != null).map((x) => `${x.name} ${money(x.left)}`)
  const title = known.length ? `${t}💳 AI credits: ${known.join(' · ')} left` : `${t}💳 AI credits: balances not set yet`
  const more = unset.length ? ` Type your ${unset.map((x) => x.name).join(' and ')} balance in BP Diary → Me → AI credits.` : ''
  return { ...base, title, body: `${used}${more}` }
}
async function sendCredits(req, test, key) {
  const day = chicagoNow().toISOString().slice(0, 10)
  const job = test ? await rpc('bp_credits_test', { p_key: key, p_day: day }) : await rpc('bp_credits_daily', { p_day: day })
  if (!job) return test ? null : { skipped: true }
  const res = await sendToAll(job.subs || [], creditsMessage(job, test), req, 'bp_credits_drop')
  return { ok: true, sent: res.sent, failed: res.failed }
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
const US_DATE = /([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})(?:,|\s+at)?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?[\s\u202f\u00a0]*([AaPp])\.?[Mm]\.?/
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

/** Her own phone, after cuff readings arrive: a thank-you, and in the evening, her verse is ready. */
export function cuffOwnerMessage(added, name = '') {
  const last = added[added.length - 1]
  const cat = category(last.systolic, last.diastolic)
  const first = String(name || '').trim().split(/\s+/)[0].slice(0, 30)
  const to = first ? `, ${first}` : ''
  const nums = `${last.systolic}/${last.diastolic}${last.pulse ? `, pulse ${last.pulse}` : ''}`
  if (cat === 'Severe') {
    // A very high reading: no thank-you or verse, just the reading and what to do.
    return {
      type: 'family', tag: 'bp-cuff',
      title: `🩺 Very high reading saved: ${last.systolic}/${last.diastolic}`,
      body: 'Open BP Diary now for what to do next.',
    }
  }
  if (lowReading(last.systolic, last.diastolic)) {
    // A low reading from the cuff (Dec 22): what her doctor said to do; the app shows the same steps on Today.
    return {
      type: 'family', tag: 'bp-cuff', url: './',
      title: `🩺 Low reading saved: ${last.systolic}/${last.diastolic}`,
      body: 'Sit down, have a small salty snack and drink water or a sports drink. Open BP Diary for more.',
    }
  }
  if (last.session === 'evening') {
    return {
      type: 'family', tag: 'bp-cuff', url: './?verse=1',
      title: `🌙 Thank you for your readings today${to}!`,
      body: `Your evening Bible verse is ready. Tap to read it. (${nums} · ${cat})`,
    }
  }
  return {
    type: 'family', tag: 'bp-cuff',
    title: `☀️ Thank you for your morning reading${to}`,
    body: `${nums} · ${cat}. It’s saved in your BP Diary.`,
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
  plan.now.push(...medAlerts(job.name, recent, job.meds))
  const hit = recent.length ? medFor(job.meds, recent[recent.length - 1].systolic) : null
  await Promise.all([
    carryOut(plan, { ownerKey: key, name: job.name, subs: job.followers || [], byId: (id) => all.find((r) => r.id === id) }, req),
    sendToAll(job.owners || [], cuffOwnerMessage(added, job.name), req).catch(() => null),
    hit ? sendToAll(job.owners || [], medOwnerMessage(recent[recent.length - 1], hit), req).catch(() => null) : null,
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
        ...thinkingFor(Deno.env.get('SCAN_MODEL') || 'claude-sonnet-5-5', 'none'),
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
  await logAi('scan', data)
  const use = Array.isArray(data?.content) ? data.content.find((c) => c.type === 'tool_use' && c.name === 'record_label') : null
  if (!use) {
    console.error('label reader gave no answer', data?.stop_reason)
    return reply(502, { error: 'failed' })
  }
  return reply(200, { ok: true, ...cleanScan(use.input) })
}

// ------------------------------------------------------ weekly recipes ----
// Once a week each phone asks for 4 new heart-healthy, low-sodium recipes for each meal (breakfast,
// lunch, dinner, snacks, desserts: one request per meal). Only medicine NAMES are
// sent (to avoid foods that clash with them). Every recipe is checked here before it goes back;
// the phone checks again against her medicine list.
export const RECIPE_SODIUM_LIMIT = 600

const RECIPE_TOOL = {
  name: 'record_recipes',
  description: 'Record the new recipes.',
  input_schema: {
    type: 'object',
    properties: {
      recipes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Short plain name, e.g. "Baked cod with roasted carrots".' },
            meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack', 'dessert'] },
            summary: { type: 'string', description: 'One friendly sentence about the dish.' },
            servings: { type: 'integer' },
            minutes: { type: 'integer', description: 'Total time in minutes.' },
            ingredients: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  item: { type: 'string' },
                  amount: { type: 'string', description: 'Exact measured amount with a unit, e.g. "1 tbsp", "½ cup", "4 oz", "1 medium", "⅛ tsp". Never blank, "some", "to taste" or "as needed".' },
                  price: { type: 'number', description: 'Typical U.S. supermarket price in dollars of the smallest package that covers this amount (e.g. a can of beans 1.09).' },
                },
                required: ['item', 'amount', 'price'],
              },
            },
            steps: { type: 'array', items: { type: 'string' }, description: 'Each step says the exact amount whenever it uses an ingredient, e.g. "Toss with 1 tbsp olive oil", never "half the oil".' },
            // Dec 17: ingredients and steps are written first, then the nutrition numbers from that list.
            sodiumMg: { type: 'integer', description: 'Careful estimate of sodium per serving in mg, from typical U.S. nutrition data for the ingredients exactly as listed.' },
            carbsG: { type: 'integer', description: 'Careful estimate of total carbohydrate per serving in grams.' },
            fatG: { type: 'number', description: 'Total fat per serving in grams.' },
            satFatG: { type: 'number', description: 'Saturated fat per serving in grams.' },
            cholMg: { type: 'integer', description: 'Cholesterol per serving in mg.' },
            fiberG: { type: 'number', description: 'Dietary fiber per serving in grams.' },
            sugarG: { type: 'number', description: 'Total sugars per serving in grams (natural and added).' },
            addedSugarG: { type: 'number', description: 'Added sugars per serving in grams (honey, syrup, sugar; not the natural sugar in fruit or milk).' },
            proteinG: { type: 'number', description: 'Protein per serving in grams.' },
            photoQuery: { type: 'string', description: '2 to 4 plain words naming the dish for a stock photo search, e.g. "turkey chili" or "baked salmon". No brand names.' },
          },
          required: ['title', 'summary', 'servings', 'minutes', 'sodiumMg', 'carbsG', 'fatG', 'satFatG', 'cholMg', 'fiberG', 'sugarG', 'addedSugarG', 'proteinG', 'ingredients', 'steps'],
        },
      },
    },
    required: ['recipes'],
  },
}

export const DIET_PROMPTS = {
  diabetes: 'She has diabetes or prediabetes: keep each serving at or under 45 g of carbohydrate, no added sugar, choose whole grains and plenty of non-starchy vegetables.',
  kidney: 'She has kidney disease: avoid high-potassium foods (potatoes, sweet potatoes, tomatoes, beans, lentils, spinach, avocado, bananas, oranges, dried fruit) and keep phosphorus low (no processed cheese, no cola).',
  heartFailure: 'She has heart failure: keep sodium under 400 mg per serving and avoid soups or very liquid dishes.',
  cholesterol: 'She has high cholesterol: no butter, cream, red meat, full-fat cheese, coconut oil or fried foods.',
  gout: 'She has gout: no shellfish, organ meats, sardines, anchovies, red meat or beer.',
  gluten: 'She must eat gluten-free: no wheat, barley, rye, regular bread, pasta, couscous, regular oats or soy sauce.',
  chewing: 'She has trouble chewing or swallowing: choose soft, moist, tender foods, cut small; no tough meats, raw crunchy vegetables or whole nuts.',
  vegetarian: 'She is vegetarian: no meat, poultry, fish or shellfish.',
  stroke: 'She had a stroke or mini-stroke (TIA): build every recipe around stroke prevention: vegetables and fruit, fish, beans, whole grains, unsalted nuts and olive oil; very little saturated fat and no added sugar.',
}
export const PLAN_PROMPTS = {
  mediterranean: 'Her doctor recommended the Mediterranean diet: extra-virgin olive oil as the main fat; fish or seafood often; beans, lentils and chickpeas; plenty of vegetables and fruit; whole grains; a small handful of unsalted nuts; herbs, garlic and lemon for flavor; poultry in moderation; little red meat and no sweets. Keep it low in sodium: no olives, feta, capers, anchovies or cured meats unless the amount is tiny and counted.',
  dash: 'Her doctor recommended the DASH diet: vegetables, fruit, whole grains, beans, fish, skinless poultry, unsalted nuts and low-fat dairy.',
  none: 'Follow the DASH eating style: vegetables, fruit, whole grains, beans, fish, skinless poultry, unsalted nuts, low-fat dairy.',
}
export const MEAL_PROMPTS = {
  breakfast: 'breakfast recipes (for example oatmeal, eggs with vegetables, yogurt with fruit, whole-grain toast with unsalted nut butter). No bacon, sausage, ham, biscuits or regular cheese.',
  lunch: 'lunch recipes (for example salads, soups made with no-salt-added broth, wraps, grain bowls, or sandwiches on low-sodium whole-grain bread).',
  dinner: 'dinner recipes: a main dish with vegetables (for example baked fish, chicken or a bean dish with roasted vegetables and a whole grain).',
  snack: 'small snack recipes: 10 minutes or less, about 200 calories or less and under 150 mg of sodium per serving (for example unsalted nuts, vegetables with a homemade dip, fruit with plain yogurt). With diabetes, 20 g of carbohydrate or less.',
  dessert: 'light dessert recipes that are mostly fruit, with little or no added sugar (at most 1 teaspoon of honey or maple syrup per serving) and under 150 mg of sodium per serving (for example baked apples, berry crisps with an oat topping, poached pears). No cake mix, pie crust, ice cream or whipped topping. With diabetes, 25 g of carbohydrate or less.',
}
export const ALLERGY_NAMES = { peanuts: 'peanuts', treeNuts: 'tree nuts', fish: 'fish', shellfish: 'shellfish', eggs: 'eggs', milk: 'milk or dairy', soy: 'soy', wheat: 'wheat' }

/** Who the recipes are for, from what they filled in (nothing assumed). */
export function personLine(age, sex, conditions = []) {
  const who = sex === 'woman' ? 'woman' : sex === 'man' ? 'man' : 'adult'
  const aged = Number.isInteger(age) ? `${age}-year-old ${who}` : who
  const extra = conditions.includes('stroke') ? ' who had a stroke or mini-stroke (TIA)' : ''
  const older = Number.isInteger(age) && age >= 65 ? ' Portions and textures should suit an older adult, with enough protein.' : ''
  return `They are for ${/^[aeiou8]/.test(aged) || /^1[18]-/.test(aged) ? 'an' : 'a'} ${aged} who is watching their blood pressure${extra}.${older}`
}
/** The prompts say "she/her"; for a man or when not given, say "he/his" or "this person/their". */
export function voice(text, sex) {
  if (sex === 'woman') return text
  const [S, s, P, p] = sex === 'man' ? ['He', 'he', 'His', 'his'] : ['This person', 'this person', 'Their', 'their']
  return text.replace(/\bShe\b/g, S).replace(/\bshe\b/g, s).replace(/\bHer\b/g, P).replace(/\bher\b/g, p)
}

export function recipePrompt(meds = [], have = [], { plan = 'none', conditions = [], allergies = [], other = [], avoid = [], notes = '', pantry = null, meal = null, age = null, sex = '', craving = '' } = {}) {
  // One spare for each meal batch: if one doesn't pass her health rules, 4 are still left.
  // A craving asks for 4 so 2 still show if one or two miss a limit.
  const n = pantry ? 2 : meal ? 5 : craving ? 4 : 3
  return voice([
    craving
      ? `She is in the mood for: "${craving}". Write ${n} different recipes that satisfy that craving, made to fit every rule below. If that food can't fit as it is (for example fried, cured or very salty foods), make the closest heart-healthy version and say so in the summary. Make the first recipe the real dish itself: the version most people picture when they hear that name, with the same form and main ingredients, made to fit every rule below by smart swaps (leaner cuts or lean poultry, no added salt, no-salt-added or low-sodium products, whole grains, smaller amounts of cheese or fatty toppings) rather than turning it into a different food. Only change the form if no version of the real dish can fit the rules. The others can be different takes on the same craving. ${personLine(age, sex, conditions)}`
      : pantry
      ? `Suggest ${n} heart-healthy meals she can make mostly from what is already in her kitchen: ${pantry.join(', ')}. Use mainly those items. You may add up to 3 common items she may need to buy; put "(buy)" after their names. If an item she has is salty (for example regular canned soup, deli meat or soy sauce), leave it out.`
      : `Write ${n} new heart-healthy ${meal ? MEAL_PROMPTS[meal] : 'dinner, lunch or breakfast recipes.'} ${personLine(age, sex, conditions)}${meal ? ` Set meal to "${meal}" on each one. Make the ${n} recipes different from each other.` : ''}`,
    pantry && !craving ? personLine(age, sex, conditions) : '',
    PLAN_PROMPTS[plan] || PLAN_PROMPTS.none,
    `Each serving must have under ${RECIPE_SODIUM_LIMIT - 100} mg of sodium. Add no salt at all, and use no salt substitutes (no potassium chloride, NoSalt, Nu-Salt or "lite" salt).`,
    'Use only ingredients sold in an ordinary U.S. supermarket. Say "no salt added", "unsalted" or "low sodium" for canned goods, broth and nuts. Avoid soy sauce, bouillon, cured or deli meats, pickles, cheese-heavy dishes and seasoning blends that contain salt. Never use licorice.',
    'Give each ingredient an estimated price (typical U.S. supermarket price of the package she would buy).',
    `Give careful per-serving Nutrition Facts estimates from typical U.S. nutrition data: total fat, saturated fat (keep it under ${SAT_FAT_LIMIT - 1} g), cholesterol, fiber, total sugars, added sugars and protein, along with sodium and carbohydrate.${conditions.includes('diabetes') ? ' With diabetes, keep added sugars under 6 g per serving.' : ''}`,
    'Measure everything: give every ingredient an exact amount with a unit (for pepper and spices too, e.g. "⅛ tsp black pepper"; never "to taste" or "some"), and say those amounts in the steps ("Stir in ½ cup no-salt-added tomatoes"), never "half the oil" or "the rest".',
    'Keep steps simple, 3 to 6 steps, at most 8 ingredients, 45 minutes or less, and big-print friendly (short sentences).',
    ...conditions.map((c) => DIET_PROMPTS[c]).filter(Boolean),
    allergies.length || other.length ? `She is allergic to: ${[...allergies.map((a) => ALLERGY_NAMES[a]).filter(Boolean), ...other].join(', ')}. Never include these, even as a garnish or option.` : '',
    avoid.length ? `She does not eat: ${avoid.join(', ')}. Leave these out.` : '',
    notes ? `In her own words, about her health and diet (follow it, but never break the rules above): "${notes}"` : '',
    meds.length
      ? `Her medicines are: ${meds.join(', ')}. Leave out any food that is known to interact with these medicines (for example grapefruit with some statins and calcium channel blockers, or potassium salt substitutes with ACE inhibitors, ARBs or potassium-sparing diuretics). If you are unsure about a food, leave it out.`
      : 'She has not listed her medicines, so avoid grapefruit and salt substitutes.',
    !pantry && have.length ? `She already has or has seen these recipes. Make different dishes, not the same dish under another name: ${have.join('; ')}.` : '',
    pantry || craving ? 'Set meal to breakfast, lunch, dinner, snack or dessert for each one.' : '',
    'Call record_recipes right away with all of them. Do not write anything before or after it; keep each summary to one sentence.',
  ].filter(Boolean).join('\n'), sex)
}

// Server-side safety net for the answers that matter most (the phone checks everything again).
const ALLERGY_RE = {
  peanuts: /peanut/i,
  treeNuts: /walnut|almond(?! milk)|pecan|cashew|pistachio|hazelnut|macadamia|pine nut/i,
  fish: /salmon|tuna|\bcod\b|tilapia|trout|halibut|catfish|\bfish\b|sardine|anchov|mackerel/i,
  shellfish: /shrimp|crab|lobster|scallop|clam|mussel|oyster|crawfish|shellfish/i,
  eggs: /\beggs?\b(?!plant)/i,
  milk: /(?<!(soy|almond|oat|coconut|rice) )\bmilk\b|yogurt|cheese|(?<!(peanut|almond|nut) )\bbutter\b|\bcream\b/i,
  soy: /\bsoy|tofu|edamame|tempeh|miso/i,
  wheat: /wheat|\bflour\b|bread|pasta|noodle|couscous|cracker/i,
}

const BANNED = [
  /salt substitute|potassium chloride|\bno ?salt\b(?!.*added)|nu-?salt|lite salt|half salt/i,
  /licorice|liquorice/i,
  /\bbouillon\b|\bham\b|\bbacon\b|\bsalami\b|\bpickle/i,
]
const GRAPEFRUIT_MEDS = /felodipine|nifedipine|nisoldipine|simvastatin|lovastatin|atorvastatin|amiodarone|cyclosporine|tacrolimus|zocor|lipitor|procardia|adalat/i

/** Cleans what Claude sent and throws out any recipe that breaks a rule. */
export function cleanRecipes(input, meds = [], { conditions = [], allergies = [], other = [], avoid = [], pantryMode = false, meal = null, max = 3 } = {}) {
  const plain = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
  const noGrapefruit = meds.some((m) => GRAPEFRUIT_MEDS.test(m))
  const out = []
  for (const r of Array.isArray(input?.recipes) ? input.recipes.slice(0, 10) : []) {
    const ingredients = (Array.isArray(r?.ingredients) ? r.ingredients : []).slice(0, 20)
      .map((i) => ({
        item: plain(i?.item, 80), amount: plain(i?.amount, 40),
        ...(Number(i?.price) > 0 && Number(i?.price) < 100 ? { price: Math.round(Number(i.price) * 100) / 100 } : {}),
        // Kitchen meals: anything not marked "(buy)" is already in her kitchen.
        ...(pantryMode && !/\(buy\)/i.test(String(i?.item || '')) ? { have: true } : {}),
      })).filter((i) => i.item)
    const steps = (Array.isArray(r?.steps) ? r.steps : []).slice(0, 12).map((x) => plain(x, 300)).filter(Boolean)
    const title = plain(r?.title, 80)
    const sodiumMg = Math.round(Number(r?.sodiumMg))
    if (!title || ingredients.length < 2 || steps.length < 1) continue
    if (!(sodiumMg >= 0) || sodiumMg > RECIPE_SODIUM_LIMIT) continue
    const text = [title, ...ingredients.map((i) => i.item)].join('\n')
    if (BANNED.some((re) => re.test(text))) continue
    if (ingredients.some((i) => /soy sauce|teriyaki/i.test(i.item) && !/(low|reduced|lower)[- ]sodium/i.test(i.item))) continue
    // "salt" on its own (added salt) is not allowed; "no salt added", "unsalted", "salt-free" are fine.
    if (ingredients.some((i) => /\bsalt\b/i.test(i.item) && !/no[- ]salt[- ]added|unsalted|salt[- ]free|no salt/i.test(i.item))) continue
    if (noGrapefruit && /grapefruit|pomelo|seville orange/i.test(text)) continue
    if (allergies.some((a) => ALLERGY_RE[a]?.test(text))) continue
    if ([...other, ...avoid].some((w) => {
      const low = text.toLowerCase()
      const root = w.replace(/(ies|y)$/, '').replace(/(es|s)$/, '')
      return low.includes(w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '')) || (root.length >= 4 && low.includes(root))
    })) continue
    const carbsG = Number.isFinite(Number(r?.carbsG)) ? Math.max(0, Math.round(Number(r.carbsG))) : null
    if (conditions.includes('diabetes') && (carbsG === null || carbsG > 60)) continue
    if (conditions.includes('heartFailure') && sodiumMg > 450) continue
    const kind = meal || (r?.meal in MEAL_PROMPTS ? r.meal : null)
    // Nutrition facts per serving (estimates). Saturated fat over 5 g is left out; with diabetes, more
    // than 8 g of added sugar is left out (natural sugar in fruit and milk is fine).
    const facts = nutritionOf(r)
    if (facts.satFatG !== undefined && facts.satFatG > SAT_FAT_LIMIT) continue
    if (conditions.includes('diabetes') && facts.addedSugarG !== undefined && facts.addedSugarG > ADDED_SUGAR_LIMIT_DIABETES) continue
    out.push({
      ...(kind ? { meal: kind } : {}),
      id: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`,
      title, summary: plain(r?.summary, 200),
      servings: Math.min(12, Math.max(1, Math.round(Number(r?.servings) || 2))),
      minutes: Math.min(240, Math.max(5, Math.round(Number(r?.minutes) || 30))),
      sodiumMg, carbsG, ...facts, ingredients, steps,
      ...(photoQueryOf(r?.photoQuery) ? { photoQuery: photoQueryOf(r.photoQuery) } : {}),
    })
  }
  return out.slice(0, max)
}

export const SAT_FAT_LIMIT = 5

// ------------------------------------------------------------ meal photos ----
// Public-domain photos only (CC0 or public domain mark), found through Openverse. No photo is better than a wrong one.
const OPENVERSE = () => Deno.env.get('OPENVERSE_URL') || 'https://api.openverse.org/v1/images/'
export const photoQueryOf = (v) => String(v ?? '').toLowerCase().replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 4).join(' ').slice(0, 40)

/** Picks the first public-domain photo whose title or tags name the dish (the last word, e.g. "chili"). */
export function pickPhoto(results, query) {
  const words = photoQueryOf(query).split(' ').filter((w) => w.length >= 3)
  const dish = words[words.length - 1]
  if (!dish) return null
  const stem = dish.replace(/(es|s)$/, '')
  for (const r of Array.isArray(results) ? results : []) {
    if (!['cc0', 'pdm'].includes(String(r?.license || '').toLowerCase())) continue
    const thumb = String(r?.thumbnail || '')
    if (!/^https:\/\/api\.openverse\.org\/v1\/images\/[0-9a-f-]{36}\/thumb\/$/.test(thumb)) continue
    const text = [r?.title, ...(Array.isArray(r?.tags) ? r.tags.map((t) => t?.name) : [])].join(' ').toLowerCase()
    if (!text.includes(stem)) continue
    const page = String(r?.foreign_landing_url || '')
    return {
      src: thumb,
      ...(/^https:\/\//.test(page) ? { page: page.slice(0, 300) } : {}),
      license: String(r.license).toLowerCase(),
    }
  }
  return null
}

async function handlePhoto(body) {
  const q = photoQueryOf(body?.query)
  if (!q || q.length < 3) return reply(400, { error: 'bad request' })
  const url = `${OPENVERSE()}?q=${encodeURIComponent(q)}&license=cc0,pdm&category=photograph&mature=false&page_size=12`
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'BPDiary/1.0 (meal photos)' }, signal: AbortSignal.timeout(15_000) })
    if (!r.ok) { console.error('photo search status', r.status); return reply(502, { error: 'failed' }) }
    const data = await r.json()
    return reply(200, { ok: true, photo: pickPhoto(data?.results, q) })
  } catch (e) {
    console.error('photo search failed', String(e?.message || e).slice(0, 200))
    return reply(502, { error: 'failed' })
  }
}
// ------------------------------------------------------ AI recipe photos (Lee, Dec 14) ----
// One menu-style picture per dish, made by OpenAI's image model from Lee's art direction, saved once in the
// public Storage bucket "recipe-photos" (named by a hash of the dish), so her devices and family share it and
// it's paid for once. If anything fails, the app falls back to the free public-domain photo search.
export const PHOTO_MODEL_DEFAULT = 'gpt-image-2.6-flare'
export const PHOTO_STYLE = 'v1' // bump to make every picture again with a new style
const OVERHEAD = /\b(salad|slaw|flatbread|pizza|toast|board|platter|tart|crostini|bruschetta|frittata|sheet[- ]pan|tray|omelet+e?|pancakes?)\b/i
const clipWord = (x, n) => String(x || '').replace(/[\u0000-\u001f<>{}\[\]"`\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
/** Lee's "fast-casual artisanal" menu brief, for one dish. */
export function photoPrompt({ title, ingredients }) {
  const dish = clipWord(title, 80)
  const items = (Array.isArray(ingredients) ? ingredients : []).map((i) => clipWord(String(typeof i === 'string' ? i : i?.item || '').split(/[,(“]/)[0], 40).toLowerCase())
    .filter((x) => x && !/^(salt|pepper|water|oil|olive oil|cooking spray|ice)$/i.test(x)).slice(0, 8)
  const overhead = OVERHEAD.test(dish)
  return [
    `Menu photograph of ${dish}${items.length ? `, made with ${items.join(', ')}` : ''}.`,
    overhead
      ? 'Clean overhead flat-lay, served on matte stoneware or a parchment-lined wooden board.'
      : 'Shot from a 45-degree diner’s-eye angle, served in matte stoneware or a rustic ceramic bowl or plate.',
    'Set on a warm, light-toned surface: bleached oak, light travertine or worn butcher block.',
    'Soft, diffused natural morning window light from a 45-degree side angle; warm, bright, airy bakery-cafe mood. No dark moody shadows, no harsh flash, no neon colors.',
    '85mm lens at f/2.8: the dish tack-sharp, the background melting into soft creamy bokeh, with subtle out-of-focus details such as a crumpled linen napkin, a brushed metal spoon, a crusty bread heel or a glass of iced tea.',
    'Food styling: abundant, fresh, appetizing and naturally imperfect, never plastic; rich textures, visible fresh herbs, crisp produce, glistening dressing where it fits.',
    'Strictly no text, no lettering, no menu prices, no logos, no watermarks, no hands, no people, no faces.',
  ].join(' ')
}
/** The Storage file name for a dish: same dish + same style → same picture. */
export async function photoName(title, model) {
  const key = `${PHOTO_STYLE}|${model}|${clipWord(title, 80).toLowerCase()}`
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(key)))
  return `${[...h].map((b) => b.toString(16).padStart(2, '0')).join('')}.webp`
}
// OpenAI image prices, US dollars per million tokens (GPT Image 2.6 Flare: text in $5, image out $30;
// developers.openai.com, checked Dec 14, 2026). If no usage comes back, count a medium picture as $0.05.
export function photoCost(usage) {
  const n = (x) => (Number.isFinite(x) && x > 0 ? x : 0)
  if (!usage) return 0.05
  const textIn = n(usage.input_tokens_details?.text_tokens ?? usage.input_tokens)
  return (textIn * 5 + n(usage.output_tokens) * 30) / 1e6
}
async function handlePhotoAi(body) {
  const { code, ownerKey, deviceKey } = body
  const family = typeof code === 'string' && typeof ownerKey === 'string' && code.length <= 40 && ownerKey.length <= 80
  // A family member's device viewing her Meals (Lee, Dec 14): the family code alone, no owner key.
  const follower = !family && typeof code === 'string' && code.length >= 6 && code.length <= 40 && ownerKey == null
  const device = !family && !follower && typeof deviceKey === 'string' && deviceKey.length >= 20 && deviceKey.length <= 80
  const title = clipWord(body?.title, 80)
  if ((!family && !follower && !device) || title.length < 3) return reply(400, { error: 'bad request' })
  const apiKey = (Deno.env.get('OPENAI_API_KEY') || '').trim()
  if (!apiKey) return reply(503, { error: 'not_configured' })
  const model = (Deno.env.get('PHOTO_MODEL') || PHOTO_MODEL_DEFAULT).trim()
  const base = Deno.env.get('SUPABASE_URL')
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const name = await photoName(title, model)
  const publicUrl = `${base}/storage/v1/object/public/recipe-photos/${name}`
  // Already made (by her, or for the same dish another day): free.
  try {
    const head = await fetch(publicUrl, { method: 'HEAD', signal: AbortSignal.timeout(8_000) })
    if (head.ok) return reply(200, { ok: true, photo: { src: publicUrl, ai: true } })
  } catch { /* make it */ }
  const gate = await rpc('bp_photo_gate', { p_code: family || follower ? code : null, p_owner_key: family ? ownerKey : null, p_device_key: device ? deviceKey : null })
  if (gate === 'not_allowed') return reply(403, { error: 'not_allowed' })
  if (gate === 'limit') return reply(429, { error: 'limit' })
  if (gate === 'busy') return reply(429, { error: 'busy' })
  if (gate !== 'ok') return reply(500, { error: 'failed' })
  let res
  try {
    res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt: photoPrompt({ title, ingredients: body?.ingredients }), size: '1536x1024',
        quality: 'medium', output_format: 'webp', output_compression: 80, n: 1 }),
      signal: AbortSignal.timeout(120_000),
    })
  } catch (e) {
    console.error('photo maker unreachable', String(e?.name || ''), String(e?.message || e).slice(0, 200))
    return reply(502, { error: 'failed' })
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    console.error('photo maker error', res.status, data?.error?.type, String(data?.error?.message || '').slice(0, 300))
    return reply(502, { error: 'failed' })
  }
  try {
    await rpc('bp_ai_log', { p_kind: 'photo', p_model: model, p_in: data?.usage?.input_tokens || 0, p_out: data?.usage?.output_tokens || 0,
      p_cache_read: 0, p_cache_write: 0, p_cost: photoCost(data?.usage) })
  } catch (e) { console.error('photo cost not logged', String(e?.message || e).slice(0, 200)) }
  const b64 = data?.data?.[0]?.b64_json
  if (typeof b64 !== 'string' || b64.length < 1000) {
    console.error('photo maker gave no picture')
    return reply(502, { error: 'failed' })
  }
  const bytes = fromB64url(b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''))
  const up = await fetch(`${base}/storage/v1/object/recipe-photos/${name}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${service}`, apikey: service, 'Content-Type': 'image/webp', 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' },
    body: bytes,
  }).catch(() => null)
  if (!up?.ok) {
    console.error('photo not saved', up?.status, (await up?.text?.().catch(() => ''))?.slice?.(0, 200))
    return reply(502, { error: 'failed' })
  }
  return reply(200, { ok: true, photo: { src: publicUrl, ai: true } })
}
export const ADDED_SUGAR_LIMIT_DIABETES = 8
const FACT_MAX = { fatG: 150, satFatG: 60, cholMg: 1500, fiberG: 80, sugarG: 200, addedSugarG: 100, proteinG: 200 }
/** The six extra Nutrition Facts, rounded (grams to 0.5, mg to 5); missing or odd values are left out. */
export function nutritionOf(r) {
  const out = {}
  for (const [k, max] of Object.entries(FACT_MAX)) {
    const v = Number(r?.[k])
    if (r?.[k] === null || r?.[k] === '' || !Number.isFinite(v) || v < 0 || v > max) continue
    out[k] = k === 'cholMg' ? Math.round(v / 5) * 5 : Math.round(v * 2) / 2
  }
  return out
}

async function handleRecipes(body) {
  const { code, ownerKey, deviceKey } = body
  const family = typeof code === 'string' && typeof ownerKey === 'string'
  const device = !family && typeof deviceKey === 'string' && deviceKey.length >= 20 && deviceKey.length <= 80
  if ((!family && !device) || (family && (code.length > 40 || ownerKey.length > 80))) return reply(400, { error: 'bad request' })
  const clip = (a, n) => (Array.isArray(a) ? a : []).filter((x) => typeof x === 'string').map((x) => x.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 80)).filter(Boolean).slice(0, n)
  const meds = clip(body.meds, 30)
  const have = clip(body.have, 80).map((x) => x.slice(0, 80))
  const plan = typeof body.plan === 'string' && body.plan in PLAN_PROMPTS ? body.plan : 'none'
  const conditions = clip(body.conditions, 10).filter((c) => c in DIET_PROMPTS)
  const allergies = clip(body.allergies, 10).filter((a) => a in ALLERGY_NAMES)
  const avoid = clip(body.avoid, 10).map((x) => x.replace(/[^\p{L}\p{N} '-]/gu, '').trim().toLowerCase().slice(0, 30)).filter((x) => x.length >= 3)
  const notes = typeof body.notes === 'string' ? body.notes.replace(/[\u0000-\u001f<>"]/g, ' ').trim().slice(0, 500) : ''
  const other = clip(body.other, 10).map((x) => x.replace(/[^\p{L}\p{N} '-]/gu, '').trim().toLowerCase().slice(0, 30)).filter((x) => x.length >= 3)
  const pantry = Array.isArray(body.pantry) ? clip(body.pantry, 30).map((x) => x.slice(0, 40)) : null
  const meal = !pantry && typeof body.meal === 'string' && body.meal in MEAL_PROMPTS ? body.meal : null
  // "What are you in the mood for?" (Meals search): a short food name she typed.
  const craving = !pantry && !meal && typeof body.craving === 'string' ? body.craving.replace(/[\u0000-\u001f<>"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) : ''
  const age = Number.isInteger(body.age) && body.age >= 18 && body.age <= 110 ? body.age : null
  const sex = body.sex === 'woman' || body.sex === 'man' ? body.sex : ''
  if (pantry && !pantry.length) return reply(400, { error: 'bad request' })
  const apiKey = (Deno.env.get('ANTHROPIC_API_KEY') || '').trim()
  if (!apiKey) return reply(503, { error: 'not_configured' })
  // Same daily limits as the label scanner (a weekly request counts as one scan).
  const gate = family
    ? await rpc('bp_scan_job', { p_code: code, p_owner_key: ownerKey })
    : await rpc('bp_scan_device', { p_device_key: deviceKey })
  if (gate === 'not_allowed') return reply(403, { error: 'not_allowed' })
  if (gate === 'limit') return reply(429, { error: 'limit' })
  if (gate === 'busy') return reply(429, { error: 'busy' })
  if (gate !== 'ok') return reply(500, { error: 'failed' })

  let res
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('RECIPE_MODEL') || Deno.env.get('SCAN_MODEL') || 'claude-sonnet-5-5',
        max_tokens: 12000, // Dec 9: 6000 ran out mid-answer for a lunch batch (stop_reason max_tokens)
        ...thinkingFor(Deno.env.get('RECIPE_MODEL') || Deno.env.get('SCAN_MODEL') || 'claude-sonnet-5-5', 'little'),
        tools: [RECIPE_TOOL],
        messages: [{ role: 'user', content: recipePrompt(meds, have, { plan, conditions, allergies, other, avoid, notes, pantry, meal, age, sex, craving }) }],
      }),
      signal: AbortSignal.timeout(120_000),
    })
  } catch (e) {
    console.error('recipe helper unreachable', String(e?.name || ''), String(e?.message || e).slice(0, 200))
    return reply(502, { error: 'failed' })
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    console.error('recipe helper error', res.status, data?.error?.type, data?.error?.message)
    return reply(502, { error: 'failed' })
  }
  await logAi('recipes', data)
  const use = Array.isArray(data?.content) ? data.content.find((c) => c.type === 'tool_use' && c.name === 'record_recipes') : null
  const recipes = use ? cleanRecipes(use.input, meds, { conditions, allergies, other, avoid, pantryMode: !!pantry, meal, max: meal ? 4 : craving ? 2 : 3 }) : []
  // How many were written and how many passed her rules (no names, no health details), to tell a thin answer from a strict check.
  console.log('recipes', craving ? 'search' : pantry ? 'kitchen' : meal || 'weekly', 'written', Array.isArray(use?.input?.recipes) ? use.input.recipes.length : 0, 'kept', recipes.length, data?.stop_reason, 'tokens', data?.usage?.output_tokens)
  // A search where nothing written could fit her rules: say so (not an error).
  if (!recipes.length && craving && use && data?.stop_reason !== 'max_tokens') return reply(200, { ok: true, recipes: [], none: true })
  if (!recipes.length) {
    const wrote = Array.isArray(data?.content) ? data.content.filter((c) => c.type === 'text').reduce((n, c) => n + String(c.text || '').length, 0) : 0
    console.error('recipe helper gave no usable recipes', data?.stop_reason, `text ${wrote} chars`, `recipes written ${Array.isArray(use?.input?.recipes) ? use.input.recipes.length : 'none'}`, craving ? 'search' : pantry ? 'kitchen' : meal || 'weekly')
    return reply(502, { error: 'failed' })
  }
  return reply(200, { ok: true, recipes })
}

// ------------------------------------------------- diet in her own words ----
// She types her health needs and food rules; Claude turns them into the checklist for her to confirm.
const DIET_TOOL = {
  name: 'record_diet',
  description: 'Record what the person said about their health and diet.',
  input_schema: {
    type: 'object',
    properties: {
      plan: { type: 'string', enum: ['mediterranean', 'dash', 'none'], description: 'An eating plan their doctor recommended, if they said so; otherwise none.' },
      conditions: { type: 'array', items: { type: 'string', enum: Object.keys(DIET_PROMPTS) }, description: 'Only conditions the person clearly said they have.' },
      allergies: { type: 'array', items: { type: 'string', enum: Object.keys(ALLERGY_NAMES) } },
      otherAllergies: { type: 'array', items: { type: 'string' }, description: 'Other food allergies, one food per item, lower case.' },
      avoid: { type: 'array', items: { type: 'string' }, description: 'Foods they do not eat or dislike (not allergies), one food per item, lower case, e.g. "pork", "mushrooms".' },
      age: { type: 'integer', description: 'Their age in years, only if they said it.' },
      sex: { type: 'string', enum: ['woman', 'man', 'unknown'], description: 'Only if they said it or it is clear (e.g. "I am a 70-year-old woman").' },
    },
    required: ['conditions', 'allergies', 'otherAllergies', 'avoid'],
  },
}

export function cleanDiet(input) {
  const words = (a) => (Array.isArray(a) ? a : []).filter((x) => typeof x === 'string')
    .map((x) => x.replace(/[^\p{L}\p{N} '-]/gu, '').trim().toLowerCase().slice(0, 30)).filter((x) => x.length >= 3).slice(0, 10)
  return {
    plan: ['mediterranean', 'dash'].includes(input?.plan) ? input.plan : 'none',
    conditions: [...new Set((Array.isArray(input?.conditions) ? input.conditions : []).filter((c) => c in DIET_PROMPTS))],
    allergies: [...new Set((Array.isArray(input?.allergies) ? input.allergies : []).filter((a) => a in ALLERGY_NAMES))],
    other: [...new Set(words(input?.otherAllergies))],
    avoid: [...new Set(words(input?.avoid))],
    ...(Number.isInteger(input?.age) && input.age >= 18 && input.age <= 110 ? { age: input.age } : {}),
    ...(input?.sex === 'woman' || input?.sex === 'man' ? { sex: input.sex } : {}),
  }
}

async function handleDiet(body) {
  const { code, ownerKey, deviceKey } = body
  const family = typeof code === 'string' && typeof ownerKey === 'string'
  const device = !family && typeof deviceKey === 'string' && deviceKey.length >= 20 && deviceKey.length <= 80
  const text = typeof body.text === 'string' ? body.text.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 500) : ''
  if ((!family && !device) || !text) return reply(400, { error: 'bad request' })
  const apiKey = (Deno.env.get('ANTHROPIC_API_KEY') || '').trim()
  if (!apiKey) return reply(503, { error: 'not_configured' })
  const gate = family
    ? await rpc('bp_scan_job', { p_code: code, p_owner_key: ownerKey })
    : await rpc('bp_scan_device', { p_device_key: deviceKey })
  if (gate === 'not_allowed') return reply(403, { error: 'not_allowed' })
  if (gate === 'limit') return reply(429, { error: 'limit' })
  if (gate === 'busy') return reply(429, { error: 'busy' })
  if (gate !== 'ok') return reply(500, { error: 'failed' })
  let res
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('RECIPE_MODEL') || Deno.env.get('SCAN_MODEL') || 'claude-sonnet-5-5',
        max_tokens: 800,
        ...thinkingFor(Deno.env.get('RECIPE_MODEL') || Deno.env.get('SCAN_MODEL') || 'claude-sonnet-5-5', 'none'),
        tools: [DIET_TOOL],
        messages: [{ role: 'user', content: `A person using a blood pressure app described their health and diet in their own words:\n"""${text}"""\nRecord it with record_diet. Only include what they actually said. Condition keys: diabetes (diabetes or prediabetes), kidney (kidney disease), heartFailure, cholesterol (high cholesterol), gout, gluten (celiac or gluten-free), chewing (trouble chewing or swallowing), vegetarian, stroke (had a stroke or mini-stroke/TIA).` }],
      }),
      signal: AbortSignal.timeout(45_000),
    })
  } catch (e) {
    console.error('diet helper unreachable', String(e?.message || e).slice(0, 200))
    return reply(502, { error: 'failed' })
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    console.error('diet helper error', res.status, data?.error?.type, data?.error?.message)
    return reply(502, { error: 'failed' })
  }
  await logAi('diet', data)
  const use = Array.isArray(data?.content) ? data.content.find((c) => c.type === 'tool_use' && c.name === 'record_diet') : null
  if (!use) return reply(502, { error: 'failed' })
  return reply(200, { ok: true, diet: cleanDiet(use.input) })
}

// ------------------------------------------------------ medicine review ----
// When her medicine list changes, her phone sends her recipes (names and ingredients only) and her
// medicine names/strengths; the helper flags recipes with a well-known food–medicine interaction.
export const REVIEW_TOOL = {
  name: 'record_review',
  description: 'Record which recipes should be left out because of a food–medicine interaction.',
  input_schema: {
    type: 'object',
    properties: {
      flagged: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'The recipe id exactly as given.' },
            reason: { type: 'string', description: 'Short plain reason, e.g. "Grapefruit can raise the level of atorvastatin."' },
          },
          required: ['id', 'reason'],
        },
      },
    },
    required: ['flagged'],
  },
}

/** Recipes sent for review: id, title, ingredient names. At most 100, short fields. */
export function cleanReviewRecipes(list) {
  const plainText = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
  return (Array.isArray(list) ? list : []).slice(0, 100).map((r) => ({
    id: plainText(r?.id, 80),
    title: plainText(r?.title, 80),
    items: (Array.isArray(r?.items) ? r.items : []).slice(0, 15).map((x) => plainText(x, 60)).filter(Boolean),
  })).filter((r) => r.id && r.title)
}

export function reviewPrompt(meds, recipes) {
  return [
    `Medicines: ${meds.join('; ')}.`,
    'Below are recipes (id, name, ingredients). Flag only recipes with a well-known, clinically meaningful food–medicine interaction with these medicines, for example: grapefruit or Seville orange with certain statins or calcium channel blockers; salt substitutes, potassium chloride or very high-potassium ingredients with ACE inhibitors, ARBs or potassium-sparing diuretics; large amounts of vitamin K–rich greens with warfarin; aged cheese or cured meats with MAOIs; black licorice with blood pressure medicines; alcohol in the recipe with medicines that warn against it.',
    'Do not flag a recipe for ordinary, moderate amounts that are generally fine. Give a short, plain reason a 70-year-old would understand.',
    'Recipes:',
    ...recipes.map((r) => `- ${r.id} | ${r.title} | ${r.items.join(', ')}`),
    'Record your answer with record_review (an empty list if nothing needs to be left out).',
  ].join('\n')
}

export function cleanReview(input, ids) {
  const ok = new Set(ids)
  const out = {}
  for (const f of Array.isArray(input?.flagged) ? input.flagged : []) {
    const id = typeof f?.id === 'string' ? f.id.trim() : ''
    if (!ok.has(id) || out[id]) continue
    out[id] = String(f?.reason ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || 'May not mix well with a medicine.'
  }
  return out
}

async function handleReview(body) {
  const { code, ownerKey, deviceKey } = body
  const family = typeof code === 'string' && typeof ownerKey === 'string'
  const device = !family && typeof deviceKey === 'string' && deviceKey.length >= 20 && deviceKey.length <= 80
  const meds = Array.isArray(body.meds) ? body.meds.filter((x) => typeof x === 'string').slice(0, 30).map((x) => x.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 80)).filter(Boolean) : []
  const recipes = cleanReviewRecipes(body.recipes)
  if ((!family && !device) || !recipes.length) return reply(400, { error: 'bad request' })
  if (!meds.length) return reply(200, { ok: true, flagged: {} })
  const apiKey = (Deno.env.get('ANTHROPIC_API_KEY') || '').trim()
  if (!apiKey) return reply(503, { error: 'not_configured' })
  const gate = family
    ? await rpc('bp_scan_job', { p_code: code, p_owner_key: ownerKey })
    : await rpc('bp_scan_device', { p_device_key: deviceKey })
  if (gate === 'not_allowed') return reply(403, { error: 'not_allowed' })
  if (gate === 'limit') return reply(429, { error: 'limit' })
  if (gate === 'busy') return reply(429, { error: 'busy' })
  if (gate !== 'ok') return reply(500, { error: 'failed' })
  let res
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('RECIPE_MODEL') || Deno.env.get('SCAN_MODEL') || 'claude-sonnet-5-5',
        max_tokens: 3000,
        tools: [REVIEW_TOOL],
        messages: [{ role: 'user', content: reviewPrompt(meds, recipes) }],
      }),
      signal: AbortSignal.timeout(60_000),
    })
  } catch (e) {
    console.error('review helper unreachable', String(e?.message || e).slice(0, 200))
    return reply(502, { error: 'failed' })
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    console.error('review helper error', res.status, data?.error?.type, data?.error?.message)
    return reply(502, { error: 'failed' })
  }
  await logAi('review', data)
  const use = Array.isArray(data?.content) ? data.content.find((c) => c.type === 'tool_use' && c.name === 'record_review') : null
  if (!use) return reply(502, { error: 'failed' })
  return reply(200, { ok: true, flagged: cleanReview(use.input, recipes.map((r) => r.id)) })
}

// ------------------------------------------------ nutrition facts backfill ----
// Recipes saved before Dec 9 have only sodium and carbs. Her phone sends them (name, servings,
// ingredients with amounts) and gets per-serving Nutrition Facts estimates back.
export const FACTS_TOOL = {
  name: 'record_facts',
  description: 'Record estimated per-serving Nutrition Facts for each recipe.',
  input_schema: {
    type: 'object',
    properties: {
      recipes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'The recipe id exactly as given.' },
            fatG: { type: 'number' }, satFatG: { type: 'number' }, cholMg: { type: 'integer' },
            fiberG: { type: 'number' }, sugarG: { type: 'number' }, addedSugarG: { type: 'number' }, proteinG: { type: 'number' },
          },
          required: ['id', 'fatG', 'satFatG', 'cholMg', 'fiberG', 'sugarG', 'addedSugarG', 'proteinG'],
        },
      },
    },
    required: ['recipes'],
  },
}

export function cleanFactsRecipes(list) {
  const t = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
  return (Array.isArray(list) ? list : []).slice(0, 40).map((r) => ({
    id: t(r?.id, 80), title: t(r?.title, 80),
    servings: Math.min(12, Math.max(1, Math.round(Number(r?.servings) || 2))),
    items: (Array.isArray(r?.items) ? r.items : []).slice(0, 15).map((x) => t(x, 90)).filter(Boolean),
  })).filter((r) => r.id && r.title && r.items.length)
}

export function factsPrompt(recipes) {
  return [
    'For each recipe below, estimate the Nutrition Facts for ONE serving from typical U.S. nutrition data for the ingredients and amounts as listed: total fat (g), saturated fat (g), cholesterol (mg), dietary fiber (g), total sugars (g), added sugars (g: honey, syrup, sugar; not the natural sugar in fruit or milk) and protein (g).',
    'Recipes (id | name | servings | ingredients):',
    ...recipes.map((r) => `- ${r.id} | ${r.title} | serves ${r.servings} | ${r.items.join('; ')}`),
    'Call record_facts right away with one entry per recipe. Do not write anything else.',
  ].join('\n')
}

export function cleanFacts(input, ids) {
  const ok = new Set(ids)
  const out = {}
  for (const f of Array.isArray(input?.recipes) ? input.recipes : []) {
    const id = typeof f?.id === 'string' ? f.id.trim() : ''
    if (!ok.has(id) || out[id]) continue
    const facts = nutritionOf(f)
    if (Object.keys(facts).length) out[id] = facts
  }
  return out
}

async function handleFacts(body) {
  const { code, ownerKey, deviceKey } = body
  const family = typeof code === 'string' && typeof ownerKey === 'string'
  const device = !family && typeof deviceKey === 'string' && deviceKey.length >= 20 && deviceKey.length <= 80
  const recipes = cleanFactsRecipes(body.recipes)
  if ((!family && !device) || !recipes.length) return reply(400, { error: 'bad request' })
  const apiKey = (Deno.env.get('ANTHROPIC_API_KEY') || '').trim()
  if (!apiKey) return reply(503, { error: 'not_configured' })
  const gate = family
    ? await rpc('bp_scan_job', { p_code: code, p_owner_key: ownerKey })
    : await rpc('bp_scan_device', { p_device_key: deviceKey })
  if (gate === 'not_allowed') return reply(403, { error: 'not_allowed' })
  if (gate === 'limit') return reply(429, { error: 'limit' })
  if (gate === 'busy') return reply(429, { error: 'busy' })
  if (gate !== 'ok') return reply(500, { error: 'failed' })
  let res
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('RECIPE_MODEL') || Deno.env.get('SCAN_MODEL') || 'claude-sonnet-5-5',
        max_tokens: 8000,
        tools: [FACTS_TOOL],
        messages: [{ role: 'user', content: factsPrompt(recipes) }],
      }),
      signal: AbortSignal.timeout(120_000),
    })
  } catch (e) {
    console.error('facts helper unreachable', String(e?.message || e).slice(0, 200))
    return reply(502, { error: 'failed' })
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    console.error('facts helper error', res.status, data?.error?.type, data?.error?.message)
    return reply(502, { error: 'failed' })
  }
  await logAi('facts', data)
  const use = Array.isArray(data?.content) ? data.content.find((c) => c.type === 'tool_use' && c.name === 'record_facts') : null
  if (!use) {
    console.error('facts helper gave no answer', data?.stop_reason)
    return reply(502, { error: 'failed' })
  }
  return reply(200, { ok: true, facts: cleanFacts(use.input, recipes.map((r) => r.id)) })
}

// --------------------------------------------------------- store finder ----
// Grocery stores near a rough spot (the phone rounds location to about half a mile) or a ZIP code.
// Data: OpenStreetMap. ZIP → place via Nominatim; stores via Overpass (3 public servers tried in turn),
// then Nominatim's own "supermarket" search as a last resort. © OpenStreetMap contributors.
const OSM_UA = 'BPDiary/1.0 (https://rnpgv784r4-alt.github.io/bp-diary)'
const OVERPASS_URLS = () => [
  Deno.env.get('OVERPASS_URL'),
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
].filter(Boolean)
const NOMINATIM = () => Deno.env.get('NOMINATIM_URL') || 'https://nominatim.openstreetmap.org/search'
const STORE_RADIUS_M = 12000 // about 7.5 miles

export function milesBetween(a, b) {
  const R = 3958.8
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

const KROGER_FAMILY = /\b(kroger|ralphs|fred meyer|king soopers|smith'?s|fry'?s|dillons|qfc|harris teeter|mariano'?s|pick ?'?n ?save|metro market|food 4 less|foods co|city market|baker'?s|gerbes|jay c|pay ?less|ruler)\b/i

/** Fast query: exact tag matches (indexed), not a regex over every shop. */
export function overpassQuery(here, radius = STORE_RADIUS_M) {
  const at = `(around:${radius},${here.lat},${here.lon})`
  return `[out:json][timeout:25];(node["shop"="supermarket"]${at};way["shop"="supermarket"]${at};node["shop"="grocery"]${at};way["shop"="grocery"]${at};node["shop"="wholesale"]${at};way["shop"="wholesale"]${at};);out center tags 80;`
}

function addStore(out, seen, here, { id, name, lat, lon, street, city, brand }) {
  name = String(name || brand || '').trim().slice(0, 60)
  lat = Number(lat)
  lon = Number(lon)
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return
  const address = [street, city].filter(Boolean).join(', ').slice(0, 100)
  const key = `${name.toLowerCase()}|${address.toLowerCase() || `${lat.toFixed(3)},${lon.toFixed(3)}`}`
  if (seen.has(key)) return
  seen.add(key)
  out.push({
    id, name, address,
    miles: Math.round(milesBetween(here, { lat, lon }) * 10) / 10,
    lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5,
    kroger: KROGER_FAMILY.test(`${name} ${brand || ''}`),
  })
}

/** Turns Overpass elements into a short, sorted, de-duplicated store list. */
export function storesFromOsm(elements, here, max = 12) {
  const seen = new Set()
  const out = []
  for (const e of Array.isArray(elements) ? elements : []) {
    const t = e?.tags || {}
    addStore(out, seen, here, {
      id: `osm-${e.type || 'n'}-${e.id}`, name: t.name, brand: t.brand,
      lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon,
      street: [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), city: t['addr:city'],
    })
  }
  return out.sort((a, b) => a.miles - b.miles).slice(0, max)
}

/** Same, from Nominatim search results (format=jsonv2, addressdetails=1). */
export function storesFromNominatim(results, here, max = 12) {
  const seen = new Set()
  const out = []
  for (const r of Array.isArray(results) ? results : []) {
    const a = r?.address || {}
    // Department stores only when they sell groceries; name searches only when they are shops.
    if (r?.type === 'department_store' && !/walmart|target|meijer|costco|sam'?s club/i.test(r?.name || '')) continue
    if (r?.category && r.category !== 'shop') continue
    addStore(out, seen, here, {
      id: `osm-${String(r.osm_type || 'n').charAt(0)}-${r.osm_id}`, name: r.name || a.shop || a.supermarket,
      lat: r.lat, lon: r.lon,
      street: [a.house_number, a.road].filter(Boolean).join(' '), city: a.city || a.town || a.village || a.suburb,
    })
  }
  return out.sort((a, b) => a.miles - b.miles).slice(0, max)
}

async function overpassStores(here) {
  const q = overpassQuery(here)
  for (const url of OVERPASS_URLS()) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': OSM_UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: `data=${encodeURIComponent(q)}`,
        signal: AbortSignal.timeout(10_000),
      })
      if (!r.ok) { console.error('store search: overpass status', url, r.status); continue }
      const data = await r.json()
      // A timed-out query still answers 200, with an empty list and a "remark".
      if (data?.remark) console.error('store search: overpass remark', url, String(data.remark).slice(0, 200))
      const stores = storesFromOsm(data?.elements, here)
      if (stores.length) return stores
      if (!data?.remark) return [] // a clean, truly empty answer
    } catch (e) {
      console.error('store search: overpass failed', url, String(e?.message || e).slice(0, 200))
    }
  }
  return null // every server failed
}

async function nominatimStores(here) {
  const d = 0.1 // about 7 miles
  const box = [here.lon - d, here.lat + d, here.lon + d, here.lat - d].join(',')
  let any = false
  const found = []
  // A store-type search needs the keyword in square brackets; plain "supermarket" only matches names.
  const queries = ['[supermarket]', '[grocery]', 'walmart']
  for (const [i, q] of queries.entries()) {
    if (i) await new Promise((ok) => setTimeout(ok, 1100)) // Nominatim allows 1 request a second
    try {
      const r = await fetch(`${NOMINATIM()}?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&limit=40&bounded=1&viewbox=${box}&countrycodes=us`, {
        headers: { 'User-Agent': OSM_UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000),
      })
      if (!r.ok) { console.error('store search: nominatim status', q, r.status); continue }
      any = true
      const list = await r.json()
      if (Array.isArray(list)) found.push(...list)
    } catch (e) {
      console.error('store search: nominatim failed', q, String(e?.message || e).slice(0, 200))
    }
    if (found.length >= 25) break
  }
  return any ? storesFromNominatim(found, here) : null
}

// Google (main, when GOOGLE_PLACES_KEY is set): Geocoding for ZIP codes, Places API (New) Nearby Search for stores.
const GOOGLE_KEY = () => (Deno.env.get('GOOGLE_PLACES_KEY') || '').trim()

async function googleZip(zip, key) {
  try {
    const r = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?components=postal_code:${zip}|country:US&key=${encodeURIComponent(key)}`, {
      signal: AbortSignal.timeout(10_000),
    })
    const d = await r.json()
    if (d?.status === 'ZERO_RESULTS') return 'none'
    const loc = d?.results?.[0]?.geometry?.location
    if (d?.status !== 'OK' || !loc) { console.error('google zip lookup', d?.status, String(d?.error_message || '').slice(0, 200)); return null }
    return { lat: Number(loc.lat), lon: Number(loc.lng) }
  } catch (e) {
    console.error('google zip lookup failed', String(e?.message || e).slice(0, 200))
    return null
  }
}

// Well-known grocery chains come first in the list (nearest first), then other stores by distance.
export const BIG_GROCERS = /\b(walmart|wal-mart|aldi|kroger|publix|schnucks|dierbergs|target|costco|sam'?s club|meijer|hy-?vee|jewel|food lion|harris teeter|safeway|albertsons|vons|ralphs|h-?e-?b|whole foods|trader joe'?s|sprouts|lidl|piggly wiggly|food city|winn-?dixie|save a lot|save-a-lot|ingles|giant|stop & shop|shoprite|wegmans|market basket|hannaford|fresh thyme|county market|fred meyer|king soopers|smith'?s|fry'?s|dillons|mariano'?s|pick ?'?n ?save|woodman'?s|festival foods|cub foods|raley'?s|winco|grocery outlet|food 4 less|bi-?lo|weis|acme|tops|price chopper|brookshire|tom thumb|randalls|lowes foods|earth fare|natural grocers|fresh market|food giant|cash saver|harps|reasor'?s|homeland|united supermarkets|stater bros|smart & final|save mart|lucky|foodland|big y|price rite|giant eagle|martin'?s|food 4 less|super 1|rouses|brookshire brothers|market street)\b/i
// Google files some supercenters (Walmart, Target, Meijer) under department or discount stores; keep only those.
const GROCERY_TYPES = ['grocery_store', 'supermarket', 'hypermarket', 'discount_supermarket', 'warehouse_store', 'food_store', 'asian_grocery_store']
const SUPERCENTERS = /\b(walmart|wal-mart|target|meijer|fred meyer|costco|sam'?s club)\b/i

/** Places API (New) results → our store list: well-known grocers first, then the rest, nearest first. */
export function storesFromGoogle(places, here, max = 16) {
  const seen = new Set()
  const out = []
  for (const p of Array.isArray(places) ? places : []) {
    const name = p?.displayName?.text || ''
    const types = Array.isArray(p?.types) ? p.types : null
    if (types && !types.some((t) => GROCERY_TYPES.includes(t)) && !SUPERCENTERS.test(name)) continue
    if (seen.has(`g-${p?.id}`)) continue
    addStore(out, seen, here, {
      id: `g-${p?.id}`, name,
      lat: p?.location?.latitude, lon: p?.location?.longitude,
      street: p?.shortFormattedAddress || '', city: '',
    })
  }
  const big = (x) => (BIG_GROCERS.test(x.name) ? 0 : 1)
  return out.sort((a, b) => big(a) - big(b) || a.miles - b.miles).slice(0, max)
}

async function googleNearby(here, key, types, rank) {
  const r = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.shortFormattedAddress,places.location,places.types',
    },
    body: JSON.stringify({
      includedTypes: types,
      maxResultCount: 20,
      rankPreference: rank,
      locationRestriction: { circle: { center: { latitude: here.lat, longitude: here.lon }, radius: STORE_RADIUS_M } },
    }),
    signal: AbortSignal.timeout(10_000),
  })
  const d = await r.json().catch(() => null)
  if (!r.ok) throw new Error(`${r.status} ${String(d?.error?.message || '').slice(0, 200)}`)
  return Array.isArray(d?.places) ? d.places : []
}

/**
 * Two searches at once: the best-known stores in the area (so Walmart, Aldi, Kroger… show up even
 * when they're a few miles away), and the nearest ones.
 */
async function googleStores(here, key) {
  const [known, near] = await Promise.allSettled([
    googleNearby(here, key, ['supermarket', 'hypermarket', 'discount_supermarket', 'warehouse_store', 'grocery_store', 'department_store', 'discount_store'], 'POPULARITY'),
    googleNearby(here, key, ['grocery_store', 'supermarket'], 'DISTANCE'),
  ])
  if (known.status === 'rejected' && near.status === 'rejected') {
    console.error('google store search failed', String(known.reason?.message || known.reason).slice(0, 200))
    return null
  }
  const list = [...(known.status === 'fulfilled' ? known.value : []), ...(near.status === 'fulfilled' ? near.value : [])]
  return storesFromGoogle(list, here)
}

async function handleStores(body) {
  let here = null
  const lat = Number(body?.lat)
  const lon = Number(body?.lon)
  if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && body?.lat !== null && body?.lon !== null) {
    here = { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 }
  } else if (typeof body?.zip === 'string' && /^\d{5}$/.test(body.zip.trim())) {
    const gkey = GOOGLE_KEY()
    const g = gkey ? await googleZip(body.zip.trim(), gkey) : null
    if (g === 'none') return reply(404, { error: 'zip_not_found' })
    if (g) here = g
    else try {
      const r = await fetch(`${NOMINATIM()}?postalcode=${body.zip.trim()}&country=us&format=json&limit=1`, {
        headers: { 'User-Agent': OSM_UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000),
      })
      if (!r.ok) { console.error('zip lookup status', r.status); return reply(502, { error: 'stores_failed' }) }
      const found = await r.json()
      if (found?.[0]) here = { lat: Number(found[0].lat), lon: Number(found[0].lon) }
    } catch (e) {
      console.error('zip lookup failed', String(e?.message || e).slice(0, 200))
      return reply(502, { error: 'stores_failed' })
    }
    if (!here) return reply(404, { error: 'zip_not_found' })
  } else {
    return reply(400, { error: 'bad request' })
  }
  // Google first when a key is set; then OpenStreetMap (Nominatim, then Overpass) as the backup.
  const gkey = GOOGLE_KEY()
  if (gkey) {
    const g = await googleStores(here, gkey)
    if (g?.length) {
      console.log('store search (google)', here.lat.toFixed(2), here.lon.toFixed(2), 'found', g.length)
      return reply(200, { ok: true, stores: g, source: 'google' })
    }
  }
  let stores = await nominatimStores(here)
  if (!stores?.length) {
    const more = await overpassStores(here)
    if (more?.length) stores = more
    else if (stores === null && more === null) return reply(502, { error: 'stores_failed' })
    else stores = stores || more || []
  }
  console.log('store search', here.lat.toFixed(2), here.lon.toFixed(2), 'found', stores.length)
  return reply(200, { ok: true, stores, source: 'osm' })
}

// ------------------------------------------------------- Kroger prices ----
// Real shelf prices and aisles for Kroger-family stores (Kroger's public API, KROGER_CLIENT_ID/SECRET).
// Other chains don't share prices with apps; the phone shows estimates for them.
let krogerToken = null // { token, until }
async function krogerAuth() {
  const id = (Deno.env.get('KROGER_CLIENT_ID') || '').trim()
  const secret = (Deno.env.get('KROGER_CLIENT_SECRET') || '').trim()
  if (!id || !secret) return null
  if (krogerToken && krogerToken.until > Date.now() + 60_000) return krogerToken.token
  const r = await fetch('https://api.kroger.com/v1/connect/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${btoa(`${id}:${secret}`)}` },
    body: 'grant_type=client_credentials&scope=product.compact',
    signal: AbortSignal.timeout(10_000),
  })
  const d = await r.json().catch(() => null)
  if (!r.ok || !d?.access_token) { console.error('kroger auth', r.status, String(d?.error_description || d?.error || '').slice(0, 200)); return null }
  krogerToken = { token: d.access_token, until: Date.now() + (Number(d.expires_in) || 1800) * 1000 }
  return krogerToken.token
}

/** Turns an ingredient line into words Kroger's product search understands. */
export function krogerTerm(item) {
  const t = String(item || '').toLowerCase()
  const salt = /no salt added|unsalted|low[- ]sodium/.test(t) ? ' no salt added' : ''
  return (t.replace(/\(.*?\)|“.*?”|".*?"/g, ' ').replace(/,.*$/, '').replace(/\b(fresh|plain|chopped|sliced|halved|grated|rinsed|cooked|optional|or frozen|frozen or fresh)\b/g, ' ')
    .replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim() + salt).slice(0, 50)
}

async function handlePrices(body) {
  const st = body?.store || {}
  const lat = Number(st.lat)
  const lon = Number(st.lon)
  const items = (Array.isArray(body?.items) ? body.items : []).filter((x) => typeof x === 'string').slice(0, 20)
  if (!items.length) return reply(400, { error: 'bad request' })
  if (!st.kroger || !Number.isFinite(lat) || !Number.isFinite(lon)) return reply(200, { ok: true, source: 'estimate' })
  let token
  try { token = await krogerAuth() } catch (e) { console.error('kroger auth failed', String(e?.message || e).slice(0, 200)) }
  if (!token) return reply(200, { ok: true, source: 'estimate' })
  const get = (path) => fetch(`https://api.kroger.com/v1${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(10_000),
  }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`kroger ${r.status}`))))
  try {
    const locs = await get(`/locations?filter.lat.near=${lat}&filter.lon.near=${lon}&filter.radiusInMiles=3&filter.limit=1`)
    const loc = locs?.data?.[0]
    if (!loc?.locationId) return reply(200, { ok: true, source: 'estimate' })
    const prices = {}
    await Promise.all(items.map(async (item) => {
      try {
        const d = await get(`/products?filter.term=${encodeURIComponent(krogerTerm(item))}&filter.locationId=${loc.locationId}&filter.limit=1`)
        const prod = d?.data?.[0]
        const it = prod?.items?.[0]
        const regular = Number(it?.price?.regular) || 0
        const promo = Number(it?.price?.promo) || 0
        if (!regular && !promo) return
        prices[item] = {
          price: promo > 0 && promo < regular ? promo : regular,
          sale: promo > 0 && promo < regular,
          aisle: String(prod?.aisleLocations?.[0]?.description || '').slice(0, 40),
          product: String(prod?.description || '').slice(0, 80),
        }
      } catch { /* leave this item as an estimate */ }
    }))
    return reply(200, { ok: true, source: 'kroger', storeName: String(loc.name || '').slice(0, 60), prices })
  } catch (e) {
    console.error('kroger prices failed', String(e?.message || e).slice(0, 200))
    return reply(200, { ok: true, source: 'estimate' })
  }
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

    if (body?.action === 'recipes') {
      return await handleRecipes(body)
    }

    if (body?.action === 'review') return await handleReview(body)
    if (body?.action === 'facts') return await handleFacts(body)
    if (body?.action === 'photo') return await handlePhoto(body)
    if (body?.action === 'photo_ai') return await handlePhotoAi(body)
    if (body?.action === 'diet') {
      return await handleDiet(body)
    }
    if (body?.action === 'prices') {
      return await handlePrices(body)
    }
    if (body?.action === 'stores') {
      return await handleStores(body)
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
        } else if (e.hold === false || severe(r) || low(r)) {
          plan.now.push(message(job.name, r, 'new'))
        } else {
          plan.hold.push(r.id)
        }
      }
      plan.now.push(...medAlerts(job.name, events.filter((e) => e.kind === 'new').map((e) => byId(e.id)).filter(Boolean), job.meds))
      const sent = await carryOut(plan, { ownerKey, name: job.name, subs, byId }, req)
      await flushDue(req).catch(() => null)
      return reply(200, { sent, held: plan.hold.length })
    }

    // She tapped "I took it" on a take-when-high medicine (Dec 16): tell family phones.
    if (body?.action === 'took') {
      const { code, ownerKey, readingId, med, at } = body
      if (typeof code !== 'string' || code.length > 40 || typeof ownerKey !== 'string' || ownerKey.length > 80 ||
          typeof readingId !== 'string' || readingId.length > 64 || typeof med !== 'string' || med.length > 120 ||
          typeof at !== 'string' || at.length > 40 || isNaN(Date.parse(at))) {
        return reply(400, { error: 'bad request' })
      }
      const job = await rpc('bp_push_job', { p_code: code, p_owner_key: ownerKey, p_ids: [readingId] })
      const r = (job?.readings || [])[0] || null
      const res = await sendToAll(job?.subs || [], job?.subs?.length ? tookMessage(job.name, med, at, r) : null, req)
      return reply(200, { ok: true, sent: res?.sent || 0 })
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

    // "Send a test to this phone" (Dec 13): proves notifications reach this phone. An address Apple says is gone is
    // removed, and the phone is told, so it shows "Turn on notifications" again.
    if (body?.action === 'ping') {
      const { code, endpoint } = body
      if (typeof code !== 'string' || code.length > 40 || typeof endpoint !== 'string' || endpoint.length > 1000) return reply(400, { error: 'bad request' })
      const job = await rpc('bp_ping_job', { p_code: code, p_endpoint: endpoint })
      if (!job) return reply(200, { ok: false, missing: true })
      if (job.limited) return reply(200, { ok: false, limited: true })
      const keys = await loadKeys()
      const origin = req.headers.get('origin') || ''
      const subject = /^https:\/\//.test(origin) ? origin : 'mailto:bp-diary@users.noreply.github.com'
      const who = String(job.name || '').trim().slice(0, 40)
      const res = await sendPush(job, { type: 'family', tag: 'bp-test', title: '✅ Notifications work on this device',
        body: who ? `You'll get ${who}'s readings and the Sunday weekly report here.` : "You'll get readings and the Sunday weekly report here." }, keys, subject).catch(() => ({ ok: false }))
      // Apple or Google refusing the address for any lasting reason (400, 403, 404, 410) means it is dead, even when
      // they don't say "gone": drop it so the phone makes a fresh one (Dec 13: three family iPhones from Dec 3 had
      // silently stopped getting notifications while their addresses stayed on the list).
      const dead = res.gone || [400, 403, 404, 410].includes(res.status)
      if (dead) await rpc('bp_push_drop', { p_endpoints: [endpoint] }).catch(() => {})
      return reply(200, { ok: !!res.ok, gone: !!dead, status: res.status || 0 })
    }

    // AI credits (Lee, Dec 14): every morning from Supabase Cron; sends from 7 AM Chicago, once a day.
    if (body?.action === 'credits_daily') {
      if (chicagoNow().getUTCHours() < 7) return reply(200, { skipped: true })
      return reply(200, await sendCredits(req, false))
    }
    // "Send a test" on the AI credits card (needs the private credits key).
    if (body?.action === 'credits_test') {
      if (typeof body.key !== 'string' || body.key.length < 20 || body.key.length > 80) return reply(400, { error: 'bad request' })
      const out = await sendCredits(req, true, body.key)
      return out ? reply(200, out) : reply(403, { error: 'not_allowed' })
    }

    // Missed reading (Lee, Dec 19): from Supabase Cron. Only sends from 10 AM (morning) and from 9 PM (evening)
    // Chicago time, once per family, day and reading, and only when no reading has come in, so it needs no key.
    if (body?.action === 'missed') {
      return reply(200, await sendMissed(req))
    }

    // A marked test of the missed-reading notice. Needs a one-time pass that only the database owner can make
    // (table missed_test), so nobody else can send it.
    if (body?.action === 'missed_test') {
      if (typeof body.pass !== 'string' || body.pass.length < 20 || body.pass.length > 80) return reply(400, { error: 'bad request' })
      const job = await rpc('bp_missed_test', { p_pass: body.pass })
      if (!job) return reply(403, { error: 'not_allowed' })
      return reply(200, await sendToAll(job.subs || [], missedTestMessage(job.name, body.session), req))
    }

    // A one-time news notice about an update. Needs a one-time pass that only the database owner can make (table
    // news_pass, which also holds the words and who gets them), so nobody else can send one.
    if (body?.action === 'news') {
      if (typeof body.pass !== 'string' || body.pass.length < 20 || body.pass.length > 80) return reply(400, { error: 'bad request' })
      const job = await rpc('bp_news', { p_pass: body.pass })
      const msg = newsMessage(job)
      if (!job || !msg) return reply(403, { error: 'not_allowed' })
      return reply(200, await sendToAll(job.subs || [], msg, req))
    }

    // Sundays from Supabase Cron (or by hand). Sends only on Sunday from 9 AM Chicago time, once a week, so it needs no key.
    if (body?.action === 'weekly') {
      return reply(200, await sendWeekly(req))
    }

    // From her phone: "Send a test to my phone" (last week's report, to her own phones only, any day).
    if (body?.action === 'weekly_test') {
      const { ownerKey } = body
      if (typeof ownerKey !== 'string' || ownerKey.length > 80) return reply(400, { error: 'bad request' })
      const now = chicagoNow()
      const wk = WEEKLY.lastWeek(now)
      const job = await rpc('bp_weekly_owner', { p_owner_key: ownerKey, p_from: WEEKLY.dayKey(WEEKLY.addDays(wk.from, -7)) })
      const msg = weeklyMessage(job?.readings, job?.name, 'owner', now)
      if (!msg) return reply(200, { ok: true, sent: 0, empty: true })
      const res = await sendToAll(job?.subs || [], msg, req)
      return reply(200, { ok: true, sent: res?.sent || 0 })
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
      // Optional (Dec 23): the family member's own note, and their day so the tip matches the text they send.
      if ((body.note != null && (typeof body.note !== 'string' || body.note.length > 400)) ||
          (body.day != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(body.day)))) {
        return reply(400, { error: 'bad request' })
      }
      const note = cleanNote(body.note)
      const day = body.day || chicagoNow().toISOString().slice(0, 10)
      const job = await rpc('bp_react_job', { p_code: code, p_follower_id: followerId, p_reading_id: readingId })
      const res = await sendToAll(job?.subs || [], job?.subs?.length ? reactedMessage(job, { note, day }) : null, req)
      return reply(200, { ...res, note: !!note, tips: true })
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

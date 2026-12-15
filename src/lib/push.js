import { supabase } from './supabase.js'
import { normCode } from './sync.js'

/*
 * Family notifications (for people who follow someone with a family code).
 * The phone gets a push subscription from its browser and registers it with the
 * family code. When the diary owner saves or edits a reading, the "notify-family"
 * server function sends a notification to every registered phone.
 * On iPhone this works only in the app added to the Home Screen (iOS 16.4 or later).
 */

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

const b64urlToBytes = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}

function fail(message) {
  return Object.assign(new Error(message), { kind: 'push' })
}

async function serverKey() {
  if (!supabase) throw fail('Family sync is not set up.')
  const { data, error } = await supabase.functions.invoke('notify-family', { body: { action: 'key' } })
  if (error || !data?.publicKey) throw fail('Notifications aren’t set up on the server yet.')
  return data.publicKey
}

async function rpc(fn, args) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw fail(error.code === '42501' ? 'This family code no longer works.' : 'Couldn’t reach the server. Try again.')
  return data
}

/** Asks permission (must be called from a tap) and returns this phone's push subscription. */
async function phoneSubscription() {
  if (!pushSupported()) {
    throw fail(isIos() && !isStandalone()
      ? 'On iPhone, open the app from your Home Screen first, then try again.'
      : 'This device or browser can’t show notifications.')
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw fail('Notifications are blocked. Allow them in Settings → Notifications → BP Diary.')
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    const key = await serverKey()
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(key) })
  }
  return sub.toJSON()
}

async function currentEndpoint() {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.ready
  return (await reg.pushManager.getSubscription())?.endpoint || null
}

/** Family member: get a notification when the diary owner saves or edits a reading. */
export async function turnOnFamilyNotifications(code) {
  const j = await phoneSubscription()
  await rpc('follow_push', { p_code: normCode(code), p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth })
  return true
}

/** Stops this phone's notifications for one family (other families it follows keep theirs). */
export async function turnOffFamilyNotifications(code) {
  const endpoint = await currentEndpoint()
  if (endpoint) await rpc('unfollow_push', { p_code: normCode(code), p_endpoint: endpoint })
}

/** Diary owner: get a notification when someone starts following. */
export async function turnOnFollowerNotices(code, ownerKey) {
  const j = await phoneSubscription()
  await rpc('owner_push', { p_code: normCode(code), p_owner_key: ownerKey, p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth })
  return true
}

export async function turnOffFollowerNotices(code, ownerKey) {
  const endpoint = await currentEndpoint()
  if (endpoint) await rpc('owner_unpush', { p_code: normCode(code), p_owner_key: ownerKey, p_endpoint: endpoint })
}

/** Best effort: tells the diary owner that someone just followed them. */
export function noticeFollowed(code, follower) {
  try {
    supabase?.functions
      .invoke('notify-family', { body: { action: 'followed', code: normCode(code), follower: follower || '' } })
      .catch(() => {})
  } catch { /* optional */ }
}

/** Weekly report on Sundays (Dec 13): is it on for this phone? null when this phone has no notifications for the family. */
export async function getWeekly(code) {
  const endpoint = await currentEndpoint()
  if (!endpoint) return null
  const on = await rpc('get_weekly', { p_code: normCode(code), p_endpoint: endpoint })
  return on === null || on === undefined ? null : !!on
}

/** Turns the Sunday weekly report on or off for this phone only. */
export async function setWeekly(code, on) {
  const endpoint = await currentEndpoint()
  if (!endpoint) throw new Error('Turn on notifications first.')
  await rpc('set_weekly', { p_code: normCode(code), p_endpoint: endpoint, p_on: !!on })
  return !!on
}

/** Her phone: send last week's report to her own phones now, to see what it looks like. Returns how many phones got it. */
export async function sendWeeklyTest(ownerKey) {
  const { data, error } = await supabase.functions.invoke('notify-family', { body: { action: 'weekly_test', ownerKey } })
  if (error) throw new Error('Couldn’t send the test. Try again.')
  if (data?.empty) throw new Error('There were no readings last week to report.')
  return data?.sent || 0
}

/*
 * Self-repair (Dec 13, 2026). An iPhone can quietly replace or drop a web app's notification address (after an iOS
 * update, re-adding the Home Screen app, or cleared website data). The server deletes an address Apple says is gone,
 * but the app only remembered that "Turn on" was once tapped, so it kept saying notifications were on while nothing
 * arrived (family reported this Dec 13). Now, whenever the app opens or comes back on screen, a phone that should get
 * notifications re-registers its current address. No address, or notifications blocked: the app says so and shows
 * "Turn on notifications" again. Nothing here asks for permission; that still needs a tap.
 */
async function liveSubscription() {
  if (!pushSupported() || Notification.permission !== 'granted') return null
  const reg = await navigator.serviceWorker.ready
  return (await reg.pushManager.getSubscription()) || null
}

/** 'ok' (re-registered), 'off' (no working notifications on this phone) or 'error' (couldn't reach the server). */
export async function repairFamilyNotifications(code) {
  try {
    const sub = await liveSubscription()
    if (!sub) return 'off'
    const j = sub.toJSON()
    await rpc('follow_push', { p_code: normCode(code), p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth })
    return 'ok'
  } catch { return 'error' }
}

export async function repairFollowerNotices(code, ownerKey) {
  try {
    const sub = await liveSubscription()
    if (!sub) return 'off'
    const j = sub.toJSON()
    await rpc('owner_push', { p_code: normCode(code), p_owner_key: ownerKey, p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth })
    return 'ok'
  } catch { return 'error' }
}

/** "Send a test to this phone": 'sent', 'gone' (this phone's address no longer works; turn on again), 'missing'
 *  (not registered for this family), 'limited' (too many tests this hour) or 'error'. */
export async function sendTestNotification(code) {
  try {
    const sub = await liveSubscription()
    if (!sub) return 'gone'
    const { data, error } = await supabase.functions.invoke('notify-family', { body: { action: 'ping', code: normCode(code), endpoint: sub.endpoint } })
    if (error) return 'error'
    if (data?.gone) { await sub.unsubscribe().catch(() => {}); return 'gone' } // let go of the dead address
    if (data?.missing) return 'missing'
    if (data?.limited) return 'limited'
    return data?.ok ? 'sent' : 'error'
  } catch { return 'error' }
}

/** "Reset notifications on this phone" (from a tap): sign off, throw away this phone's address, make a fresh one and
 *  sign up again. For a phone where the test is accepted but nothing ever shows up. */
export async function resetFamilyNotifications(code) {
  if (pushSupported()) {
    const reg = await navigator.serviceWorker.ready
    const old = await reg.pushManager.getSubscription()
    if (old) {
      await rpc('unfollow_push', { p_code: normCode(code), p_endpoint: old.endpoint }).catch(() => {})
      await old.unsubscribe().catch(() => {})
    }
  }
  return turnOnFamilyNotifications(code)
}

/** AI credits card (Lee, Dec 14): this device's push address, asking permission if needed (call from a tap). */
export const creditsSubscription = () => phoneSubscription()
/** This device's current push address, or null (no asking). */
// (gives up after 2 seconds: navigator.serviceWorker.ready never settles if the service worker can't start)
export const creditsEndpoint = () =>
  Promise.race([currentEndpoint().catch(() => null), new Promise((ok) => setTimeout(() => ok(null), 2000))])

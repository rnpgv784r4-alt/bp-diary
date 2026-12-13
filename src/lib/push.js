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
      : 'This phone or browser can’t show notifications.')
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

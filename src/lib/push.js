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

/** Asks permission (must be called from a tap) and registers this phone for the family's notifications. */
export async function turnOnFamilyNotifications(code) {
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
  const j = sub.toJSON()
  await rpc('follow_push', { p_code: normCode(code), p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth })
  return true
}

/** Stops this phone's notifications for one family (other families it follows keep theirs). */
export async function turnOffFamilyNotifications(code) {
  if (!pushSupported()) return
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  if (sub) await rpc('unfollow_push', { p_code: normCode(code), p_endpoint: sub.endpoint })
}

import { dayKey, pad, timeToday } from './dates.js'
import { latestFor } from './streak.js'
import { downloadBlob } from './share.js'

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

export const notifSupported = () => 'Notification' in window && 'serviceWorker' in navigator

/** Readings whose reminder time has passed today and that aren't logged yet. */
export function dueSessions(readings, reminders, now = new Date()) {
  const k = dayKey(now)
  return ['morning', 'evening'].filter((s) => now >= timeToday(reminders[s]) && !latestFor(readings, k, s))
}

/* ---------- Calendar (.ics): the most reliable reminder ---------- */
function icsStart(hhmm) {
  const d = new Date()
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${hhmm.replace(':', '')}00`
}

export function buildICS(reminders) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const event = (s, emoji) => [
    'BEGIN:VEVENT',
    `UID:bp-${s}-${Date.now()}@bp-diary`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${icsStart(reminders[s])}`,
    'DURATION:PT10M',
    'RRULE:FREQ=DAILY',
    `SUMMARY:${emoji} Blood pressure: ${s} reading`,
    'DESCRIPTION:Sit quietly for 5 minutes\\, then open BP Diary and log your reading.',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:Time for your ${s} blood pressure reading`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
  ]
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BP Diary//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...event('morning', '☀️'),
    ...event('evening', '🌙'),
    'END:VCALENDAR',
  ].join('\r\n')
}

export function addRemindersToCalendar(reminders) {
  const blob = new Blob([buildICS(reminders)], { type: 'text/calendar;charset=utf-8' })
  if (isIOS()) {
    // iPhone opens .ics files straight into its "Add to Calendar" screen.
    const url = URL.createObjectURL(blob)
    window.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  } else {
    downloadBlob(blob, 'blood-pressure-reminders.ics')
  }
}

/* ---------- App notifications ---------- */
async function swReady() {
  if (!('serviceWorker' in navigator)) return null
  try {
    return await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 3000))])
  } catch {
    return null
  }
}

export async function showReminder(session) {
  const title = session === 'morning' ? '☀️ Time for your morning reading' : '🌙 Time for your evening reading'
  const opts = {
    body: 'Sit quietly for 5 minutes, then log your blood pressure.',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: `bp-${session}-${dayKey()}`,
    vibrate: [200, 100, 200, 100, 200],
    data: { url: `./?log=${session}` },
  }
  const reg = await swReady()
  if (reg?.showNotification) return reg.showNotification(title, opts)
  if ('Notification' in window) new Notification(title, opts)
}

export async function requestNotifications() {
  if (!notifSupported()) return 'unsupported'
  let perm = Notification.permission
  if (perm === 'default') perm = await Notification.requestPermission()
  if (perm === 'granted') {
    // Android (installed app): lets the phone check in the background about once an hour.
    try {
      const reg = await swReady()
      if (reg && 'periodicSync' in reg) {
        const st = await navigator.permissions.query({ name: 'periodic-background-sync' })
        if (st.state === 'granted') await reg.periodicSync.register('bp-reminder', { minInterval: 3600000 })
      }
    } catch {
      /* not supported */
    }
  }
  return perm
}

/** Shares today's status (never the readings) with the service worker for background reminders. */
export async function syncStateToSW(readings, reminders) {
  if (!('caches' in window)) return
  const k = dayKey()
  const state = {
    reminders,
    day: k,
    done: { morning: !!latestFor(readings, k, 'morning'), evening: !!latestFor(readings, k, 'evening') },
  }
  try {
    const c = await caches.open('bp-state')
    await c.put('./__state.json', new Response(JSON.stringify(state), { headers: { 'Content-Type': 'application/json' } }))
  } catch {
    /* ignore */
  }
}

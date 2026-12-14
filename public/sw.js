/* BP Diary service worker: works offline and shows reminder notifications.
 * Bump VERSION whenever you publish changes so phones pick up the new version. */
const VERSION = 'bpdiary-v131'
const SHELL = ['./', './index.html', './theme-init.js', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'bp-state').map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  // Music files: let the phone stream them directly (a saved copy can't answer range requests).
  if (new URL(req.url).pathname.includes('/audio/')) return
  // Overview videos (Dec 14): same, so the player can jump to each part
  if (new URL(req.url).pathname.endsWith('.mp4')) return

  // Pages: network first so updates arrive; fall back to the saved copy when offline.
  if (req.mode === 'navigate') {
    // Always ask the server itself for the page, never the phone's 10-minute web cache (Dec 12: right after an update the
    // phone kept an old page whose files were already gone, so the app would not start until that copy ran out).
    event.respondWith(
      fetch(req.url, { cache: 'no-store', credentials: 'same-origin' })
        .then((res) => (res.redirected ? fetch(req) : res))
        .then((res) => {
          // Only the app itself is saved as the offline page (not the guide pages).
          const path = new URL(req.url).pathname
          if (res.ok && (path.endsWith('/') || path.endsWith('/index.html'))) {
            const copy = res.clone()
            caches.open(VERSION).then((c) => c.put('./index.html', copy))
          }
          return res
        })
        .catch(() => caches.match('./index.html')),
    )
    return
  }

  // Scripts, styles, icons: serve the saved copy, save new ones as they load.
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(VERSION).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})

/* ---------- Reminders ---------- */
const pad = (n) => String(n).padStart(2, '0')
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

async function readState() {
  try {
    const res = await (await caches.open('bp-state')).match('./__state.json')
    return res ? await res.json() : null
  } catch {
    return null
  }
}

async function checkReminders() {
  const state = await readState()
  if (!state?.reminders?.enabled) return
  const now = new Date()
  const today = dayKey(now)
  const done = state.day === today ? state.done : { morning: false, evening: false }

  for (const s of ['morning', 'evening']) {
    const [h, m] = state.reminders[s].split(':').map(Number)
    const due = new Date(now)
    due.setHours(h, m, 0, 0)
    // Nudge only within 3 hours after the chosen time, and only if not logged yet.
    if (now >= due && now - due < 3 * 3600e3 && !done[s]) {
      const tag = `bp-${s}-${today}`
      if ((await self.registration.getNotifications({ tag })).length) continue
      await self.registration.showNotification(
        s === 'morning' ? '☀️ Time for your morning reading' : '🌙 Time for your evening reading',
        {
          body: 'Sit quietly for 5 minutes, then log your blood pressure.',
          icon: './icons/icon-192.png',
          badge: './icons/icon-192.png',
          tag,
          vibrate: [200, 100, 200, 100, 200],
          data: { url: `./?log=${s}` },
        },
      )
    }
  }
}

// Android (installed app): the phone wakes this up roughly hourly when it can.
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'bp-reminder') event.waitUntil(checkReminders())
})

// Push messages: family notifications ("Mom logged her evening reading: 128/82").
// A push without a family message just runs the reminder check.
self.addEventListener('push', (event) => {
  let msg = null
  try { msg = event.data?.json() } catch { msg = null }
  if (!msg || msg.type !== 'family') return event.waitUntil(checkReminders())
  event.waitUntil(
    self.registration.showNotification(String(msg.title || 'BP Diary').slice(0, 80), {
      body: String(msg.body || '').slice(0, 200),
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: msg.tag ? String(msg.tag).slice(0, 64) : undefined,
      vibrate: [200, 100, 200],
      // Only a link inside the app (e.g. ./?verse=1 opens her evening verse).
      data: { url: /^\.\/(\?[a-z]+=[a-z0-9]+)?$/i.test(String(msg.url || '')) ? msg.url : './' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || './', self.registration.scope).href
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const w of wins) {
        if ('focus' in w) {
          await w.navigate(url).catch(() => {})
          return w.focus()
        }
      }
      return self.clients.openWindow(url)
    })(),
  )
})

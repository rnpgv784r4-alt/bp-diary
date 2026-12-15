import { useState } from 'react'
import {
  addRemindersToCalendar, isIOS, isStandalone, notifSupported, requestNotifications, showReminder,
} from '../lib/reminders.js'
import { btnPrimary, btnSecondary, card, iconBtn } from './ui.js'

const timeCls =
  'min-h-12 w-full rounded-2xl border-2 border-field-line bg-field px-3 text-xl font-extrabold text-ink focus:border-focus focus:outline-none'

export default function Reminders({ settings, setSettings, toast, onClose }) {
  const r = settings.reminders
  const [morning, setMorning] = useState(r.morning)
  const [evening, setEvening] = useState(r.evening)
  const [, force] = useState(0)

  const update = (patch) => setSettings((s) => ({ ...s, reminders: { ...s.reminders, ...patch } }))
  const times = () => ({ morning: morning || '08:00', evening: evening || '20:00' })

  const supported = notifSupported()
  const perm = supported ? Notification.permission : 'unsupported'
  const notifOn = r.enabled && perm === 'granted'

  let status = ''
  if (!supported) {
    status = isIOS() && !isStandalone()
      ? 'On iPhone, first add this app to your Home Screen (Share → Add to Home Screen), then open it from there to turn on notifications.'
      : 'This browser can’t show app notifications. Please use the Calendar alarms.'
  } else if (perm === 'denied') {
    status = 'Notifications are blocked for this app. You can allow them in your device’s Settings.'
  } else if (notifOn) status = '✓ Notifications are on.'

  async function toggleNotif(on) {
    if (!on) return update({ enabled: false })
    const p = await requestNotifications()
    update({ enabled: p === 'granted', configured: true, ...times() })
    if (p === 'granted') toast('Notifications turned on')
    force((n) => n + 1)
  }

  function calendar() {
    update({ ...times(), calendarAdded: true, configured: true })
    addRemindersToCalendar(times())
    if (!isIOS()) toast('Open the downloaded file to add the alarms')
  }

  function save() {
    update({ ...times(), configured: true })
    toast('Reminder times saved')
    onClose()
  }

  return (
    <section aria-labelledby="rem-h">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 id="rem-h" tabIndex={-1} className="m-0 text-2xl font-extrabold">⏰ Reminders</h1>
        <button type="button" onClick={onClose} aria-label="Close reminders" className={iconBtn}>✕</button>
      </div>
      <p>Pick the times you&rsquo;d like a gentle nudge to take your reading.</p>

      <div className={`${card} mb-4 space-y-3`}>
        <div>
          <label htmlFor="t-m" className="mb-1 block text-lg font-extrabold">☀️ Morning</label>
          <input id="t-m" type="time" className={timeCls} value={morning} onChange={(e) => setMorning(e.target.value)} />
        </div>
        <div>
          <label htmlFor="t-e" className="mb-1 block text-lg font-extrabold">🌙 Evening</label>
          <input id="t-e" type="time" className={timeCls} value={evening} onChange={(e) => setEvening(e.target.value)} />
        </div>
      </div>

      <div className={`${card} mb-4`}>
        <h2 className="mb-1 text-lg font-extrabold">1. Device calendar alarms (most reliable)</h2>
        <p>Adds two daily repeating reminders to your device&rsquo;s Calendar. They ring every day, even when this app is closed.</p>
        <button type="button" className={btnPrimary} onClick={calendar}>📅 Add Reminders to My Calendar</button>
        <p className="mb-0 mt-3 text-base text-ink-soft">
          Then tap <b>Add All</b> (iPhone) or open the file with your Calendar app. If you change the times later,
          delete the old &ldquo;Blood pressure&rdquo; events first.
        </p>
      </div>

      <div className={`${card} mb-4`}>
        <h2 className="mb-2 text-lg font-extrabold">2. App notifications</h2>
        <label htmlFor="notif" className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-lg font-extrabold">
          <span>Notify me from this app</span>
          <input id="notif" type="checkbox" className="size-8 accent-brand" checked={notifOn} disabled={!supported}
            onChange={(e) => toggleNotif(e.target.checked)} />
        </label>
        {status && <p className="text-base text-ink-soft">{status}</p>}
        <p className="rounded-2xl border-2 border-due/50 bg-due-bg p-3 text-due-ink text-base">
          These arrive when the app is open or was used recently. Your device may delay them when the app is closed,
          so the <b>Calendar alarms</b> are your best everyday reminder.
        </p>
        <button type="button" className={btnSecondary} disabled={!supported || perm === 'denied'}
          onClick={async () => {
            if (Notification.permission !== 'granted') await toggleNotif(true)
            if (Notification.permission === 'granted') {
              await showReminder(new Date().getHours() < 15 ? 'morning' : 'evening')
              toast('Test notification sent')
            }
          }}>
          🔔 Send a Test Notification
        </button>
      </div>

      <button type="button" className={btnPrimary} onClick={save}>Save Reminder Times</button>
    </section>
  )
}

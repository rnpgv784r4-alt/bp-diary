import { useState } from 'react'
import { useStoredState } from '../lib/storage.js'
import { turnOffFamilyNotifications, turnOnFamilyNotifications } from '../lib/push.js'
import { btnPrimary } from './ui.js'
import WeeklySwitch from './WeeklySwitch.jsx'

/** On a family member's phone: get a notification whenever they save or change a reading. */
export default function FamilyAlerts({ code, storageKey, name, toast }) {
  const [on, setOn] = useStoredState(storageKey, false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const who = name || 'they'

  async function toggle() {
    setBusy(true)
    setError('')
    try {
      if (on) {
        await turnOffFamilyNotifications(code)
        setOn(false)
        toast('Notifications turned off')
      } else {
        await turnOnFamilyNotifications(code)
        setOn(true)
        toast('Notifications turned on')
      }
    } catch (e) {
      setError(e.message || 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="alerts-h" className="rounded-3xl bg-card p-5 elev">
      <h2 id="alerts-h" className="m-0 text-xl font-extrabold">
        {on ? 'Notifications are on' : `Get notified when ${who} logs a reading`}
      </h2>
      <p className="m-0 mt-1 text-lg text-ink-soft">
        {on
          ? `This phone will buzz when ${who} saves or changes a reading.`
          : 'A notification shows the numbers as soon as they’re saved, and again if they’re changed.'}
      </p>
      {error && <p role="alert" className="m-0 mt-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}
      <button type="button" onClick={toggle} disabled={busy}
        className={on
          ? 'mt-3 min-h-12 px-1 text-lg font-bold text-brand-ink underline underline-offset-4 disabled:opacity-60'
          : `${btnPrimary} mt-4 disabled:opacity-60`}>
        {busy ? 'One moment…' : on ? 'Turn off notifications' : 'Turn on notifications'}
      </button>
      {on && <WeeklySwitch code={code} name={name} toast={toast} />}
    </section>
  )
}

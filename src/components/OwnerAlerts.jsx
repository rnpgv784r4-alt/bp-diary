import { useEffect, useState } from 'react'
import { repairFollowerNotices, turnOffFollowerNotices, turnOnFollowerNotices } from '../lib/push.js'
import { useStoredState } from '../lib/storage.js'
import WeeklySwitch from './WeeklySwitch.jsx'

const why = (e) =>
  e?.kind === 'offline' ? 'You’re offline. Connect to the internet and try again.'
    : e?.kind === 'push' ? e.message
      : 'Something went wrong. Please try again.'

/**
 * Her notifications on Me, above Appearance (Lee, Dec 13; moved here from Family sharing):
 * "someone started following you", and the Sunday weekly report with its test send.
 */
export default function OwnerAlerts({ fam, alertsKey, toast }) {
  const [on, setOn] = useStoredState(alertsKey, false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Her phone may have lost its notifications since "Turn on" was tapped: re-register, or show "Turn on" again (Dec 13)
  useEffect(() => {
    if (!on || !fam.sync?.code || !fam.sync?.ownerKey) return undefined
    let live = true
    repairFollowerNotices(fam.sync.code, fam.sync.ownerKey).then((r) => { if (live && r === 'off') setOn(false) })
    return () => { live = false }
  }, [fam.sync?.code]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async () => {
    setBusy(true); setError('')
    try {
      if (on) { await turnOffFollowerNotices(fam.sync.code, fam.sync.ownerKey); setOn(false); toast('Notifications off') }
      else { await turnOnFollowerNotices(fam.sync.code, fam.sync.ownerKey); setOn(true); toast('Notifications on') }
    } catch (e) { setError(why(e)) } finally { setBusy(false) }
  }

  return (
    <section aria-labelledby="owner-alerts-h" data-testid="owner-alerts" className="mb-3 rounded-3xl bg-card p-5 elev">
      <h2 id="owner-alerts-h" className="m-0 text-xl font-extrabold">Notifications</h2>
      <p className="m-0 mt-1 text-lg text-ink-soft">
        {on ? 'This phone is told when someone follows you, and gets your weekly report on Sundays.'
          : 'Turn on to be told when someone follows you, and to get your weekly report on Sundays.'}
      </p>
      {error && <p role="alert" className="m-0 mt-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}
      <button type="button" onClick={toggle} disabled={busy}
        className="mt-2 min-h-12 px-1 text-lg font-bold text-brand-ink underline underline-offset-4 disabled:opacity-60">
        {busy ? 'One moment…' : on ? 'Turn off notifications' : 'Turn on notifications'}
      </button>
      {on && <WeeklySwitch code={fam.sync.code} ownerKey={fam.sync.ownerKey} toast={toast} />}
    </section>
  )
}

import { useEffect, useState } from 'react'
import { repairFollowerNotices, turnOffFollowerNotices, turnOnFollowerNotices } from '../lib/push.js'
import { useStoredState } from '../lib/storage.js'
import WeeklySwitch from './WeeklySwitch.jsx'
import Fold from './Fold.jsx'

const why = (e) =>
  e?.kind === 'offline' ? 'You’re offline. Connect to the internet and try again.'
    : e?.kind === 'push' ? e.message
      : 'Something went wrong. Please try again.'

/**
 * Her notifications on Me, above Appearance (Lee, Dec 13; moved here from Family sharing):
 * "someone started following you", and the Sunday weekly report with its test send.
 * Opens and closes (Lee, Dec 13); it opens by itself when notifications stopped working.
 */
export default function OwnerAlerts({ fam, alertsKey, toast }) {
  const [on, setOn] = useStoredState(alertsKey, false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [stopped, setStopped] = useStoredState(`${alertsKey}.stopped`, false)
  // Her phone may have lost its notifications since "Turn on" was tapped: re-register, or show "Turn on" again (Dec 13)
  useEffect(() => {
    if (!on || !fam.sync?.code || !fam.sync?.ownerKey) return undefined
    let live = true
    repairFollowerNotices(fam.sync.code, fam.sync.ownerKey).then((r) => { if (live && r === 'off') { setOn(false); setStopped(true) } })
    return () => { live = false }
  }, [fam.sync?.code]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async () => {
    setBusy(true); setError('')
    try {
      if (on) { await turnOffFollowerNotices(fam.sync.code, fam.sync.ownerKey); setOn(false); toast('Notifications off') }
      else { await turnOnFollowerNotices(fam.sync.code, fam.sync.ownerKey); setOn(true); setStopped(false); toast('Notifications on') }
    } catch (e) { setError(why(e)) } finally { setBusy(false) }
  }

  return (
    <Fold id="me-owner-alerts" headingId="owner-alerts-h" title="Notifications" forceOpen={stopped && !on}
      summary={stopped && !on
        ? <span className="font-bold text-s1-ink">Stopped working on this device. Tap to fix.</span>
        : on ? 'On for this device' : 'Off'}>
      <div data-testid="owner-alerts" className="pt-4">
      <p className="m-0 text-lg text-ink-soft">
        {on ? 'This device is told when someone follows you, and gets your weekly report on Sundays.'
          : 'Turn on to be told when someone follows you, and to get your weekly report on Sundays.'}
      </p>
      {stopped && !on && (
        <p role="status" className="m-0 mt-3 rounded-2xl bg-s1-bg p-3 font-bold text-s1-ink">
          Notifications stopped working on this device. Tap the button to turn them on again.
        </p>
      )}
      {error && <p role="alert" className="m-0 mt-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}
      <button type="button" onClick={toggle} disabled={busy}
        className="mt-2 min-h-12 px-1 text-lg font-bold text-brand-ink underline underline-offset-4 disabled:opacity-60">
        {busy ? 'One moment…' : on ? 'Turn off notifications' : 'Turn on notifications'}
      </button>
      {on && <WeeklySwitch code={fam.sync.code} ownerKey={fam.sync.ownerKey} toast={toast} />}
      </div>
    </Fold>
  )
}

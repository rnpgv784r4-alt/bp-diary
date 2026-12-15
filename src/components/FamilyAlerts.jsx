import { useEffect, useState } from 'react'
import { useStoredState } from '../lib/storage.js'
import { repairFamilyNotifications, resetFamilyNotifications, sendTestNotification, turnOffFamilyNotifications, turnOnFamilyNotifications } from '../lib/push.js'
import { btnPrimary } from './ui.js'
import WeeklySwitch from './WeeklySwitch.jsx'
import Fold from './Fold.jsx'

const STOPPED = (k) => `${k}.stopped` // set when this device's notifications were found dead, so a closed card still says so

/**
 * On a family member's phone: get a notification whenever they save or change a reading.
 * folded (Me tab, Lee Dec 13): opens and closes; it opens by itself when notifications stopped working.
 */
export default function FamilyAlerts({ code, storageKey, name, toast, folded = false }) {
  const [on, setOn] = useStoredState(storageKey, false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const who = name || 'they'
  const [stopped, setStopped] = useStoredState(STOPPED(storageKey), false)
  const [tested, setTested] = useState(false) // a test was sent: offer the reset in case it never shows up
  // The phone may have lost its notifications since "Turn on" was tapped: check, re-register, or say so (Dec 13)
  useEffect(() => {
    if (!on) return undefined
    let live = true
    repairFamilyNotifications(code).then((r) => { if (live && r === 'off') { setOn(false); setStopped(true) } })
    return () => { live = false }
  }, [code]) // eslint-disable-line react-hooks/exhaustive-deps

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
        setStopped(false)
        toast('Notifications turned on')
      }
    } catch (e) {
      setError(e.message || 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const lead = on ? 'Notifications are on' : `Get notified when ${who} logs a reading`
  const body = (
    <>
      {folded
        ? <p className="m-0 pt-4 text-lg font-bold">{lead}</p>
        : <h2 id="alerts-h" className="m-0 text-xl font-extrabold">{lead}</h2>}
      <p className="m-0 mt-1 text-lg text-ink-soft">
        {on
          ? `This device will buzz when ${who} saves or changes a reading.`
          : 'A notification shows the numbers as soon as they’re saved, and again if they’re changed.'}
      </p>
      {stopped && !on && (
        <p role="status" className="m-0 mt-3 rounded-2xl bg-s1-bg p-3 font-bold text-s1-ink">
          Notifications stopped working on this device. Tap the button to turn them on again.
        </p>
      )}
      {error && <p role="alert" className="m-0 mt-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}
      <button type="button" onClick={toggle} disabled={busy}
        className={on
          ? 'mt-3 min-h-12 px-1 text-lg font-bold text-brand-ink underline underline-offset-4 disabled:opacity-60'
          : `${btnPrimary} mt-4 disabled:opacity-60`}>
        {busy ? 'One moment…' : on ? 'Turn off notifications' : 'Turn on notifications'}
      </button>
      {on && (
        <button type="button" disabled={busy}
          className="mt-1 block min-h-11 text-base font-bold text-brand-ink underline underline-offset-4 disabled:opacity-60"
          onClick={async () => {
            setBusy(true); setError('')
            const r = await sendTestNotification(code)
            setBusy(false)
            if (r === 'sent') { toast('Test sent. It should arrive in a few seconds.'); setTested(true) }
            else if (r === 'gone' || r === 'missing') { setOn(false); setStopped(true) }
            else setError(r === 'limited' ? 'That’s enough tests for now. Try again in an hour.' : 'Couldn’t reach the server. Try again.')
          }}>
          Send a test to this device
        </button>
      )}
      {on && tested && (
        <div className="mt-2 rounded-2xl bg-sunk p-3">
          <p className="m-0 text-base">Nothing showed up within a minute? Make a fresh start for this device:</p>
          <button type="button" disabled={busy}
            className={`${btnPrimary} mt-2 disabled:opacity-60`}
            onClick={async () => {
              setBusy(true); setError('')
              try {
                await resetFamilyNotifications(code)
                setTested(false)
                const r = await sendTestNotification(code)
                toast(r === 'sent' ? 'Notifications reset. A new test is on its way.' : 'Notifications reset')
              } catch (e) { setError(e.message || 'Something went wrong. Try again.') } finally { setBusy(false) }
            }}>
            Reset notifications on this device
          </button>
          <p className="m-0 mt-2 text-base text-ink-soft">Still nothing after that? Check Settings → Notifications → BP Diary, and any Focus mode.</p>
        </div>
      )}
      {on && <WeeklySwitch code={code} name={name} toast={toast} />}
    </>
  )
  if (folded) {
    const summary = stopped && !on
      ? <span className="font-bold text-s1-ink">Stopped working on this device. Tap to fix.</span>
      : on ? 'On for this device' : 'Off'
    return (
      <Fold id="me-alerts" headingId="alerts-h" title="Notifications" summary={summary} forceOpen={stopped && !on} className="">
        {body}
      </Fold>
    )
  }
  return <section aria-labelledby="alerts-h" className="rounded-3xl bg-card p-5 elev">{body}</section>
}

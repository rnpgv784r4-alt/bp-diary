import { useEffect, useState } from 'react'
import { getWeekly, sendWeeklyTest, setWeekly } from '../lib/push.js'

/**
 * "Weekly report on Sundays" for this phone (Lee, Dec 13). Shown only where this phone already gets notifications
 * for the family. On by default. Her own phone also gets "Send a test to my phone".
 */
export default function WeeklySwitch({ code, ownerKey, name, toast }) {
  const [on, setOn] = useState(null) // null = still checking, or this phone has no notifications for the family
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    getWeekly(code).then((v) => live && setOn(v)).catch(() => live && setOn(null))
    return () => { live = false }
  }, [code])

  if (on === null) return null
  const run = async (fn) => {
    setBusy(true); setError('')
    try { await fn() } catch (e) { setError(e.message || 'Something went wrong. Try again.') } finally { setBusy(false) }
  }
  const who = ownerKey ? 'your' : `${name ? `${name}'s` : 'her'}`

  return (
    <div className="mt-3 rounded-2xl bg-sunk p-4">
      <label className="flex min-h-12 items-center justify-between gap-3">
        <span>
          <span className="block text-lg font-bold">Weekly report on Sundays</span>
          <span className="block text-base text-ink-soft">At 9 AM: {who} week, and whether to call the doctor</span>
        </span>
        <input type="checkbox" role="switch" checked={on} disabled={busy} aria-checked={on}
          className="h-7 w-12 shrink-0 accent-[var(--c-brand)]"
          onChange={(e) => { const v = e.target.checked; run(async () => { setOn(await setWeekly(code, v)); toast?.(v ? 'Weekly report on' : 'Weekly report off') }) }} />
      </label>
      {ownerKey && on && (
        <button type="button" disabled={busy}
          className="mt-1 min-h-11 text-base font-bold text-brand-ink underline underline-offset-4 disabled:opacity-60"
          onClick={() => run(async () => { const n = await sendWeeklyTest(ownerKey); toast?.(n ? 'Test sent to your device' : 'No device to send to yet') })}>
          Send a test to my device
        </button>
      )}
      {error && <p role="alert" className="m-0 mt-2 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}
    </div>
  )
}

import { useState } from 'react'
import { turnOffFollowerNotices, turnOnFollowerNotices } from '../lib/push.js'
import WeeklySwitch from './WeeklySwitch.jsx'
import { useStoredState } from '../lib/storage.js'
import { fmtCode } from '../lib/sync.js'
import SyncBadge from './SyncBadge.jsx'
import { btnPrimary, btnSecondary, card } from './ui.js'

const why = (e) =>
  e?.kind === 'offline' ? 'You’re offline. Connect to the internet and try again.'
    : e?.kind === 'push' ? e.message
      : 'Something went wrong. Please try again.'

/**
 * "Family sharing" card on the Me tab.
 * Owner: turn sharing on/off, see + share the code, make a new code.
 * Follower: shows whose diary this is, refresh, stop following.
 */
export default function FamilySharing({ fam, name, toast, onStopFollowing, alertsKey, onShareCode }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [followAlerts, setFollowAlerts] = useStoredState(alertsKey || 'bpdiary.ownerAlerts.unused', false)
  if (!fam.available) return null

  const run = async (fn, ok) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      if (ok) toast(ok)
    } catch (e) {
      setError(why(e))
    } finally {
      setBusy(false)
    }
  }

  /* ---------- Family member's phone (view only) ---------- */
  if (fam.following) {
    return (
      <div className={`${card} mb-5`}>
        <h2 className="mb-1 text-xl font-extrabold">Family sharing</h2>
        <p className="mb-3 text-base text-ink-soft">
          You&rsquo;re viewing {name ? `${name}’s` : 'a family member’s'} readings. View only: readings can only be added on their phone.
        </p>
        <SyncBadge status={fam.status} className="mb-3" />
        {fam.status.state === 'invalid' && (
          <p className="mb-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{fam.status.message}</p>
        )}
        <div className="space-y-3">
          <button type="button" className={btnSecondary} disabled={busy} onClick={() => run(fam.refresh, 'Up to date')}>
            Refresh now
          </button>
          <button type="button" className={btnSecondary} onClick={onStopFollowing}>
            Stop following
          </button>
        </div>
      </div>
    )
  }

  /* ---------- Mom's phone ---------- */
  const code = fam.sync?.code ? fmtCode(fam.sync.code) : ''

  const shareCode = () => onShareCode?.()

  if (!fam.sharing) {
    return (
      <div className={`${card} mb-5`}>
        <h2 className="mb-1 text-xl font-extrabold">Family sharing</h2>
        <p className="mb-4 text-base text-ink-soft">
          Let people you trust see your readings and your doctors&rsquo; names and phone numbers on their own phone. They can look, but can&rsquo;t change anything.
        </p>
        {error && <p role="alert" className="mb-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => run(fam.enable, 'Family sharing is on')}>
          {busy ? 'Turning on…' : 'Turn on family sharing'}
        </button>
      </div>
    )
  }

  return (
    <div className={`${card} mb-5`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-xl font-extrabold">Family sharing</h2>
        <SyncBadge status={fam.status} pending={fam.pending} />
      </div>
      <p className="mb-3 text-base text-ink-soft">Give this code only to people you trust. Anyone with it can see your readings and your doctors.</p>

      <div className="mb-4 rounded-2xl border-2 border-dashed border-line-strong bg-sunk p-4 text-center">
        <span className="block text-base font-semibold text-ink-soft">Your family code</span>
        <span className="block select-all text-[1.9rem] font-extrabold tracking-wider" aria-label={`Family code ${code.split('').join(' ')}`}>
          {code}
        </span>
      </div>

      {error && <p role="alert" className="mb-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}

      <p className="mb-4 text-base text-ink-soft">
        &ldquo;Share the code&rdquo; sends an invite with simple joining steps, then your code as a second message.{' '}
        <a href="./family-guide.html" target="_blank" rel="noopener" className="font-bold text-brand-ink underline underline-offset-4">
          See what they&rsquo;ll be asked to do
        </a>
      </p>

      <div className="space-y-3">
        <button type="button" className={btnPrimary} onClick={shareCode}>Share the code</button>
        {alertsKey && (
          <div className="rounded-2xl border-2 border-sage/40 bg-sunk p-4">
            <p className="m-0 text-lg font-bold text-sage-ink">
              {followAlerts ? 'You’ll be told when someone follows' : 'Get a notification when someone follows you'}
            </p>
            <button type="button" disabled={busy}
              className="mt-1 min-h-11 text-base font-bold text-sage-ink underline underline-offset-4 disabled:opacity-60"
              onClick={() => run(async () => {
                if (followAlerts) {
                  await turnOffFollowerNotices(fam.sync.code, fam.sync.ownerKey)
                  setFollowAlerts(false)
                } else {
                  await turnOnFollowerNotices(fam.sync.code, fam.sync.ownerKey)
                  setFollowAlerts(true)
                }
              }, followAlerts ? 'Follow notifications off' : 'Follow notifications on')}>
              {followAlerts ? 'Turn off' : 'Turn on'}
            </button>
            {followAlerts && <WeeklySwitch code={fam.sync.code} ownerKey={fam.sync.ownerKey} toast={toast} />}
          </div>
        )}
        <button type="button" className={btnSecondary} disabled={busy}
          onClick={() => window.confirm('Make a new code? The old code will stop working, and family will need the new one.') &&
            run(fam.rotate, 'New code made')}>
          Make a new code
        </button>
        <button type="button" className={btnSecondary} disabled={busy}
          onClick={() => window.confirm('Stop sharing? Your readings will be removed from the family copy. They stay on this phone.') &&
            run(async () => { await fam.disable(); setFollowAlerts(false) }, 'Family sharing is off')}>
          Stop sharing
        </button>
      </div>
    </div>
  )
}

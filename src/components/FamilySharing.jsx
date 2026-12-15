import { useState } from 'react'
import { fmtCode } from '../lib/sync.js'
import SyncBadge from './SyncBadge.jsx'
import Fold from './Fold.jsx'
import { btnPrimary, btnSecondary, card } from './ui.js'

const why = (e) =>
  e?.kind === 'offline' ? 'You’re offline. Connect to the internet and try again.'
    : e?.kind === 'push' ? e.message
      : 'Something went wrong. Please try again.'

// Closed: just "Family sharing" + a short summary. Open: the same card contents as before.
function Shell({ folded, summary, badge, children }) {
  if (folded) {
    return (
      <Fold id="me-family" headingId="family-h" title="Family sharing" summary={summary} className="mb-5">
        <div className="pt-4">{badge}{children}</div>
      </Fold>
    )
  }
  return (
    <div className={`${card} mb-5`}>
      {badge ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="m-0 text-xl font-extrabold">Family sharing</h2>
          {badge}
        </div>
      ) : <h2 className="mb-1 text-xl font-extrabold">Family sharing</h2>}
      {children}
    </div>
  )
}

/**
 * "Family sharing" card on the Me tab.
 * Owner: turn sharing on/off, see + share the code, make a new code.
 * Follower: shows whose diary this is, refresh, stop following.
 * On Me it opens and closes (Lee, Dec 13); the summary says whether it's on.
 */
export default function FamilySharing({ fam, name, toast, onStopFollowing, alertsKey, onShareCode, folded = true }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
      <Shell folded={folded} summary={`Viewing ${name ? `${name}’s` : 'a family member’s'} readings`}>
        <p className="mb-3 text-base text-ink-soft">
          You&rsquo;re viewing {name ? `${name}’s` : 'a family member’s'} readings. View only: readings can only be added on their device.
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
      </Shell>
    )
  }

  /* ---------- Mom's phone ---------- */
  const code = fam.sync?.code ? fmtCode(fam.sync.code) : ''

  const shareCode = () => onShareCode?.()

  if (!fam.sharing) {
    return (
      <Shell folded={folded} summary="Off">
        <p className="mb-4 text-base text-ink-soft">
          Let people you trust see your readings and your doctors&rsquo; names and phone numbers on their own device. They can look, but can&rsquo;t change anything.
        </p>
        {error && <p role="alert" className="mb-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => run(fam.enable, 'Family sharing is on')}>
          {busy ? 'Turning on…' : 'Turn on family sharing'}
        </button>
      </Shell>
    )
  }

  return (
    <Shell folded={folded} summary="On" badge={<SyncBadge status={fam.status} pending={fam.pending} className={folded ? 'mb-3' : ''} />}>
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
          // Her notifications moved to their own card on Me, above Appearance (Lee, Dec 13)
          <p className="m-0 rounded-2xl bg-sunk p-4 text-base text-ink-soft">
            Notifications for new followers and your Sunday weekly report are now in their own card on Me, above Appearance.
          </p>
        )}
        <button type="button" className={btnSecondary} disabled={busy}
          onClick={() => window.confirm('Make a new code? The old code will stop working, and family will need the new one.') &&
            run(fam.rotate, 'New code made')}>
          Make a new code
        </button>
        <button type="button" className={btnSecondary} disabled={busy}
          onClick={() => window.confirm('Stop sharing? Your readings will be removed from the family copy. They stay on this device.') &&
            run(fam.disable, 'Family sharing is off')}>
          Stop sharing
        </button>
      </div>
    </Shell>
  )
}

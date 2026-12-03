import { useState } from 'react'
import { appUrl, copyText } from '../lib/share.js'
import { fmtCode } from '../lib/sync.js'
import SyncBadge from './SyncBadge.jsx'
import { btnPrimary, btnSecondary, card } from './ui.js'

const why = (e) =>
  e?.kind === 'offline' ? 'You’re offline. Connect to the internet and try again.' : 'Something went wrong. Please try again.'

/**
 * "Family sharing" card on the Me tab.
 * Owner: turn sharing on/off, see + share the code, make a new code.
 * Follower: shows whose diary this is, refresh, stop following.
 */
export default function FamilySharing({ fam, name, toast, onStopFollowing }) {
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

  async function shareCode() {
    const app = appUrl()
    const text =
      `${name ? `${name} invited you` : 'You’re invited'} to follow their blood pressure diary in My BP Diary.\n\n` +
      `Family code: ${code}\n\n` +
      `How to join:\n` +
      `1. Open ${app} (on iPhone use Safari) and add it to your Home Screen.\n` +
      `2. Open it from the Home Screen and tap your name at the top.\n` +
      `3. Tap “Follow with a family code”, paste the code, and tap Follow.\n` +
      `4. Tap “Turn on notifications” to hear about each new reading.\n\n` +
      `Full step-by-step guide: ${new URL('family-guide.html', app).href}\n\n` +
      `Please keep this code private.`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'My BP Diary family code', text })
        return
      } catch (e) {
        if (e?.name === 'AbortError') return
      }
    }
    toast((await copyText(text)) ? 'Code copied. Paste it into a message.' : code)
  }

  if (!fam.sharing) {
    return (
      <div className={`${card} mb-5`}>
        <h2 className="mb-1 text-xl font-extrabold">Family sharing</h2>
        <p className="mb-4 text-base text-ink-soft">
          Let people you trust see your readings on their own phone. They can look, but can&rsquo;t change anything.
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
      <p className="mb-3 text-base text-ink-soft">Give this code only to people you trust. Anyone with it can see your readings.</p>

      <div className="mb-4 rounded-2xl border-2 border-dashed border-line-strong bg-sunk p-4 text-center">
        <span className="block text-base font-semibold text-ink-soft">Your family code</span>
        <span className="block select-all text-[1.9rem] font-extrabold tracking-wider" aria-label={`Family code ${code.split('').join(' ')}`}>
          {code}
        </span>
      </div>

      {error && <p role="alert" className="mb-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}

      <p className="mb-4 text-base text-ink-soft">
        &ldquo;Share the code&rdquo; sends the code with simple joining steps.{' '}
        <a href="./family-guide.html" target="_blank" rel="noopener" className="font-bold text-brand underline underline-offset-4">
          See what they&rsquo;ll be asked to do
        </a>
      </p>

      <div className="space-y-3">
        <button type="button" className={btnPrimary} onClick={shareCode}>Share the code</button>
        <button type="button" className={btnSecondary} disabled={busy}
          onClick={() => window.confirm('Make a new code? The old code will stop working, and family will need the new one.') &&
            run(fam.rotate, 'New code made')}>
          Make a new code
        </button>
        <button type="button" className={btnSecondary} disabled={busy}
          onClick={() => window.confirm('Stop sharing? Your readings will be removed from the family copy. They stay on this phone.') &&
            run(fam.disable, 'Family sharing is off')}>
          Stop sharing
        </button>
      </div>
    </div>
  )
}

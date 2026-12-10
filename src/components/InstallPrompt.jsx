import { useEffect, useState } from 'react'
import { isIOS, isStandalone } from '../lib/reminders.js'
import { readJSON, writeJSON } from '../lib/storage.js'

const KEY = 'bpdiary.installHintDismissed.v1'

/**
 * Gentle nudge to add the app to the Home Screen. On iPhone this also protects her
 * readings: Safari can clear website data that isn't used for a while, but not data
 * belonging to a Home Screen app.
 */
export default function InstallPrompt() {
  const [deferred, setDeferred] = useState(null)
  const [hidden, setHidden] = useState(() => isStandalone() || readJSON(KEY, 0) > Date.now())

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault()
      setDeferred(e)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (hidden) return null

  const dismiss = () => {
    writeJSON(KEY, Date.now() + 7 * 86400000) // ask again in a week
    setHidden(true)
  }

  return (
    <div className="mb-5 rounded-3xl border-2 border-brand-line bg-brand-soft p-4">
      <p className="mb-2 text-lg font-extrabold">📲 Add this app to your Home Screen</p>
      {isIOS() ? (
        <p className="mb-3 text-base">
          Tap the <b>Share</b> button <span aria-hidden="true">(□↑)</span> at the bottom of Safari, then <b>Add to Home Screen</b>.
          This keeps your readings safe and makes the app one tap away.
        </p>
      ) : (
        <p className="mb-3 text-base">It keeps your readings safe and puts the app one tap away.</p>
      )}
      <div className="flex gap-3">
        {deferred && (
          <button type="button" onClick={async () => { deferred.prompt(); await deferred.userChoice; setDeferred(null); setHidden(true) }}
            className="flex min-h-12 flex-1 items-center justify-center rounded-2xl border-[3px] border-brand-ink bg-brand px-4 font-extrabold text-on-brand">
            Install App
          </button>
        )}
        <button type="button" onClick={dismiss}
          className="flex min-h-12 flex-1 items-center justify-center rounded-2xl border-[3px] border-line-strong bg-card px-4 font-extrabold text-ink">
          Not now
        </button>
      </div>
    </div>
  )
}

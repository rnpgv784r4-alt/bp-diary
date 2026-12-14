import { useState } from 'react'
import { homeScreenKind, inAppBrowser, skipGate } from '../lib/onboard.js'
import OverviewVideo, { WatchButton } from './OverviewVideo.jsx'

const Steps = ({ list }) => (
  <ol className="m-0 flex list-none flex-col gap-3 p-0">
    {list.map((t, i) => (
      <li key={i} className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-extrabold text-on-brand">{i + 1}</span>
        <span className="pt-1 text-lg leading-snug">{t}</span>
      </li>
    ))}
  </ol>
)
const Why = ({ children }) => (
  <div className="rounded-2xl bg-ok-bg p-4 text-ok-ink">
    <p className="m-0 text-base font-extrabold">Why we ask</p>
    <p className="m-0 mt-1 text-lg leading-snug">{children}</p>
  </div>
)

/**
 * Shown every time BP Diary opens in a phone's browser, until it's opened from its Home Screen icon (Lee, Dec 14).
 * Inside Facebook, Messenger and other apps the page can't be added, so it first says how to open it in Safari or Chrome.
 * "Skip for now" lets her in for this visit only.
 */
export default function HomeScreenGate({ onSkip }) {
  const [video, setVideo] = useState(false)
  const [copied, setCopied] = useState(false)
  const ios = homeScreenKind() === 'ios'
  const inApp = inAppBrowser()
  const browser = ios ? 'Safari' : 'Chrome'
  const skip = () => { skipGate(); onSkip() }
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href.split('?')[0]); setCopied(true) } catch { setCopied(false) }
  }

  return (
    <div className="fixed inset-0 z-[65] overflow-y-auto bg-paper pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" data-testid="home-screen-gate">
      <main className="mx-auto flex min-h-full max-w-xl flex-col gap-4 px-5 py-6">
        <p className="m-0 text-base font-bold text-sage-ink">Before we start</p>
        {inApp ? (
          <>
            <h1 className="m-0 text-[1.75rem] font-extrabold leading-tight">First, open BP Diary in {browser}</h1>
            <p className="m-0 text-lg text-ink-soft">You opened the link inside another app. Only {browser} can put BP Diary on your Home Screen.</p>
            <Steps list={[
              <>Tap the <b>menu</b> button (<b>•••</b> or <b>⋮</b>) at the top or bottom of this screen.</>,
              <>Choose <b>Open in {browser}</b> (it may say <b>Open in browser</b> or <b>Open in system browser</b>).</>,
              <>In {browser}, you’ll see the steps to put BP Diary on your Home Screen.</>,
            ]} />
            <button type="button" onClick={copy} className="min-h-12 rounded-2xl border-2 border-line-strong bg-card px-4 text-lg font-bold">
              {copied ? 'Link copied. Paste it into ' + browser : 'Or copy the link to paste into ' + browser}
            </button>
          </>
        ) : (
          <>
            <h1 className="m-0 text-[1.75rem] font-extrabold leading-tight">First, put BP Diary on your Home Screen</h1>
            <WatchButton onClick={() => setVideo(true)}>Watch how (part of the overview)</WatchButton>
            <Steps list={ios ? [
              <>At the bottom of Safari, tap the <b>Share</b> button (the square with an arrow). On some iPhones it’s behind <b>•••</b>.</>,
              <>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</>,
              <>Close Safari and tap the new <b>BP Diary</b> icon.</>,
            ] : [
              <>In Chrome, tap the <b>three dots</b> at the top right.</>,
              <>Tap <b>Add to Home screen</b> (some phones say <b>Install app</b>), then <b>Install</b>.</>,
              <>Tap the new <b>BP Diary</b> icon on your Home screen.</>,
            ]} />
          </>
        )}
        <Why>Notifications only work from the Home Screen icon, and your readings are kept safer there. We’ll ask our setup questions once you open BP Diary from the icon.</Why>
        <p className="m-0 rounded-2xl bg-due-bg p-4 text-lg text-due-ink">This screen comes back each time until BP Diary is opened from its Home Screen icon.</p>
        <div className="mt-auto pt-2">
          <button type="button" onClick={skip} className="block min-h-12 w-full text-lg font-semibold text-ink-soft underline underline-offset-4">Skip for now</button>
        </div>
      </main>
      {video && <OverviewVideo which="own" at={39.6} onClose={() => setVideo(false)} />}
    </div>
  )
}

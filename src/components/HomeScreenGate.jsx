import { useState } from 'react'
import { homeScreenKind, inAppBrowser, skipGate } from '../lib/onboard.js'
import OverviewVideo from './OverviewVideo.jsx'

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
        {/* Intro first: this is the first thing someone sees when they open a shared link (Lee, Dec 14; his layout and wording) */}
        <section aria-labelledby="gate-hero-h" className="flex flex-col items-center pt-2 text-center">
          <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width="80" height="80"
            className="mb-5 size-20 rounded-[22px] shadow-[0_1px_2px_rgb(36_62_70/.08),0_8px_24px_rgb(36_62_70/.12)]" />
          <h1 id="gate-hero-h" className="m-0 text-[2rem] leading-[1.15] [text-wrap:balance]">Understand Your Blood Pressure.</h1>
          <p className="m-0 mt-3 max-w-[22rem] text-lg leading-normal [text-wrap:pretty]">
            Log readings, track trends, and gain insights to manage your heart health, simply and privately.
          </p>
          <p className="m-0 mt-2.5 max-w-[22rem] text-lg font-semibold leading-normal text-sage-ink [text-wrap:pretty]">
            Share real-time readings with loved ones on your journey to better health.
          </p>
          <div className="mt-5 flex w-full max-w-[22rem] items-center gap-3.5 rounded-2xl border border-line bg-card px-4 py-3.5 text-left max-[360px]:gap-2.5 max-[360px]:px-3">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-ok-bg text-ok-ink max-[360px]:size-7">
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8" /></svg>
            </span>
            <span>
              <b className="block text-base leading-snug">Privacy First</b>
              <span className="block text-base leading-snug text-ink-soft">Your readings stay secure on your device.</span>
            </span>
          </div>
        </section>

        <hr className="my-4 h-px border-0 bg-line" />
        <p className="m-0 text-sm font-bold uppercase tracking-[0.08em] text-sage-ink">Let’s get you set up</p>
        {inApp ? (
          <>
            <h2 className="m-0 font-serif text-[1.6rem] font-bold leading-tight tracking-[-0.01em] [text-wrap:balance]">First, open BP Diary in {browser}</h2>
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
            <h2 className="m-0 font-serif text-[1.6rem] font-bold leading-tight tracking-[-0.01em] [text-wrap:balance]">Add BP Diary to your Home Screen</h2>
            <button type="button" onClick={() => setVideo(true)}
              className="flex min-h-14 w-full items-center justify-between gap-4 rounded-full border border-line bg-card py-3 pl-5 pr-3 text-left text-[1.0625rem] font-bold text-ink shadow-[0_1px_2px_rgb(36_62_70/.06),0_6px_16px_rgb(36_62_70/.08)] transition active:scale-[.98]">
              <span>Watch how (part of the overview)</span>
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-sage-ink text-card">
                <svg width="14" height="14" viewBox="0 0 12 14" fill="currentColor" className="ml-0.5"><path d="M0 0v14l12-7z" /></svg>
              </span>
            </button>
            <Steps list={ios ? [
              <>At the bottom of Safari, tap the <b>Share</b> button (the square with an arrow). On some iPhones it’s behind <b>•••</b>.</>,
              <>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</>,
              <>Close Safari and tap the new <b>BP Diary</b> icon.</>,
            ] : [
              <>In Chrome, tap the <b>three dots</b> at the top right.</>,
              <>Tap <b>Add to Home screen</b> (some devices say <b>Install app</b>), then <b>Install</b>.</>,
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

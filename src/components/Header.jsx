import { iconBtn } from './ui.js'

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="M7.5 7.5 12 3l4.5 4.5" />
      <path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" />
    </svg>
  )
}

export default function Header({ clockRinging, clockOn, clockLabel, onReminders, onShare }) {
  return (
    <header className="sticky top-0 z-20 border-b-2 border-line bg-paper/95 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-2">
        <div className="flex items-center gap-2">
          <img src="./icons/icon-192.png" alt="" className="size-10 shrink-0 rounded-xl" />
          <span className="whitespace-nowrap text-xl font-extrabold text-brand">My BP Diary</span>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onReminders}
            aria-label={clockLabel}
            className={`${iconBtn} ${clockRinging ? 'animate-ring border-s1-bd bg-s1-bg motion-reduce:animate-none' : ''}`}
          >
            <span aria-hidden="true">⏰</span>
            {clockOn && <span className="absolute right-0.5 top-0.5 size-3.5 rounded-full border-2 border-white bg-ok-bd" />}
          </button>
          <button type="button" onClick={onShare} aria-label="Share this app with a friend" className={`${iconBtn} text-brand`}>
            <ShareIcon />
          </button>
        </div>
      </div>
    </header>
  )
}

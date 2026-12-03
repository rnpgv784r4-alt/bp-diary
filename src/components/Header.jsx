import { AlarmIcon, MoonIcon, ShareIcon, SunIcon } from './Icons.jsx'
import { iconBtn } from './ui.js'

export const initialOf = (name) => (name?.trim()?.[0] || '?').toUpperCase()

export default function Header({ name, onProfiles, dark, onToggleTheme, clockRinging, clockOn, clockLabel, onReminders, onShare, showClock = true }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper/90 pt-[env(safe-area-inset-top)] backdrop-blur-lg print:hidden">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4 py-2.5">
        {/* Family profile switcher */}
        <button type="button" onClick={onProfiles}
          aria-label={`Switch person. Now showing ${name || 'this diary'}.`}
          className="flex min-h-12 min-w-0 items-center gap-2 rounded-full border border-line-strong bg-card py-1 pl-1 pr-4 text-ink transition active:scale-[.97]">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-extrabold text-on-brand">
            {initialOf(name)}
          </span>
          <span className="truncate text-lg font-bold">{name || 'Me'}</span>
        </button>

        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={onToggleTheme} aria-label={dark ? 'Switch to Day mode' : 'Switch to Night mode'}
            aria-pressed={dark} className={iconBtn}>
            {dark ? <SunIcon size={26} /> : <MoonIcon size={24} />}
          </button>
          {showClock && <button type="button" onClick={onReminders} aria-label={clockLabel}
            className={`${iconBtn} ${clockRinging ? 'animate-ring border-due bg-due-bg text-due-ink' : ''}`}>
            <AlarmIcon size={26} />
            {clockOn && <span className="absolute right-0 top-0 size-3.5 rounded-full bg-done ring-2 ring-paper" />}
          </button>}
          <button type="button" onClick={onShare} aria-label="Share this app with a friend" className={iconBtn}>
            <ShareIcon size={24} />
          </button>
        </div>
      </div>
    </header>
  )
}

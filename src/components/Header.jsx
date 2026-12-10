import { useEffect, useState } from 'react'
import { ChevronIcon, HomeIcon, MoonIcon, ShareIcon, SunIcon } from './Icons.jsx'
import { MuteButton } from './Music.jsx'

export const initialOf = (name) => (name?.trim()?.[0] || '?').toUpperCase()

/**
 * Profile + full name on the left. Plain icons (no circles) on the right so the name has room.
 */
export default function Header({ name, onProfiles, dark, onAppearance, onShare, onHome, shared, muted, onMute }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const onArt = !scrolled
  const ink = onArt ? 'text-ink' : 'text-ink'

  return (
    <header className={`sticky top-0 z-40 pt-[env(safe-area-inset-top)] transition-colors duration-300 print:hidden ${
      onArt ? 'bg-transparent' : 'bg-paper/95 shadow-[0_1px_0_var(--c-line)] backdrop-blur-md'}`}>
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4 py-2.5">
        <button type="button" onClick={onProfiles}
          aria-label={`${shared ? `Viewing ${name || 'family member'}` : name || 'Me'}. Switch person.`}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-full py-1 pl-1 pr-1 text-ink active:bg-sunk/40">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-extrabold text-on-brand" aria-hidden="true">
            {initialOf(name)}
          </span>
          <span className="min-w-0 truncate text-xl font-extrabold">{name || 'Me'}</span>
          <ChevronIcon size={16} className="shrink-0 rotate-90 text-ink-soft" />
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {onMute && <MuteButton muted={muted} onToggle={onMute} className="text-ink" />}
          <button type="button" onClick={onAppearance} aria-label={`${dark ? 'Night' : 'Day'} mode`}
            className="flex min-h-11 items-center gap-1 px-2 text-ink">
            {dark ? <MoonIcon size={20} /> : <SunIcon size={20} />}
            <span className="text-base font-bold">{dark ? 'Night' : 'Day'}</span>
          </button>
          {onShare && (
            <button type="button" onClick={onShare} aria-label="Share" className="flex size-11 items-center justify-center text-ink">
              <ShareIcon size={22} />
            </button>
          )}
        </div>
      </div>
    </header>
  )
}

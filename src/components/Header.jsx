import { useEffect, useState } from 'react'
import { ChevronIcon, HomeIcon, MoonIcon, ShareIcon, SunIcon } from './Icons.jsx'

export const initialOf = (name) => (name?.trim()?.[0] || '?').toUpperCase()

/**
 * Name on the left (opens the family profile switcher),
 * the current appearance on the right as a labeled control ("Day mode" / "Night mode").
 */
export default function Header({ name, onProfiles, dark, onAppearance, onShare, onHome, shared }) {
  // Clear over the painting at the top of the screen; a frosted ivory bar once she scrolls.
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const onArt = !scrolled
  return (
    <header className={`sticky top-0 z-40 pt-[env(safe-area-inset-top)] transition-colors duration-300 print:hidden ${
      onArt ? 'bg-transparent' : 'bg-paper/95 shadow-[0_1px_0_var(--c-line)] backdrop-blur-md'}`}>
      <div className="mx-auto flex max-w-xl flex-nowrap items-center justify-between gap-x-2 px-4 py-2.5">
        <button type="button" onClick={onProfiles}
          aria-haspopup="dialog"
          aria-label={`${shared ? `Viewing ${name || 'family member'}, shared with you` : name || 'Me'}. Switch person.`}
          className="flex min-h-12 min-w-[5.5rem] flex-1 basis-0 items-center gap-1.5 rounded-full py-1 pl-1 pr-1 text-ink transition active:scale-[.97] active:bg-sunk">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand max-[360px]:hidden text-lg font-extrabold text-on-brand" aria-hidden="true">
            {initialOf(name)}
          </span>
          <span className={`truncate text-lg font-extrabold ${onArt ? 'on-scene' : ''}`}>{name || 'Me'}</span>
          <ChevronIcon size={16} className={`rotate-90 ${onArt ? 'on-scene' : 'text-ink-soft'}`} />
        </button>

        <div className="ml-auto flex shrink-0 flex-nowrap items-center justify-end gap-1">
          <button type="button" onClick={onAppearance} aria-haspopup="dialog"
            aria-label={`${dark ? 'Night' : 'Day'} mode. Change appearance.`}
            className={`flex min-h-11 min-w-0 max-w-full items-center gap-1 rounded-full px-3 py-1 text-left text-[0.8rem] font-bold transition active:scale-[.97] ${
              onArt ? 'scene-pill' : 'bg-sunk text-ink'
            }`}>
            {dark ? <MoonIcon size={16} /> : <SunIcon size={18} />}
            <span className="max-[360px]:sr-only">{dark ? 'Night' : 'Day'}</span>
          </button>
          {onHome && (
            <button type="button" onClick={onHome} aria-label="Go to the home screen (Today)"
              className={`flex size-11 shrink-0 items-center justify-center rounded-full transition active:scale-[.92] active:bg-sunk ${onArt ? 'scene-pill' : 'text-sage-ink'}`}>
              <HomeIcon size={28} />
            </button>
          )}
          {onShare && (
            <button type="button" onClick={onShare} aria-haspopup="dialog" aria-label="Share"
              className={`flex size-11 shrink-0 items-center justify-center rounded-full transition active:scale-[.92] active:bg-sunk ${onArt ? 'scene-pill' : 'text-sage-ink'}`}>
              <ShareIcon size={24} />
            </button>
          )}
        </div>
      </div>
      {shared && (
        <div className="mx-auto max-w-xl px-4 pb-2.5">
          <button type="button" onClick={onProfiles} aria-haspopup="dialog"
            className="flex min-h-11 max-w-full items-center gap-2 rounded-full border-2 border-sage/40 bg-sunk/95 px-4 text-left text-base font-bold text-sage-ink transition active:scale-[.98]">
            <span className="size-2.5 shrink-0 rounded-full bg-sage" aria-hidden="true" />
            <span className="min-w-0">Viewing {name || 'family member'} (Shared)</span>
            <span className="shrink-0 font-semibold underline underline-offset-4">Switch</span>
          </button>
        </div>
      )}
    </header>
  )
}

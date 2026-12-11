import { useEffect, useState } from 'react'
import { ChevronIcon, HomeIcon, MoonIcon, ShareIcon, SunIcon } from './Icons.jsx'

export const initialOf = (name) => (name?.trim()?.[0] || '?').toUpperCase()

/**
 * Name on the left (opens the family profile switcher; a "Shared" tag when viewing a family member),
 * the current appearance on the right as a labeled control ("Day mode" / "Night mode").
 */
/** Speaker with sound waves (music playing) or with an X (music off). */
function SpeakerIcon({ off, size = 26 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" fillOpacity=".18" />
      {off
        ? <path d="M16 9.5l5 5M21 9.5l-5 5" />
        : <><path d="M15.5 9.2a4 4 0 0 1 0 5.6" /><path d="M18.3 6.6a7.6 7.6 0 0 1 0 10.8" /></>}
    </svg>
  )
}

export default function Header({ name, onProfiles, dark, onAppearance, onShare, onHome, shared, music }) {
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
      onArt ? 'bg-transparent' : 'bg-paper shadow-[0_1px_0_var(--c-line)]'}`}>
      <div className="mx-auto flex max-w-xl flex-nowrap items-center justify-between gap-x-2 px-4 py-2.5">
        <button type="button" onClick={onProfiles}
          aria-haspopup="dialog"
          aria-label={`${shared ? `Viewing ${name || 'family member'}, shared with you` : name || 'Me'}. Switch person.`}
          className="flex min-h-12 min-w-[5.5rem] flex-1 basis-0 items-center gap-1.5 rounded-full py-1 pl-1 pr-1 text-ink transition active:scale-[.97] active:bg-sunk">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand max-[360px]:hidden text-lg font-extrabold text-on-brand" aria-hidden="true">
            {initialOf(name)}
          </span>
          {/* Name on top, "Shared" as a small line under it, so the name never gets cut off */}
          <span className="flex min-w-0 flex-col items-start leading-tight">
            <span className={`max-w-full truncate text-lg font-extrabold ${onArt ? 'on-scene' : ''}`}>{name || 'Me'}</span>
            {shared && <span className={`text-sm font-bold text-brand-ink ${onArt ? 'scene-pill' : ''}`}>Shared</span>}
          </span>
          <ChevronIcon size={16} className={`rotate-90 ${onArt ? 'on-scene' : 'text-ink-soft'}`} />
        </button>

        <div className="ml-auto flex shrink-0 flex-nowrap items-center justify-end gap-1">
          {/* Quick mute for the background music, right next to the name (Lee, Dec 10). Only when the music files are on the site. */}
          {music?.available && (() => {
            const playing = !music.muted
            return (
              <button type="button" onClick={music.toggle} aria-pressed={playing} data-testid="music-mute"
                aria-label={playing ? 'Music is on. Tap to mute.' : 'Music is off. Tap to play.'}
                className={`flex size-11 shrink-0 items-center justify-center rounded-full transition active:scale-[.92] active:bg-sunk ${onArt ? 'scene-pill' : 'text-ink'}`}>
                <SpeakerIcon off={!playing} />
              </button>
            )
          })()}
          <button type="button" onClick={onAppearance} aria-haspopup="dialog"
            aria-label={`${dark ? 'Night' : 'Day'} mode. Change appearance.`}
            className={`flex min-h-11 min-w-11 max-w-full items-center justify-center gap-1 rounded-full px-2 py-1 text-left text-base font-bold transition active:scale-[.97] ${
              onArt ? 'scene-pill' : 'text-ink'
            }`}>
            {dark ? <MoonIcon size={20} /> : <SunIcon size={22} />}
            {/* With the mute button there, the word hides on phone-width screens so the name never gets cut off; the moon/sun stays */}
            <span className={music?.available ? 'max-[440px]:sr-only' : 'max-[360px]:sr-only'}>{dark ? 'Night' : 'Day'}</span>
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
    </header>
  )
}

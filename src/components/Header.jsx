import { ChevronIcon, HomeIcon, MoonIcon, ShareIcon, SunIcon, AvatarBadge, BellIcon } from './Icons.jsx'

export const initialOf = (name) => (name?.trim()?.[0] || '?').toUpperCase()

/**
 * Name on the left (opens the family profile switcher; a "Shared" tag when viewing a family member),
 * the current appearance on the right as a labeled control ("Day mode" / "Night mode").
 */
/** Play triangle (nothing sounding yet: iPhones won't start music on their own) or a speaker with sound waves (playing). */
function MusicIcon({ playing, size = 26 }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {playing
        ? <><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" fillOpacity=".18" /><path d="M15.5 9.2a4 4 0 0 1 0 5.6" /><path d="M18.3 6.6a7.6 7.6 0 0 1 0 10.8" /></>
        : <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" fillOpacity=".25" />}
    </svg>
  )
}

export default function Header({ name, onProfiles, dark, onAppearance, onShare, onHome, shared, music, plain, look, onReminders }) {
  // Clear over the painting, and it scrolls away with the page: no frosted band at the top (Lee, Dec 11:
  // "I don't like this frosted glass thing at the top"). Scroll back up (or tap the tab again) to reach it.
  const onArt = !plain // Rose / Slate styles have no painting: plain ink, no pills
  return (
    <header className="relative z-40 bg-transparent pt-[env(safe-area-inset-top)] print:hidden">
      <div className="mx-auto flex max-w-xl flex-nowrap items-center justify-between gap-x-2 px-4 py-2.5">
        <button type="button" onClick={onProfiles}
          aria-haspopup="dialog"
          aria-label={`${shared ? `Viewing ${name || 'family member'}, shared with you` : name || 'Me'}. Switch person.`}
          className="flex min-h-12 min-w-[5.5rem] flex-1 basis-0 items-center gap-1.5 rounded-full py-1 pl-2 pr-1 text-ink transition active:scale-[.97] active:bg-sunk">
          {/* No initial circle: just the name and the arrow (Lee, Dec 11). Simple styles: the video's portrait badge */}
          {plain && <span className="max-[360px]:hidden"><AvatarBadge kind={look === 'rose' ? 'woman' : 'person'} size={42} /></span>}
          {/* Name on top, "Shared" as a small line under it, so the name never gets cut off */}
          <span className="flex min-w-0 flex-col items-start leading-tight">
            <span className={`max-w-full truncate text-lg font-extrabold ${onArt ? 'on-scene' : ''}`}>{name || 'Me'}</span>
            {shared && <span className={`text-sm font-bold text-brand-ink ${onArt ? 'scene-pill' : ''}`}>Shared</span>}
          </span>
          <ChevronIcon size={16} className={`rotate-90 ${onArt ? 'on-scene' : 'text-ink-soft'}`} />
        </button>

        <div className="ml-auto flex shrink-0 flex-nowrap items-center justify-end gap-1">
          {/* Quick mute for the background music, right next to the name (Lee, Dec 10). Only when the music files are on the site. */}
          {music?.available && (
            <button type="button" onClick={music.toggle} aria-pressed={music.playing} data-testid="music-mute"
              aria-label={music.playing ? 'Music is playing. Tap to mute.' : 'Play music.'}
              className={`flex size-11 shrink-0 items-center justify-center rounded-full transition active:scale-[.92] active:bg-sunk ${onArt ? 'scene-pill' : 'text-ink'}`}>
              <MusicIcon playing={music.playing} />
            </button>
          )}
          <button type="button" onClick={onAppearance} aria-haspopup="dialog"
            aria-label={`${dark ? 'Night' : 'Day'} mode. Change appearance.`}
            className={`flex min-h-11 min-w-11 max-w-full items-center justify-center gap-1 rounded-full px-2 py-1 text-left text-base font-bold transition active:scale-[.97] ${
              onArt ? 'scene-pill' : 'text-ink'
            }`}>
            {dark ? <MoonIcon size={20} /> : <SunIcon size={22} />}
            {/* With the mute button there, the word hides on phone-width screens so the name never gets cut off; the moon/sun stays */}
            <span className={music?.available ? 'max-[440px]:sr-only' : 'max-[360px]:sr-only'}>{dark ? 'Night' : 'Day'}</span>
          </button>
          {/* Simple styles: the video's bell, for Reminders (Today only) */}
          {onReminders && (
            <button type="button" onClick={onReminders} aria-label="Reminders" data-testid="header-bell"
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink transition active:scale-[.92] active:bg-sunk">
              <BellIcon size={26} />
            </button>
          )}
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

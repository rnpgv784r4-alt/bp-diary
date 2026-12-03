import { ChevronIcon, HomeIcon, MoonIcon, ShareIcon, SunIcon } from './Icons.jsx'

export const initialOf = (name) => (name?.trim()?.[0] || '?').toUpperCase()

/**
 * Name on the left (opens the family profile switcher),
 * the current appearance on the right as a labeled control ("Day mode" / "Night mode").
 */
export default function Header({ name, onProfiles, dark, onAppearance, onShare, onHome, shared }) {
  return (
    <header className="sticky top-0 z-40 bg-paper/95 pt-[env(safe-area-inset-top)] backdrop-blur-md print:hidden">
      <div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-x-2 gap-y-2 px-4 py-2.5">
        <button type="button" onClick={onProfiles}
          aria-haspopup="dialog"
          aria-label={`${shared ? `Viewing ${name || 'family member'}, shared with you` : name || 'Me'}. Switch person.`}
          className="flex min-h-12 min-w-[min(7.5rem,100%)] flex-1 basis-0 items-center gap-1.5 rounded-full py-1 pl-1 pr-1 text-ink transition active:scale-[.97] active:bg-sunk">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-extrabold text-on-brand" aria-hidden="true">
            {initialOf(name)}
          </span>
          <span className="truncate text-lg font-extrabold">{name || 'Me'}</span>
          <ChevronIcon size={16} className="rotate-90 text-ink-soft" />
        </button>

        <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-0.5">
          <button type="button" onClick={onAppearance} aria-haspopup="dialog"
            aria-label={`${dark ? 'Night' : 'Day'} mode. Change appearance.`}
            className={`flex min-h-11 min-w-0 max-w-full items-center gap-1 rounded-full px-3 py-1 text-left text-[0.8rem] font-bold transition active:scale-[.97] ${
              dark ? 'bg-brand text-on-brand' : 'bg-sunk text-ink'
            }`}>
            {dark ? <MoonIcon size={16} /> : <SunIcon size={18} />}
            {dark ? 'Night' : 'Day'}
          </button>
          {onHome && (
            <button type="button" onClick={onHome} aria-label="Go to the home screen (Today)"
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-[#582248] transition active:scale-[.92] active:bg-sunk">
              <HomeIcon size={28} />
            </button>
          )}
          {onShare && (
            <button type="button" onClick={onShare} aria-haspopup="dialog" aria-label="Share"
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-[#582248] transition active:scale-[.92] active:bg-sunk">
              <ShareIcon size={24} />
            </button>
          )}
        </div>
      </div>
      {shared && (
        <div className="mx-auto max-w-xl px-4 pb-2.5">
          <button type="button" onClick={onProfiles} aria-haspopup="dialog"
            className="flex min-h-11 max-w-full items-center gap-2 rounded-full border-2 border-[#582248]/30 bg-[#efe3f8] px-4 text-left text-base font-bold text-[#582248] transition active:scale-[.98]">
            <span className="size-2.5 shrink-0 rounded-full bg-[#582248]" aria-hidden="true" />
            <span className="min-w-0">Viewing {name || 'family member'} (Shared)</span>
            <span className="shrink-0 font-semibold underline underline-offset-4">Switch</span>
          </button>
        </div>
      )}
    </header>
  )
}

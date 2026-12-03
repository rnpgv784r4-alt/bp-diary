import { MoonIcon, SunIcon } from './Icons.jsx'

export const initialOf = (name) => (name?.trim()?.[0] || '?').toUpperCase()

/**
 * Name on the left (opens the family profile switcher),
 * the current appearance on the right as a labeled control ("Day mode" / "Night mode").
 */
export default function Header({ name, onProfiles, dark, onAppearance }) {
  return (
    <header className="sticky top-0 z-40 bg-paper/95 pt-[env(safe-area-inset-top)] backdrop-blur-md print:hidden">
      <div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5">
        <button type="button" onClick={onProfiles}
          aria-label={`${name || 'Me'}. Switch person.`}
          className="flex min-h-12 min-w-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-ink transition active:scale-[.97] active:bg-sunk">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-extrabold text-on-brand" aria-hidden="true">
            {initialOf(name)}
          </span>
          <span className="truncate text-xl font-extrabold">{name || 'Me'}</span>
        </button>

        <button type="button" onClick={onAppearance} aria-haspopup="dialog"
          aria-label={`${dark ? 'Night' : 'Day'} mode. Change appearance.`}
          className={`flex min-h-12 max-w-full items-center gap-2 rounded-full px-4 py-1 text-left text-lg font-bold transition active:scale-[.97] ${
            dark ? 'bg-brand text-on-brand' : 'bg-sunk text-ink'
          }`}>
          {dark ? <MoonIcon size={20} /> : <SunIcon size={22} />}
          {dark ? 'Night mode' : 'Day mode'}
        </button>
      </div>
    </header>
  )
}

import { CheckIcon, MoonIcon, SunIcon } from './Icons.jsx'
import Sheet from './Sheet.jsx'
import LookPicker from './LookPicker.jsx'

const OPTIONS = [
  { v: 'light', label: 'Day mode', note: 'Light background', Icon: SunIcon },
  { v: 'dark', label: 'Night mode', note: 'Dark background, easier on the eyes at night', Icon: MoonIcon },
  { v: 'system', label: 'Automatic', note: 'Day while it’s light out, Night after dusk', Icon: null },
]

export default function AppearanceSheet({ theme, onClose }) {
  return (
    <Sheet title="Appearance" onClose={onClose} labelId="appearance-h">
      <div role="radiogroup" aria-labelledby="appearance-h" className="space-y-2">
        {OPTIONS.map(({ v, label, note, Icon }) => {
          const on = theme.pref === v
          return (
            <button key={v} type="button" role="radio" aria-checked={on}
              onClick={() => { theme.setPref(v); onClose() }}
              className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition active:scale-[.98] ${
                on ? 'border-brand-ink bg-card' : 'border-line bg-card'
              }`}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sunk text-ink" aria-hidden="true">
                {Icon ? <Icon size={22} /> : (
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" /></svg>
                )}
              </span>
              <span className="flex-1">
                <span className="block text-xl font-bold">{label}</span>
                <span className="block text-base text-ink-soft">{note}</span>
              </span>
              {on && <CheckIcon size={24} className="shrink-0 text-accent" />}
            </button>
          )
        })}
      </div>
      <h3 className="mb-2 mt-5 text-xl font-extrabold">Choose your look</h3>
      <LookPicker theme={theme} onPicked={onClose} />
    </Sheet>
  )
}

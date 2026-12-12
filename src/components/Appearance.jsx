import { MoonIcon, SunIcon } from './Icons.jsx'
import { card } from './ui.js'
import LookPicker from './LookPicker.jsx'

/** Day / Night / Automatic picker, and the style (Nature, Rose, Slate) (Me tab). */
export default function Appearance({ theme }) {
  return (
    <div className={`${card} mb-5`}>
      <h2 className="mb-1 text-xl font-extrabold">Appearance</h2>
      <p className="mb-3 text-base text-ink-soft">Night mode is easier on the eyes in the evening.</p>
      <div role="group" aria-label="Appearance" className="grid grid-cols-[repeat(auto-fit,minmax(min(7rem,100%),1fr))] gap-2">
        {[['light', 'Day', SunIcon], ['dark', 'Night', MoonIcon], ['system', 'Automatic', null]].map(([v, label, Icon]) => {
          const on = theme.pref === v
          return (
            <button key={v} type="button" aria-pressed={on} onClick={() => theme.setPref(v)}
              className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-1 text-lg font-bold transition active:scale-95 ${
                on ? 'border-brand-ink bg-brand text-on-brand' : 'border-line-strong bg-card text-ink'
              }`}>
              {Icon ? <Icon size={22} /> : (
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" /></svg>
              )}
              {label}
            </button>
          )
        })}
      </div>
      {theme.pref === 'system' && <p className="mb-0 mt-3 text-base text-ink-soft">Day while it&rsquo;s light out, Night after dusk.</p>}
      {/* Style (Lee, Dec 12): nature paintings, or a simple bold layout for someone who'd rather not have them */}
      <h3 className="mb-1 mt-5 text-lg font-extrabold">Choose your look</h3>
      <p className="mb-3 mt-0 text-base text-ink-soft">Your readings and settings stay just as they are.</p>
      <LookPicker theme={theme} />
    </div>
  )
}

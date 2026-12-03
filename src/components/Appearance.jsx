import { MoonIcon, SunIcon } from './Icons.jsx'
import { card } from './ui.js'

/** Day / Night / Automatic picker (Me tab). */
export default function Appearance({ theme }) {
  return (
    <div className={`${card} mb-5`}>
      <h2 className="mb-1 text-xl font-extrabold">Appearance</h2>
      <p className="mb-3 text-base text-ink-soft">Night mode is easier on the eyes in the evening.</p>
      <div role="group" aria-label="Appearance" className="grid grid-cols-3 gap-2">
        {[['light', 'Day', SunIcon], ['dark', 'Night', MoonIcon], ['system', 'Automatic', null]].map(([v, label, Icon]) => {
          const on = theme.pref === v
          return (
            <button key={v} type="button" aria-pressed={on} onClick={() => theme.setPref(v)}
              className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 text-base font-bold transition active:scale-95 ${
                on ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-card text-ink'
              }`}>
              {Icon ? <Icon size={22} /> : <span aria-hidden="true" className="text-lg leading-none">◐</span>}
              {label}
            </button>
          )
        })}
      </div>
      {theme.pref === 'system' && <p className="mb-0 mt-3 text-base text-ink-soft">Follows your phone&rsquo;s Light or Dark setting.</p>}
    </div>
  )
}

import { MoonIcon, SunIcon } from './Icons.jsx'
import LookPicker from './LookPicker.jsx'
import Fold from './Fold.jsx'
import { LOOKS } from '../lib/theme.js'

/** Day / Night / Automatic, and Choose your look (Me tab). Two folding sections that show the current choice when
 *  closed (Lee, Dec 12: "should be collapsible on the Me page"). */
export default function Appearance({ theme }) {
  const mode = { light: 'Day', dark: 'Night', system: theme.dark ? 'Automatic (night now)' : 'Automatic (day now)' }[theme.pref]
  const look = LOOKS.find((l) => l.v === (theme.pick || theme.look))?.label
  return (
    <>
    <Fold id="me-appearance" headingId="me-appearance-h" icon={theme.dark ? '🌙' : '☀️'} title="Appearance" summary={mode} className="mb-3">
      <p className="mb-3 mt-0 text-base text-ink-soft">Night mode is easier on the eyes in the evening.</p>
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
    </Fold>
    {/* Style (Lee, Dec 12): paintings, a fishing trip, or a simple bold layout */}
    <Fold id="me-look" headingId="me-look-h" icon="🎨" title="Choose your look" summary={look} className="mb-3">
      <p className="mb-3 mt-0 text-base text-ink-soft">Your readings and settings stay just as they are.</p>
      <LookPicker theme={theme} />
    </Fold>
    </>
  )
}

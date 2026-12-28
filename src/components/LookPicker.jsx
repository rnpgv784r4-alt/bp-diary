import { CheckIcon } from './Icons.jsx'
import { LOOKS } from '../lib/theme.js'

/** A tiny picture of each style: sky painting, or the plain cream/rose and gray/blue screens. */
function Swatch({ v }) {
  if (v === 'fishing' || v === 'winter') {
    return <img src={`${import.meta.env.BASE_URL || './'}scenes/${v}-thumb.webp`} alt="" width="56" height="40" className="h-10 w-14 shrink-0 rounded-xl object-cover" />
  }
  if (v === 'nature') {
    return (
      <svg viewBox="0 0 56 40" width="56" height="40" aria-hidden="true" className="h-10 w-14 shrink-0 rounded-xl">
        <defs><linearGradient id="lk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6c98a" /><stop offset="1" stopColor="#f8e7cf" /></linearGradient></defs>
        <rect width="56" height="40" rx="10" fill="url(#lk-sky)" />
        <circle cx="38" cy="15" r="6" fill="#fff4dc" />
        <path d="M0 30 L14 20 L24 27 L36 17 L56 29 V40 H0 Z" fill="#9aa88f" />
        <path d="M0 35 L18 28 L34 34 L56 30 V40 H0 Z" fill="#6f8270" />
      </svg>
    )
  }
  const c = v === 'rose' ? { bg: '#fbf5f0', ink: '#2a2233', ok: '#dcefdc', br: '#c9b6ec' } : { bg: '#f5f6f8', ink: '#111827', ok: '#dcefdc', br: '#14306b' }
  return (
    <svg viewBox="0 0 56 40" width="56" height="40" aria-hidden="true" className="h-10 w-14 shrink-0 rounded-xl">
      <rect width="56" height="40" rx="10" fill={c.bg} stroke="rgb(0 0 0 / .12)" />
      <rect x="14" y="7" width="28" height="7" rx="2" fill={c.ink} />
      <rect x="10" y="18" width="36" height="7" rx="3" fill={c.ok} />
      <rect x="10" y="28" width="36" height="7" rx="3" fill={c.br} />
    </svg>
  )
}

/** Style choice: Nature, Rose or Slate (this phone only). `onPicked` closes a sheet after a pick. */
export default function LookPicker({ theme, onPicked }) {
  return (
    <div role="radiogroup" aria-label="Choose your look" className="space-y-2" data-testid="look-picker">
      {LOOKS.map(({ v, label, note }) => {
        const on = (theme.pick || theme.look) === v
        return (
          <button key={v} type="button" role="radio" aria-checked={on} data-look-choice={v}
            onClick={() => { theme.setLook(v); window.scrollTo(0, 0); onPicked?.() }}
            className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left transition active:scale-[.98] ${
              on ? 'border-brand-ink bg-card' : 'border-line bg-card'}`}>
            <Swatch v={v} />
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-bold">{label}</span>
              <span className="block text-base leading-snug text-ink-soft">{note}</span>
            </span>
            {on && <CheckIcon size={24} className="shrink-0 text-brand-ink" />}
          </button>
        )
      })}
    </div>
  )
}

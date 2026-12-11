// Shared Tailwind class strings so every surface and control feels like one system.
// All colors come from theme tokens, so they switch with Day / Night mode.

const press = 'transition duration-150 ease-out active:scale-[.97] disabled:opacity-60 disabled:active:scale-100'

const base =
  'flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-lg font-bold no-underline ' + press

export const btnPrimary = `${base} btn-main bg-brand text-on-brand elev hover:opacity-95`
export const btnSecondary = `${base} border-2 border-line-strong bg-card text-ink`
export const btnDanger = `${base} bg-cr-bg text-white`
export const btnCall = `${base} bg-[#15803d] text-white`

/** Plain, crisp card */
export const card = 'rounded-3xl border border-line bg-card p-5 elev'

/** Round icon button (60px) */
export const iconBtn =
  'relative flex size-12 shrink-0 items-center justify-center rounded-full border border-line-strong bg-card text-ink ' + press

/** Text input */
export const field =
  'min-h-14 w-full rounded-2xl border-2 border-field-line bg-field px-4 text-xl font-semibold text-ink ' +
  'placeholder:text-ink-soft/60 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20'

/** Renders text where **double stars** mark bold words. */
export function boldParts(text) {
  return text.split('**').map((part, i) => (i % 2 ? { b: true, t: part } : { b: false, t: part }))
}

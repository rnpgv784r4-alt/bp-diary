// Shared Tailwind class strings so every button looks and feels the same.
const base =
  'flex w-full min-h-12 items-center justify-center gap-2 rounded-2xl border-[3px] px-5 py-3 text-lg font-extrabold ' +
  'transition active:scale-[.98] disabled:opacity-60 no-underline'

export const btnPrimary = `${base} border-brand bg-brand text-white`
export const btnSecondary = `${base} border-brand bg-card text-brand`
export const btnDanger = `${base} border-cr-bd bg-cr-bg text-white`
export const btnCall = `${base} border-[#0a3a24] bg-[#0f5132] text-white`

export const card = 'rounded-3xl border-2 border-line bg-card p-5'
export const iconBtn =
  'relative flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-line bg-card text-2xl text-ink'

/** Renders text where **double stars** mark bold words. */
export function boldParts(text) {
  return text.split('**').map((part, i) => (i % 2 ? { b: true, t: part } : { b: false, t: part }))
}

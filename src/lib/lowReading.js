/**
 * A low reading (Mom's doctor, Dec 22, 2026): the top number under 90 OR the bottom number under 60.
 * Either number alone counts, even when the other one puts the reading in a higher group (135/58 is still
 * "High: Stage 1" in the colors, but its bottom number is low). A very high reading is never treated as low.
 * The server keeps the same rule for family alerts (notify-family: low / lowNote; tests/low.test.mjs keeps both equal).
 */
export const LOW_TOP = 90
export const LOW_BOTTOM = 60

/** { top, bottom } (which number is low) or null. */
export function lowOf(sys, dia) {
  if (!Number.isFinite(sys) || !Number.isFinite(dia) || sys > 180 || dia > 120) return null
  const top = sys < LOW_TOP, bottom = dia < LOW_BOTTOM
  return top || bottom ? { top, bottom } : null
}

/** "Your top number is under 90" (her own device) or "The top number is under 90" (family, alerts). */
export function lowWords(low, yours = true) {
  const the = yours ? 'Your' : 'The'
  return low.top && low.bottom ? 'Both numbers are low' : low.top ? `${the} top number is under ${LOW_TOP}` : `${the} bottom number is under ${LOW_BOTTOM}`
}

/** What to do, in her doctor's words: a salty snack and fluids. Text inside **double stars** is shown in bold. */
export const LOW_STEPS = [
  'Sit or lie down for a few minutes.',
  '**Have a small salty snack** and **drink water**, or a sports drink such as Gatorade or Powerade.',
  'Stand up slowly.',
  'If you feel **dizzy or lightheaded**, contact your doctor.',
]

/** How long the low-reading card stays at the top of Today. */
export const LOW_CARD_MS = 2 * 60 * 60 * 1000

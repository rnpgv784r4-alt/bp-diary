/**
 * Cheat meal guidance (Mom's doctor visit, Dec 22, 2026; Lee picked 140 and 2 to 3 days).
 * A soft guide, not a hard rule: one cheat meal that day, eat clean for the next 2 to 3 days, go easy when the top
 * number is above 140, and take a reading before a second one (the 120s over 80s is fine).
 */
import { dayKey } from './dates.js'

export const CHEAT_TOP = 140
export const CHEAT_RULES = [
  'Keep it to **one cheat meal** that day.',
  'Then **eat clean for the next 2 to 3 days** before another one.',
  `If your top number is **above ${CHEAT_TOP}**, go easy that day.`,
  'Thinking about a second one? **Take a reading first.** In the 120s over 80s is fine.',
]

/** What today's latest reading says about a cheat meal: { level: 'none' | 'easy' | 'ok', reading }. */
export function cheatToday(readings, now = new Date()) {
  const today = dayKey(now)
  const last = (readings || []).filter((r) => r.date === today).reduce((a, r) => (!a || r.ts > a.ts ? r : a), null)
  if (!last) return { level: 'none', reading: null }
  return { level: last.sys > CHEAT_TOP ? 'easy' : 'ok', reading: last }
}

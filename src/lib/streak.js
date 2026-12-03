import { addDays, dayKey, keyToDate } from './dates.js'

export function latestFor(readings, k, session) {
  let found = null
  for (const r of readings) if (r.date === k && r.session === session) found = r
  return found
}

export const dayComplete = (readings, k) =>
  !!latestFor(readings, k, 'morning') && !!latestFor(readings, k, 'evening')

/** Consecutive days with both readings. Today doesn't break the streak until it's over. */
export function currentStreak(readings) {
  let d = new Date()
  if (!dayComplete(readings, dayKey(d))) d = addDays(d, -1)
  let n = 0
  while (dayComplete(readings, dayKey(d))) {
    n++
    d = addDays(d, -1)
  }
  return n
}

export function bestStreak(readings) {
  const days = [...new Set(readings.map((r) => r.date))].filter((k) => dayComplete(readings, k)).sort()
  let best = 0
  let run = 0
  let prev = null
  for (const k of days) {
    run = prev && dayKey(addDays(keyToDate(prev), 1)) === k ? run + 1 : 1
    best = Math.max(best, run)
    prev = k
  }
  return best
}

export const MILESTONES = {
  3: '🌟 3 days: a steady start!',
  7: '🏅 One full week!',
  14: '🌷 Two wonderful weeks!',
  21: '💫 Three weeks strong!',
  30: '🏆 A whole month!',
  60: '👑 Two months!',
  100: '💎 100 days. Amazing!',
  365: '🎂 A full year!',
}

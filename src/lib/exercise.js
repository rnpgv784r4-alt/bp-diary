/**
 * Exercise log (Lee, Dec 22, 2026, after Mom's doctor visit).
 * Her doctor's goal is 150 minutes a week (30 minutes, 5 days; also the American Heart Association's number).
 * Lee's starting goal: three 15-minute bike sessions a week.
 * Each entry is one session: { id, date: 'YYYY-MM-DD' (her local day), min, kind }. Kept in settings.exercise,
 * shared with family inside the Meals share (lib/recipes.js), read-only on family devices.
 */
import { addDays, dayKey, startOfDay } from './dates.js'

export const EX_START = { sessions: 3, min: 15 }
export const EX_GOAL_MIN = 150
export const EX_KINDS = [
  { id: 'bike', label: 'Bike' },
  { id: 'swim', label: 'Swim' },
  { id: 'other', label: 'Other' },
]
export const EX_STEP = 5
export const EX_MIN = 5
export const EX_MAX = 120
const KEEP = 400

export const kindLabel = (id) => EX_KINDS.find((k) => k.id === id)?.label || 'Other'
const okKind = (k) => (EX_KINDS.some((x) => x.id === k) ? k : 'other')
export const clampMin = (n) => Math.min(EX_MAX, Math.max(EX_MIN, Math.round((Number(n) || EX_START.min) / EX_STEP) * EX_STEP))

/** A safe copy of a stored or shared list: bad entries dropped, oldest first. */
export function cleanExercise(list) {
  if (!Array.isArray(list)) return []
  const out = []
  for (const e of list) {
    const date = String(e?.date || '')
    const min = Math.round(Number(e?.min))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(min >= 1 && min <= 600)) continue
    out.push({ id: String(e.id || `${date}-${out.length}`).slice(0, 40), date, min, kind: okKind(e.kind) })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(-KEEP)
}
export const exerciseOf = (settings) => cleanExercise(settings?.exercise)

/** Add one session for `now`'s day. */
export function addSession(list, { min, kind }, now = new Date()) {
  const date = dayKey(now)
  return cleanExercise([...cleanExercise(list), { id: `ex-${now.getTime().toString(36)}`, date, min: clampMin(min), kind: okKind(kind) }])
}
export const removeSession = (list, id) => cleanExercise(list).filter((e) => e.id !== id)

/** The Sunday–Saturday week that holds `now` (the same week shape as the weekly report). */
export function weekOf(now = new Date()) {
  const from = addDays(startOfDay(now), -startOfDay(now).getDay())
  return { from, to: addDays(from, 6) }
}

/** Sessions and minutes between two days (inclusive). */
export function exerciseStats(list, from, to) {
  const a = dayKey(from), b = dayKey(to)
  const sessions = cleanExercise(list).filter((e) => e.date >= a && e.date <= b)
  return { sessions: sessions.length, min: sessions.reduce((n, e) => n + e.min, 0), list: sessions }
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
/** "2 sessions, 30 minutes" or "None logged". */
export const exerciseLine = (st) => (st.sessions ? `${plural(st.sessions, 'session')}, ${plural(st.min, 'minute')}` : 'None logged')

/** The line under "Exercise" on Today: "This week: 1 of 3 sessions · 15 minutes", or "… · goal met" from the third session. */
export function weekSummary(list, now = new Date()) {
  const { from, to } = weekOf(now)
  const st = exerciseStats(list, from, to)
  return st.sessions >= EX_START.sessions
    ? `This week: ${plural(st.sessions, 'session')} · ${plural(st.min, 'minute')} · goal met`
    : `This week: ${st.sessions} of ${EX_START.sessions} sessions · ${plural(st.min, 'minute')}`
}

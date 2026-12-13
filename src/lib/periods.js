/**
 * Morning and evening averages for the History screen (Dec 13, 2026).
 *
 * Which period a reading belongs to:
 *  1. Its own Morning/Evening choice. Every saved reading has one: the reading form sets it (a new reading defaults
 *     to Evening from 3 PM on), cuff readings are filed by the same 3 PM rule, and it can be corrected any time by
 *     editing the reading and tapping Morning or Evening. Family sync only accepts readings that have it.
 *  2. Only if a reading somehow has neither (an old or damaged record): its LOCAL clock time on the phone viewing it,
 *     before 3:00 PM = morning, from 3:00 PM on = evening. This is worked out for display only; the record itself is
 *     never changed.
 *
 * Averages count each check once (two readings a minute apart = one check, as everywhere else in the app), skip
 * readings without valid numbers, and are null (never 0) when a period has no readings.
 */
import { checkAvg } from './checks.js'

export const EVENING_FROM_HOUR = 15 // 3:00 PM local time

const valid = (r) => r && Number.isFinite(r.sys) && Number.isFinite(r.dia) && r.sys > 0 && r.dia > 0

/** 'morning' or 'evening' for one reading (see the rules above); null if it can't be placed at all. */
export function periodOf(r) {
  if (r?.session === 'morning' || r?.session === 'evening') return r.session
  const t = Date.parse(r?.ts)
  if (!Number.isFinite(t)) return null
  return new Date(t).getHours() < EVENING_FROM_HOUR ? 'morning' : 'evening'
}

/** The readings of one period ('all', 'morning' or 'evening'), valid numbers only, in their original order. */
export function readingsIn(list, period) {
  return (list || []).filter((r) => valid(r) && (period === 'all' || periodOf(r) === period))
}

/** { n, sys, dia } for one period. n = readings counted; sys/dia = null when there are none. */
export function periodStats(list, period) {
  const rs = readingsIn(list, period)
  return { n: rs.length, sys: rs.length ? checkAvg(rs, 'sys') : null, dia: rs.length ? checkAvg(rs, 'dia') : null }
}

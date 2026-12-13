/**
 * The Sunday weekly report (Lee, Dec 13, 2026): facts from the past week only, for her and everyone who follows her.
 *
 * - The week is the last full Sunday–Saturday before the day it is shown (on Sunday Dec 13: Dec 6–12), in local time.
 * - Averages count each check once (as everywhere in the app); morning/evening use lib/periods.js.
 * - "Checks done" = how many of the 14 morning/evening slots have at least one reading.
 * - It says whether to call her doctor (see assess() below) and why, from fixed, sourced rules. It never diagnoses
 *   or tells anyone to change a medicine.
 */
import { addDays, dayKey, fmtMonthDay, keyToDate, startOfDay } from './dates.js'
import { checkAvg, groupChecks } from './checks.js'
import { periodStats, readingsIn } from './periods.js'


/** { from, to, key } of the last full Sunday–Saturday week before `now` (key = the Sunday it starts, YYYY-MM-DD). */
export function lastWeek(now = new Date()) {
  const today = startOfDay(now)
  const to = addDays(today, -(today.getDay() === 0 ? 1 : today.getDay() + 1)) // the Saturday before today
  const from = addDays(to, -6)
  return { from, to, key: dayKey(from) }
}

const inWeek = (list, from, to) => {
  const a = dayKey(from), b = dayKey(to)
  return readingsIn(list, 'all').filter((r) => r.date >= a && r.date <= b)
}
const avg = (list) => (list.length ? { sys: checkAvg(list, 'sys'), dia: checkAvg(list, 'dia') } : null)
const ownTarget = (t) => (t && Number.isFinite(t.sys) && Number.isFinite(t.dia) && !(t.sys === 120 && t.dia === 80) ? t : null)

/** Everything the weekly card and the Sunday notification show. null when the week has no readings. */
/** `target`: her own target from Me, when it was changed from the 120/80 default (her doctor's goal); else the AHA line. */
export function weeklyReport(readings, now = new Date(), target = null) {
  const { from, to, key } = lastWeek(now)
  const list = inWeek(readings, from, to)
  if (!list.length) return null
  const before = avg(inWeek(readings, addDays(from, -7), addDays(to, -7)))
  const week = avg(list)
  const am = periodStats(list, 'morning'), pm = periodStats(list, 'evening')
  const checks = groupChecks(list)
  const hi = [...checks].sort((x, y) => y.sys - x.sys || y.dia - x.dia)[0]
  const lo = [...checks].sort((x, y) => x.sys - y.sys || x.dia - y.dia)[0]
  const slots = new Set(list.map((r) => `${r.date}|${readingsIn([r], 'morning').length ? 'm' : 'e'}`))
  const change = before ? { sys: week.sys - before.sys, dia: week.dia - before.dia } : null

  const advice = assess({ week, am, pm, checks, change, list, slotsDone: slots.size, own: ownTarget(target) })
  return {
    key, from, to, label: `${fmtMonthDay(from)} – ${fmtMonthDay(to)}`,
    week, before, change, am, pm,
    highest: { ...hi, day: keyToDate(hi.date) }, lowest: { ...lo, day: keyToDate(lo.date) },
    slotsDone: slots.size, slotsTotal: 14, readings: list.length, advice, notes: advice.reasons,
  }
}

/*
 * Should she call her doctor? (Lee, Dec 13) Fixed rules, so the same numbers always give the same advice and every
 * verdict says why. Sources: American Heart Association blood pressure categories (Stage 1 130–139 or 80–89, Stage 2
 * 140+/90+, severe 180+/120+), below 90/60 counted as low, and her own target when she has set one. It names what to
 * ask her doctor; it never names a cause or a medicine change.
 */
export const LEVELS = {
  today: { rank: 3, headline: 'Call her doctor today' },
  week: { rank: 2, headline: 'Call her doctor this week' },
  visit: { rank: 1, headline: 'Share at her next visit' },
  ok: { rank: 0, headline: 'No call needed this week' },
}
const bp = (x) => `${x.sys}/${x.dia}`
function assess({ week, am, pm, checks, change, list, slotsDone, own }) {
  let level = 'ok'
  const reasons = [], questions = []
  const raise = (l) => { if (LEVELS[l].rank > LEVELS[level].rank) level = l }
  const stage2 = (x) => x.sys >= 140 || x.dia >= 90
  const stage1 = (x) => x.sys >= 130 || x.dia >= 80

  const severe = checks.filter((c) => c.sys >= 180 || c.dia >= 120)
  if (severe.length) { raise('today'); reasons.push(`${severe.length} ${severe.length === 1 ? 'check was' : 'checks were'} 180/120 or higher (severe range).`) }

  const periods = [['Weekly', week], ['Morning', am.n ? am : null], ['Evening', pm.n ? pm : null]].filter(([, x]) => x)
  const s2 = periods.filter(([, x]) => stage2(x))
  if (s2.length) {
    raise('week')
    reasons.push(`${s2.map(([l, x]) => `${l} average ${bp(x)}`).join(', ')}: in the Stage 2 high range (140/90 or higher).`)
  } else {
    const s1 = periods.filter(([, x]) => stage1(x))
    if (s1.length) { raise('visit'); reasons.push(`${s1.map(([l, x]) => `${l} average ${bp(x)}`).join(', ')}: in the Stage 1 high range (130/80 or higher).`) }
  }
  if (own) {
    const over = periods.filter(([, x]) => x.sys > own.sys || x.dia > own.dia)
    if (over.length) { raise(over.some(([, x]) => x.sys >= own.sys + 10 || x.dia >= own.dia + 10) ? 'week' : 'visit'); reasons.push(`Above her target of ${own.sys}/${own.dia}.`) }
  }
  if (change && change.sys >= 10 && stage1(week)) { raise('week'); reasons.push(`Up ${change.sys}/${change.dia} from the week before.`); questions.push('Ask whether her plan should change, since her average went up this week.') }
  else if (change && change.sys >= 5) reasons.push(`Up ${change.sys}/${change.dia} from the week before.`)

  const lows = checks.filter((c) => c.sys < 90 || c.dia < 60)
  const dizzyLow = lows.some((c) => c.readings.some((r) => (r.tags || []).includes('dizzy')))
  if (lows.length >= 2 || dizzyLow) { raise('week'); reasons.push(`${lows.length} ${lows.length === 1 ? 'check was' : 'checks were'} below 90/60${dizzyLow ? ', and she felt dizzy' : ''}.`) }
  else if (lows.length) reasons.push('1 check was below 90/60.')
  if (lows.length) questions.push('Ask whether her low readings could make her dizzy or unsteady.')

  const dizzy = list.filter((r) => (r.tags || []).includes('dizzy')).length
  if (dizzy && !dizzyLow) reasons.push(`She marked "Felt dizzy" ${dizzy === 1 ? 'once' : `${dizzy} times`}.`)

  if (am.n && pm.n && am.sys - pm.sys >= 10) {
    raise('visit')
    reasons.push(`Mornings averaged ${am.sys - pm.sys} higher than evenings.`)
    questions.push('Ask whether her medicine schedule covers the morning hours, and whether a 24-hour blood pressure monitor would help.')
  }
  if (slotsDone < 8) { raise('visit'); reasons.push(`Only ${slotsDone} of 14 checks were done, so the picture is incomplete.`) }
  if (level === 'ok') reasons.push('Her averages were under 130/80 and no check was very high or low.')
  if (level !== 'ok') questions.push('Bring this week\'s numbers or the doctor report from the Doctor tab.')
  return { level, headline: LEVELS[level].headline, reasons, questions }
}

/** "4/2 higher than the week before", "about the same as the week before", or null with no earlier week. */
export function changeText(change) {
  if (!change) return null
  const { sys, dia } = change
  if (Math.abs(sys) <= 2 && Math.abs(dia) <= 2) return 'About the same as the week before'
  if (sys >= 0 && dia >= 0) return `${sys}/${dia} higher than the week before`
  if (sys <= 0 && dia <= 0) return `${-sys}/${-dia} lower than the week before`
  return `${sys > 0 ? `Top ${sys} higher` : `Top ${-sys} lower`}, bottom ${dia > 0 ? `${dia} higher` : `${-dia} lower`} than the week before`
}

/** The Sunday notification: { title, body }, e.g. "Sheri's week: Call her doctor this week" / "Average 138/84 · mornings 145/87 · evenings 131/80". */
export function weeklyPush(rep, name, self = false) {
  if (!rep) return null
  const head = self ? rep.advice.headline.replace('her doctor', 'your doctor').replace('her next', 'your next') : rep.advice.headline
  const parts = [`Average ${rep.week.sys}/${rep.week.dia}`]
  if (rep.am.n) parts.push(`mornings ${rep.am.sys}/${rep.am.dia}`)
  if (rep.pm.n) parts.push(`evenings ${rep.pm.sys}/${rep.pm.dia}`)
  return { title: `${self || !name ? 'Your week' : `${name}'s week`}: ${head}`, body: parts.join(' · ') }
}

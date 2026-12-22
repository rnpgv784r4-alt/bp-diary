import { medLine, medsOf } from './meds.js'
import { CATEGORIES, CATEGORY_ORDER, categorize } from './bpCategories.js'
import { addDays, dayKey, fmtDate, fmtTime, keyToDate } from './dates.js'
import { checkAvg, groupChecks } from './checks.js'
import { cleanExercise, exerciseLine, exerciseStats } from './exercise.js'

export const TAGS = [
  { id: 'meds', label: 'Took meds', emoji: '💊' },
  { id: 'rested', label: 'Rested 5 min', emoji: '🪑' },
  { id: 'rested2', label: 'Rested 2 min', emoji: '🪑' },
  { id: 'dizzy', label: 'Felt dizzy', emoji: '😵‍💫' },
  { id: 'headache', label: 'Headache', emoji: '🤕' },
]
export const tagLabel = (id) => TAGS.find((t) => t.id === id)?.label ?? id

export const RANGES = [
  { days: 7, label: 'Last 7 Days' },
  { days: 14, label: 'Last 14 Days' },
  { days: 30, label: 'Last 30 Days' },
  { days: 0, label: 'All Time' },
]

const avgOf = (list, f) => (list.length ? Math.round(list.reduce((a, r) => a + r[f], 0) / list.length) : null)
// Averages count each check once: two readings taken a minute apart are averaged first.
const bp = (list) => (list.length ? `${checkAvg(list, 'sys')}/${checkAvg(list, 'dia')}` : null)

/** Everything the doctor report needs, computed from the stored readings. */
/** `exercise`: her exercise log (settings.exercise). When she keeps one, the report says what was logged in the range. */
export function buildReportData(readings, days, exercise = []) {
  const sorted = [...readings].sort((a, b) => a.ts.localeCompare(b.ts))
  const since = days ? dayKey(addDays(new Date(), -(days - 1))) : null
  const list = since ? sorted.filter((r) => r.date >= since) : sorted
  if (!list.length) return { list, empty: true }

  const am = list.filter((r) => r.session === 'morning')
  const pm = list.filter((r) => r.session === 'evening')
  const pulses = list.filter((r) => r.pulse)
  const bySeverity = [...list].sort((a, b) => b.sys - a.sys || b.dia - a.dia)
  const counts = {}
  list.forEach((r) => {
    const c = categorize(r.sys, r.dia)
    counts[c] = (counts[c] || 0) + 1
  })

  return {
    list,
    empty: false,
    from: keyToDate(list[0].date),
    to: days ? new Date() : keyToDate(list[list.length - 1].date),
    dayCount: new Set(list.map((r) => r.date)).size,
    overall: bp(list),
    morning: bp(am),
    evening: bp(pm),
    morningN: am.length,
    eveningN: pm.length,
    pulse: avgOf(pulses, 'pulse'),
    checkCount: groupChecks(list).length,
    highest: bySeverity[0],
    lowest: bySeverity[bySeverity.length - 1],
    counts,
    exercise: exerciseInRange(exercise, keyToDate(list[0].date), days),
  }
}

/** "3 sessions, 45 minutes" for the report's days, or null when she doesn't keep an exercise log. */
function exerciseInRange(exercise, firstDay, days) {
  const all = cleanExercise(exercise)
  if (!all.length) return null
  const to = new Date()
  const from = days ? addDays(to, -(days - 1)) : firstDay
  return exerciseLine(exerciseStats(all, from, to))
}

export const readingLine = (r) => `${r.sys}/${r.dia} on ${fmtDate(new Date(r.ts))} (${r.session === 'morning' ? 'AM' : 'PM'})`

/** Plain text for pasting into a MyChart / patient-portal message. */
export function buildSummaryText(data, settings) {
  if (data.empty) return ''
  const lines = []
  lines.push(`Home Blood Pressure Summary${settings.name ? ` for ${settings.name}` : ''}`)
  lines.push(`${fmtDate(data.from)} to ${fmtDate(data.to)}: ${data.list.length} readings over ${data.dayCount} days`)
  lines.push('')
  lines.push(`Overall average: ${data.overall} mmHg`)
  if (data.morning) lines.push(`Morning average: ${data.morning} mmHg (${data.morningN} readings)`)
  if (data.evening) lines.push(`Evening average: ${data.evening} mmHg (${data.eveningN} readings)`)
  if (data.pulse) lines.push(`Average pulse: ${data.pulse} bpm`)
  if (data.checkCount < data.list.length) lines.push('Readings taken a minute apart are averaged and counted once in these averages.')
  lines.push(`Highest: ${readingLine(data.highest)}`)
  lines.push(`Lowest: ${readingLine(data.lowest)}`)
  lines.push('')
  lines.push(
    'By AHA category: ' +
      CATEGORY_ORDER.filter((c) => data.counts[c]).map((c) => `${CATEGORIES[c].pdfLabel} ${data.counts[c]}`).join(', '),
  )
  const dizzy = data.list.filter((r) => r.tags?.includes('dizzy')).length
  if (dizzy) lines.push(`Felt dizzy at ${dizzy} reading${dizzy === 1 ? '' : 's'}.`)
  if (data.exercise) lines.push(`Exercise logged: ${data.exercise}`)
  const meds = medsOf(settings)
  if (meds.length) {
    lines.push('')
    lines.push('Current medications:')
    meds.forEach((m) => lines.push(`- ${medLine(m)}`))
  }
  lines.push('')
  lines.push('Self-measured at home with a personal blood pressure monitor.')
  return lines.join('\n')
}

export const rowFor = (r) => {
  const d = new Date(r.ts)
  return {
    date: fmtDate(d),
    time: fmtTime(d),
    session: r.session === 'morning' ? 'Morning' : 'Evening',
    sys: r.sys,
    dia: r.dia,
    pulse: r.pulse ?? '',
    cat: CATEGORIES[categorize(r.sys, r.dia)].pdfLabel,
    catKey: categorize(r.sys, r.dia),
    tags: (r.tags || []).map(tagLabel).join(', '),
  }
}

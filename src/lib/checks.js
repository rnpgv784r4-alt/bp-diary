/**
 * A "check" is one sitting: the readings taken in the same morning or evening session within
 * a few minutes of each other. The American Heart Association suggests two readings one minute
 * apart, averaged. Grouping is worked out from the times, so nothing extra is stored and it works
 * for typed readings and cuff readings alike.
 */
export const CHECK_GAP_MS = 10 * 60 * 1000

const mean = (list, f) => Math.round(list.reduce((a, r) => a + r[f], 0) / list.length)

export function groupChecks(readings) {
  const sorted = [...(readings || [])].filter((r) => r && r.ts).sort((a, b) => a.ts.localeCompare(b.ts))
  const groups = []
  for (const r of sorted) {
    const g = groups[groups.length - 1]
    const prev = g?.[g.length - 1]
    if (prev && prev.date === r.date && prev.session === r.session && Date.parse(r.ts) - Date.parse(prev.ts) <= CHECK_GAP_MS) g.push(r)
    else groups.push([r])
  }
  return groups.map((list) => {
    const pulses = list.filter((r) => r.pulse)
    return {
      readings: list,
      date: list[0].date,
      session: list[0].session,
      ts: list[list.length - 1].ts,
      sys: mean(list, 'sys'),
      dia: mean(list, 'dia'),
      pulse: pulses.length ? mean(pulses, 'pulse') : null,
    }
  })
}

/** The check a reading belongs to. */
export function checkOf(readings, reading) {
  if (!reading) return null
  return groupChecks(readings).find((c) => c.readings.some((r) => r.id === reading.id)) || null
}

/** Average across checks, so two readings taken one minute apart count once. */
export function checkAvg(readings, field) {
  const checks = groupChecks(readings)
  return checks.length ? mean(checks, field) : null
}

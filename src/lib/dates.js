export const pad = (n) => String(n).padStart(2, '0')

/** Local calendar day, e.g. "2026-12-02". */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const keyToDate = (k) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const addDays = (d, n) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export const fmtLongDate = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
export const fmtShortDate = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
export const fmtDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
export const fmtTime = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/** Today at the given "HH:MM". */
export const timeToday = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date()
  d.setHours(h, m, 0, 0)
  return d
}

/** "20:00" -> "8:00 PM" */
export const fmtClock = (hhmm) => fmtTime(timeToday(hhmm))

/** "just now", "5 min ago", "2 hr ago", "Dec 1" */
export function fmtAgo(ts, now = Date.now()) {
  if (!ts) return ''
  const m = Math.round((now - ts) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hr ago`
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** "Wednesday, Dec 2, 2026" */
export const fmtFullDate = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })
/** "Tue, Dec 1" */
export const fmtDayShort = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
/** "Nov 26" */
export const fmtMonthDay = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
export const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }

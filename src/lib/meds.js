/**
 * Medications: settings.meds = [{ id, name, strength, directions, prescriber,
 * pharmacy, pharmacyPhone, rx, refills, takeIfSys, recheckMin }]. Shared with family like the doctors.
 * takeIfSys / recheckMin (optional, Dec 11): a medicine the doctor said to take only when the top number
 * reaches a level, and when to check again. The app never suggests these numbers; the person types them in.
 */

export const MED_FIELDS = [
  { key: 'name', label: 'Medicine name', placeholder: 'e.g. Lisinopril', max: 80 },
  { key: 'strength', label: 'Strength', placeholder: 'e.g. 10 mg', max: 40 },
  { key: 'directions', label: 'Directions', placeholder: 'e.g. Take 1 tablet by mouth once daily', max: 200, long: true },
  { key: 'prescriber', label: 'Prescribed by', placeholder: 'e.g. Dr. Patel', max: 60 },
  { key: 'pharmacy', label: 'Pharmacy', placeholder: 'e.g. Walgreens', max: 60 },
  { key: 'pharmacyPhone', label: 'Pharmacy phone', placeholder: 'e.g. 615-555-0100', max: 30, tel: true },
  { key: 'rx', label: 'Rx number', placeholder: 'e.g. 1234567', max: 30 },
  { key: 'refills', label: 'Refills', placeholder: 'e.g. 2 refills before 03/01/2027', max: 60 },
]

const newId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export const blankMed = () => ({ id: newId(), ...Object.fromEntries(MED_FIELDS.map((f) => [f.key, ''])) })

const shownCache = new WeakMap() // one normal-case copy per stored list, so the same list gives the same array every render
export function medsOf(settings) {
  const list = settings?.meds
  if (!Array.isArray(list)) return []
  if (!shownCache.has(list)) shownCache.set(list, list.map(normalMed))
  return shownCache.get(list)
}

/* Normal case for medicine words (Lee, Dec 13): pill bottles print in ALL CAPS, so scanned names came in as
   "CLOPIDOGREL TABLETS 75MG". Only text with no small letters at all is changed, so anything typed in normal or
   mixed case stays exactly as typed. Release codes and abbreviations stay in capitals; units take their usual form. */
const KEEP_CAPS = new Set(['ER', 'XR', 'XL', 'SR', 'CR', 'DR', 'IR', 'LA', 'CD', 'EC', 'ODT', 'DS', 'HCTZ', 'IU', 'PM', 'AM', 'SL', 'USP', 'OTC', 'II', 'III', 'D2', 'D3', 'B6', 'B12', 'K2', 'ACE', 'CVS', 'HFA'])
const UNITS = { MG: 'mg', MCG: 'mcg', ML: 'mL', MEQ: 'mEq', G: 'g', GM: 'g', HCL: 'HCl', UNIT: 'unit', UNITS: 'units' }
export function normalCase(text) {
  const str = String(text ?? '')
  if (/[a-z]/.test(str) || (str.match(/[A-Z]/g) || []).length < 2) return str // already normal or mixed case: leave it
  let out = str.replace(/(\d)(MCG|MEQ|MG|ML|GM|G|UNITS?|IU)\b/g, '$1 $2') // "75MG" → "75 MG" (made "75 mg" below)
  out = out.replace(/[A-Z0-9]+/g, (w) => (KEEP_CAPS.has(w) ? w : UNITS[w] || w.toLowerCase()))
  // Capital at the start and after a sentence's end
  return out.replace(/(^|[.!?]\s+)([a-z])/g, (_, a, b) => a + b.toUpperCase())
}
/** Same medicine list, ignoring spaces: so writing "75MG" as "75 mg" (normal case, Dec 13) never starts a new Meals review. */
export const sameMedSig = (a, b) => typeof a === 'string' && typeof b === 'string' && a.replace(/\s+/g, '') === b.replace(/\s+/g, '')
/** The medicine with its name, strength and directions in normal case (display and saving). */
export function normalMed(m) {
  if (!m || typeof m !== 'object') return m
  let out = m
  for (const k of ['name', 'strength', 'directions']) {
    if (typeof m[k] !== 'string') continue
    const v = normalCase(m[k])
    if (v !== m[k]) out = { ...out, [k]: v }
  }
  return out
}

/** Trim every field to its limit and drop anything unexpected. */
export function cleanMed(m) {
  const out = { id: String(m?.id || newId()).slice(0, 40) }
  m = normalMed(m) // saved in normal case, so a scanned bottle's ALL CAPS never comes back (Dec 13)
  for (const f of MED_FIELDS) out[f.key] = String(m?.[f.key] ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, f.max)
  const sys = Math.round(Number(m?.takeIfSys))
  out.takeIfSys = sys >= 100 && sys <= 250 ? sys : null
  const mins = Math.round(Number(m?.recheckMin))
  out.recheckMin = out.takeIfSys && mins >= 5 && mins <= 240 ? mins : null
  return out
}

/** Medicines whose "take when the top number is at or above" level this reading reaches (highest level first). */
export function rescueMedsFor(settings, sys) {
  return medsOf(settings)
    .filter((m) => m.takeIfSys && Number(sys) >= m.takeIfSys)
    .sort((a, b) => b.takeIfSys - a.takeIfSys)
}

/** "Take when top number is 170 or higher" line for a medicine, or ''. */
export function takeIfLine(m) {
  return m?.takeIfSys ? `Take when top number is ${m.takeIfSys} or higher` : ''
}

/** One line for reports: "Lisinopril 10 mg - Take 1 tablet daily (Dr. Patel)". */
export function medLine(m) {
  const head = [m.name, m.strength].filter(Boolean).join(' ')
  return `${head || 'Medicine'}${m.directions ? ` - ${m.directions}` : ''}${m.prescriber ? ` (${m.prescriber})` : ''}`
}

/** The medications card's one-line summary (Dec 13): the first few names, then how many more.
 *  Display only: the list itself is untouched. "more" counts every other medicine, named or not
 *  (none when no medicine has a name yet: then the count alone says it). */
export function medSummary(list, shown = 4) {
  const meds = Array.isArray(list) ? list : []
  const names = meds.map((m) => String(m?.name || '').trim()).filter(Boolean).slice(0, shown)
  return { count: meds.length, names, more: names.length ? meds.length - names.length : 0 }
}

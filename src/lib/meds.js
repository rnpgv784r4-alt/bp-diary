/**
 * Medications: settings.meds = [{ id, name, strength, directions, prescriber,
 * pharmacy, pharmacyPhone, rx, refills }]. Shared with family like the doctors.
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

export function medsOf(settings) {
  return Array.isArray(settings?.meds) ? settings.meds : []
}

/** Trim every field to its limit and drop anything unexpected. */
export function cleanMed(m) {
  const out = { id: String(m?.id || newId()).slice(0, 40) }
  for (const f of MED_FIELDS) out[f.key] = String(m?.[f.key] ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, f.max)
  return out
}

/** One line for reports: "Lisinopril 10 mg - Take 1 tablet daily (Dr. Patel)". */
export function medLine(m) {
  const head = [m.name, m.strength].filter(Boolean).join(' ')
  return `${head || 'Medicine'}${m.directions ? ` - ${m.directions}` : ''}${m.prescriber ? ` (${m.prescriber})` : ''}`
}

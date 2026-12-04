/**
 * Care team: several doctors, each with a type and a phone number.
 * Stored as settings.doctors = [{ id, type, other, name, phone }].
 * settings.doctorName / doctorPhone stay in sync with the main doctor so every
 * older screen (crisis "Call my doctor", the PDF's "Prepared for") keeps working.
 */

export const DOCTOR_TYPES = [
  { id: 'primary', label: 'Primary care' },
  { id: 'cardiologist', label: 'Cardiologist' },
  { id: 'neurologist', label: 'Neurologist' },
  { id: 'nephrologist', label: 'Kidney doctor (nephrologist)' },
  { id: 'endocrinologist', label: 'Endocrinologist' },
  { id: 'other', label: 'Other' },
]

export const typeLabel = (d) =>
  d.type === 'other' ? (d.other?.trim() || 'Doctor') : DOCTOR_TYPES.find((t) => t.id === d.type)?.label || 'Doctor'

export const telHref = (phone) => {
  const digits = String(phone || '').replace(/[^\d+]/g, '')
  return digits.length >= 3 ? `tel:${digits}` : null
}

const newId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** The doctor list, including the single doctor saved by older versions of the app. */
export function doctorsOf(settings) {
  if (Array.isArray(settings?.doctors)) return settings.doctors
  if (settings?.doctorName || settings?.doctorPhone) {
    return [{ id: 'd-legacy', type: 'primary', other: '', name: settings.doctorName || '', phone: settings.doctorPhone || '' }]
  }
  return []
}

/** Primary care first, else the first doctor with a phone, else the first doctor. */
export function mainDoctor(list) {
  return list.find((d) => d.type === 'primary') || list.find((d) => telHref(d.phone)) || list[0] || null
}

/** Settings with a new doctor list (keeps the legacy name/phone fields in sync). */
export function withDoctors(settings, list) {
  const main = mainDoctor(list)
  return { ...settings, doctors: list, doctorName: main?.name || '', doctorPhone: main?.phone || '' }
}

export const blankDoctor = (type = 'primary') => ({ id: newId(), type, other: '', name: '', phone: '' })

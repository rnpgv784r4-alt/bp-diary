import { dayKey } from './dates.js'
import { downloadBlob } from './share.js'

const APP_ID = 'bp-diary'

export function downloadBackup({ readings, settings, favorites }) {
  const payload = { app: APP_ID, version: 1, exportedAt: new Date().toISOString(), readings, settings, favorites }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  downloadBlob(blob, `bp-diary-backup_${dayKey()}.json`)
}

const isReading = (r) =>
  r && typeof r.id === 'string' && typeof r.ts === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
  (r.session === 'morning' || r.session === 'evening') && Number.isFinite(r.sys) && Number.isFinite(r.dia)

/** Reads a backup file. Throws a friendly Error if it isn't a BP Diary backup. */
export async function readBackupFile(file) {
  if (!file || file.size > 5 * 1024 * 1024) throw new Error('That file is too large to be a BP Diary backup.')
  let data
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('That file isn’t a BP Diary backup.')
  }
  if (!data || data.app !== APP_ID || !Array.isArray(data.readings)) {
    throw new Error('That file isn’t a BP Diary backup.')
  }
  const readings = data.readings.filter(isReading).map((r) => ({
    id: r.id, ts: r.ts, date: r.date, session: r.session,
    sys: Math.round(r.sys), dia: Math.round(r.dia),
    pulse: Number.isFinite(r.pulse) ? Math.round(r.pulse) : null,
    tags: Array.isArray(r.tags) ? r.tags.filter((t) => typeof t === 'string') : [],
  }))
  return {
    readings,
    settings: data.settings && typeof data.settings === 'object' ? data.settings : null,
    favorites: Array.isArray(data.favorites) ? data.favorites.filter((f) => typeof f === 'string') : [],
  }
}

/** Adds backup readings to current ones, skipping any already present. */
export function mergeReadings(current, incoming) {
  const ids = new Set(current.map((r) => r.id))
  const merged = [...current, ...incoming.filter((r) => !ids.has(r.id))]
  return merged.sort((a, b) => a.ts.localeCompare(b.ts))
}

import { readJSON } from './storage.js'

/**
 * Family profiles: each person gets a completely separate diary on this phone.
 * The first person keeps the original storage keys, so existing readings carry over.
 */
export const PROFILES_KEY = 'bpdiary.profiles.v1'
export const CURRENT_PROFILE_KEY = 'bpdiary.profile.current'
export const DEFAULT_PROFILE = 'default'

export function keysFor(id) {
  const p = id === DEFAULT_PROFILE ? 'bpdiary' : `bpdiary.p.${id}`
  return {
    readings: `${p}.readings.v1`,
    settings: `${p}.settings.v1`,
    favorites: `${p}.favorites.v1`,
    notified: `${p}.notified.v1`,
    sync: `${p}.sync.v1`,
  }
}

export const loadProfiles = (stored) =>
  Array.isArray(stored) && stored.length && stored.every((p) => p && typeof p.id === 'string')
    ? stored
    : [{ id: DEFAULT_PROFILE }]

/** Name shown for a profile (read from that profile's own settings). */
export const profileName = (id) => readJSON(keysFor(id).settings, {})?.name || ''

export const newProfileId = () => Math.random().toString(36).slice(2, 10)

export function deleteProfileData(id) {
  Object.values(keysFor(id)).forEach((k) => {
    try { localStorage.removeItem(k) } catch { /* ignore */ }
  })
}

/** This phone's own name (first diary that isn't someone you follow), for "who's following" and reactions. */
export function myName() {
  const list = loadProfiles(readJSON(PROFILES_KEY, null))
  const own = list.find((p) => p.kind !== 'follow')
  return own ? profileName(own.id) : ''
}

export const newFollowerId = () =>
  (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`)

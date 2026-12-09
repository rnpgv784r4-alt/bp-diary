import { useEffect, useState } from 'react'

export const KEYS = {
  readings: 'bpdiary.readings.v1',
  settings: 'bpdiary.settings.v1',
  favorites: 'bpdiary.favorites.v1',
  notified: 'bpdiary.notified.v1',
}

export function readJSON(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key))
    return v ?? fallback
  } catch {
    return fallback
  }
}

export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    // Phone storage full or blocked: tell the app so it can warn instead of losing data silently
    window.dispatchEvent(new Event('bpdiary:save-failed'))
    return false
  }
}

/** useState that is saved to localStorage on every change. Data never leaves the phone. */
export function useStoredState(key, initial) {
  const [value, setValue] = useState(() => {
    const stored = readJSON(key, undefined)
    const init = typeof initial === 'function' ? initial(stored) : initial
    return stored === undefined || typeof initial === 'function' ? init : stored
  })
  useEffect(() => {
    writeJSON(key, value)
  }, [key, value])
  return [value, setValue]
}

export const DEFAULT_SETTINGS = {
  name: '',
  doctorName: '',
  doctorPhone: '',
  target: { sys: 120, dia: 80 },
  // How she rests before a reading: 'doctor' = 2 minutes, one reading (default, Dec 9 per her doctor);
  // 'aha' = 5 minutes, then a second reading 1 minute later (American Heart Association).
  restPlan: 'doctor',
  secondReading: false, // follows restPlan: on only with 'aha'
  reminders: {
    morning: '08:00',
    evening: '20:00',
    enabled: false,
    calendarAdded: false,
    configured: false,
  },
}

export function mergeSettings(stored) {
  const s = stored && typeof stored === 'object' ? stored : {}
  // Before Dec 9 there was no restPlan: everyone starts on the 2-minute way. secondReading follows the plan.
  const restPlan = s.restPlan === 'aha' ? 'aha' : 'doctor'
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    restPlan,
    secondReading: restPlan === 'aha',
    target: { ...DEFAULT_SETTINGS.target, ...(s.target || {}) },
    reminders: { ...DEFAULT_SETTINGS.reminders, ...(s.reminders || {}) },
  }
}

import { useEffect, useState } from 'react'
import { useStoredState } from './storage.js'

export const THEME_KEY = 'bpdiary.theme' // 'system' | 'light' | 'dark'

const mq = () => window.matchMedia?.('(prefers-color-scheme: dark)')

/** Day / Night mode. Follows the phone's setting until she picks one. */
export function useTheme() {
  const [pref, setPref] = useStoredState(THEME_KEY, (stored) => (['light', 'dark', 'system'].includes(stored) ? stored : 'system'))
  const [systemDark, setSystemDark] = useState(() => !!mq()?.matches)

  useEffect(() => {
    const m = mq()
    if (!m) return
    const on = (e) => setSystemDark(e.matches)
    m.addEventListener?.('change', on)
    return () => m.removeEventListener?.('change', on)
  }, [])

  const dark = pref === 'system' ? systemDark : pref === 'dark'

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1c2a33' : '#f7f3eb')
  }, [dark])

  return { dark, pref, setPref, toggle: () => setPref(dark ? 'light' : 'dark') }
}

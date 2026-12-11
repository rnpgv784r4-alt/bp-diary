import { useEffect, useState } from 'react'
import { useStoredState } from './storage.js'
import { SCENES, sceneAt } from './scene.js'

export const THEME_KEY = 'bpdiary.theme' // 'system' | 'light' | 'dark'

/** Day / Night mode. Automatic (the default) follows the sky: Night from late dusk until sunrise. */
export function useTheme() {
  const [pref, setPref] = useStoredState(THEME_KEY, (stored) => (['light', 'dark', 'system'].includes(stored) ? stored : 'system'))
  const skyDark = () => !!SCENES[sceneAt()]?.dark
  const [nightSky, setNightSky] = useState(skyDark)

  useEffect(() => {
    const check = () => setNightSky(skyDark())
    const id = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check) }
  }, [])

  const dark = pref === 'system' ? nightSky : pref === 'dark'

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    // The status-bar colour (theme-color) is set in App.jsx from the painting's sky; setting it here too overwrote it (Dec 11)
  }, [dark])

  return { dark, pref, setPref, toggle: () => setPref(dark ? 'light' : 'dark') }
}

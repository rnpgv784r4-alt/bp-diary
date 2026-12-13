import { useEffect, useState } from 'react'
import { useStoredState } from './storage.js'
import { SCENES, sceneAt } from './scene.js'

export const THEME_KEY = 'bpdiary.theme' // 'system' | 'light' | 'dark'
export const LOOK_KEY = 'bpdiary.look' // 'nature' | 'rose' | 'slate' | 'fishing' (this phone only, like Day/Night)

/** The app's style (Lee, Dec 12): Nature = the watercolor paintings; Rose and Slate = a plain, high-contrast
 *  layout with no paintings, for someone who would rather not have nature (warm rose, or cool slate blue).
 *  Same information and tabs in every style; only the look and Today's order change. */
export const LOOKS = [
  { v: 'nature', label: 'Sky paintings', note: 'Soft scenes that change with the time of day' },
  { v: 'rose', label: 'Simple lavender', note: 'Plain and extra clear, cream and soft lavender' },
  { v: 'slate', label: 'Simple blue', note: 'Plain and extra clear, white and navy blue' },
  { v: 'fishing', label: 'Fishing trip', note: 'A watercolor lake with a dock and a rowboat' },
]
// The page color of each simple style, for the phone's status bar
export const LOOK_TOP = { rose: { light: '#fbf5f0', dark: '#241c35' }, slate: { light: '#f5f6f8', dark: '#0b1631' }, fishing: { light: '#fdfdfd', dark: '#2c4560' } } // night: the blue of the painting's top as it shows on the phone, so the iPhone's band runs into the painting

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
  const [look, setLook] = useStoredState(LOOK_KEY, (stored) => (LOOKS.some((l) => l.v === stored) ? stored : 'nature'))

  useEffect(() => {
    // On <html> so sheets and pop-ups (drawn straight into <body>) get the same colors
    if (look === 'nature') delete document.documentElement.dataset.look
    else document.documentElement.dataset.look = look
  }, [look])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    // The status-bar colour (theme-color) is set in App.jsx from the painting's sky; setting it here too overwrote it (Dec 11)
  }, [dark])

  return { dark, pref, setPref, toggle: () => setPref(dark ? 'light' : 'dark'), look, setLook, simple: look !== 'nature' }
}

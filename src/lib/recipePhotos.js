import { useEffect, useRef } from 'react'
import { STARTER_RECIPES, callServer, cleanPhotos, recipesOf, whoOf } from './recipes.js'
import { normCode } from './sync.js'
import { supabaseUrl } from './supabase.js'

/** Photos by recipe id: { src, ai: true } (made by AI for this dish), { src, page } (public-domain example) or false. */
export const photosOf = (settings) => cleanPhotos(settings?.recipePhotos)

/** A short search for a photo of the dish: the AI's own words, or the title before "with". */
export function photoQueryFor(r) {
  const base = r?.photoQuery || String(r?.title || '').split(/,| with | on | over /i)[0]
  return String(base).toLowerCase().replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(-4).join(' ')
}

/** The Meals category illustrations, made once by AI as a matching set (Lee, Dec 14: "I want an illustration", "small icons on a phone screen":
 * bold, simple, transparent, so they read at thumb size on light and dark cards). key: breakfast…dessert or fav. */
export const mealIconSrc = (key) => (supabaseUrl ? `${supabaseUrl}/storage/v1/object/public/recipe-photos/icons/meal-${key}-v3.webp` : '')

const PER_OPEN = 24 // pictures tried each time the app opens (a few seconds each, 3 at a time)
const AT_ONCE = 3

/** Which recipes still need a picture: none yet, or only a public-domain example (replaced by an AI picture). */
export function photosMissing(settings, ai = true) {
  const photos = photosOf(settings)
  return [...recipesOf(settings), ...STARTER_RECIPES].filter((r) => r?.id && (ai ? !photos[r.id]?.ai : !(r.id in photos)))
}

async function aiPhoto(r, who) {
  const data = await callServer({ action: 'photo_ai', ...who, title: r.title, ingredients: (r.ingredients || []).map((i) => i.item).slice(0, 12) })
  return data.photo?.src ? { src: data.photo.src, ai: true } : null
}
async function examplePhoto(r) {
  const q = photoQueryFor(r)
  if (q.length < 3) return false
  const data = await callServer({ action: 'photo', query: q })
  return data.photo?.src ? { src: data.photo.src, ...(data.photo.page ? { page: data.photo.page } : {}) } : false
}

/**
 * Gives every recipe a picture, in the background, up to 24 each time the app opens (Lee, Dec 14):
 * a menu-style picture made by AI for that dish (saved once on the server, so family devices and later opens
 * get it free), or, if that can't be made right now, a public-domain example photo like before.
 * Family devices viewing her Meals make any that are still missing too (Lee, Dec 14); each dish's picture is made
 * once on the server, so whichever device asks first, everyone else gets it free.
 */
export function usePhotoBackfill({ settings, setSettings, readOnly, creds }) {
  const busy = useRef(false)
  const runs = useRef(0)
  const aiOff = useRef(false) // the picture maker isn't set up or keeps failing: example photos only this session
  // Her device: her keys. A family device viewing her Meals: the family code (Lee, Dec 14), AI pictures only.
  const who = readOnly ? (creds?.code ? { code: normCode(creds.code) } : null) : whoOf(creds)
  const missing = readOnly && !who ? [] : photosMissing(settings, !!who && !aiOff.current).filter((r) => !readOnly || !aiOff.current)
  const key = missing.map((r) => r.id).join(',')
  useEffect(() => {
    if (!missing.length || busy.current || runs.current >= 3) return undefined
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return undefined
    const t = setTimeout(async () => {
      busy.current = true
      runs.current += 1
      const found = {}
      const queue = missing.slice(0, PER_OPEN)
      const had = photosOf(settings)
      let failures = 0
      const next = async () => {
        while (queue.length) {
          const r = queue.shift()
          if (who && !aiOff.current) {
            try {
              const p = await aiPhoto(r, who)
              if (p) { found[r.id] = p; continue }
            } catch (e) {
              failures += 1
              if (/set up|too many|busy|own diary/i.test(e.message || '') || failures >= 3) aiOff.current = true
            }
          }
          if (readOnly || r.id in had) continue // keep the example photo it already has; family devices only add AI pictures
          try { found[r.id] = await examplePhoto(r) } catch { queue.length = 0 /* offline: try again on the next open */ }
        }
      }
      await Promise.all(Array.from({ length: AT_ONCE }, next))
      busy.current = false
      if (!Object.keys(found).length) return
      // Only for recipes she still has (the list keeps at most 150).
      setSettings((s) => {
        const ids = new Set([...recipesOf(s), ...STARTER_RECIPES].map((r) => r.id))
        const merged = { ...photosOf(s) }
        for (const [id, p] of Object.entries(found)) if (p || !merged[id]) merged[id] = p
        return { ...s, recipePhotos: cleanPhotos(Object.fromEntries(Object.entries(merged).filter(([id]) => ids.has(id)))) }
      })
    }, runs.current ? 30_000 : 6_000)
    return () => clearTimeout(t)
  }, [readOnly, key, !!who]) // eslint-disable-line react-hooks/exhaustive-deps
}

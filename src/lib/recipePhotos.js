import { useEffect, useRef } from 'react'
import { STARTER_RECIPES, callServer, cleanPhotos, recipesOf } from './recipes.js'

/** Example photos by recipe id: { src, page } or false when no public-domain photo matched. */
export const photosOf = (settings) => cleanPhotos(settings?.recipePhotos)

/** A short search for a photo of the dish: the AI's own words, or the title before "with". */
export function photoQueryFor(r) {
  const base = r?.photoQuery || String(r?.title || '').split(/,| with | on | over /i)[0]
  return String(base).toLowerCase().replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(-4).join(' ')
}

const PER_OPEN = 8

/**
 * Finds a public-domain example photo for each recipe that doesn't have one yet, in the background,
 * up to 8 each time the app opens. Family phones get the photos through her shared Meals.
 */
export function usePhotoBackfill({ settings, setSettings, readOnly }) {
  const busy = useRef(false)
  const runs = useRef(0)
  const photos = photosOf(settings)
  const missing = readOnly ? [] : [...recipesOf(settings), ...STARTER_RECIPES].filter((r) => r?.id && !(r.id in photos))
  const key = missing.map((r) => r.id).join(',')
  useEffect(() => {
    if (readOnly || !missing.length || busy.current || runs.current >= 3) return undefined
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return undefined
    const t = setTimeout(async () => {
      busy.current = true
      runs.current += 1
      const found = {}
      const byQuery = {}
      for (const r of missing.slice(0, PER_OPEN)) {
        const q = photoQueryFor(r)
        if (q.length < 3) { found[r.id] = false; continue }
        if (q in byQuery) { found[r.id] = byQuery[q]; continue }
        try {
          const data = await callServer({ action: 'photo', query: q })
          byQuery[q] = data.photo?.src ? { src: data.photo.src, ...(data.photo.page ? { page: data.photo.page } : {}) } : false
          found[r.id] = byQuery[q]
        } catch { break /* tried again on the next open */ }
      }
      busy.current = false
      if (!Object.keys(found).length) return
      // Newest first, and only for recipes she still has (the list keeps at most 150).
      setSettings((s) => {
        const ids = new Set([...recipesOf(s), ...STARTER_RECIPES].map((r) => r.id))
        const kept = Object.fromEntries(Object.entries(photosOf(s)).filter(([id]) => ids.has(id)))
        return { ...s, recipePhotos: cleanPhotos({ ...found, ...kept }) }
      })
    }, runs.current ? 30_000 : 12_000)
    return () => clearTimeout(t)
  }, [readOnly, key]) // eslint-disable-line react-hooks/exhaustive-deps
}

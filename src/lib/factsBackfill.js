import { useEffect, useRef } from 'react'
import { callServer, factsOf, hasFacts, recipesOf, whoOf } from './recipes.js'

/** Saved recipes that don't have full Nutrition Facts yet (made before Dec 9). */
export const missingFacts = (settings) => recipesOf(settings).filter((r) => !hasFacts(r))

/**
 * Fills in Nutrition Facts for her older recipes, in the background, up to 40 at a time.
 * Runs a few seconds after the app opens (after any medicine review); tries again on the next open
 * if it doesn't work. Family phones get the facts through her shared Meals.
 */
export function useFactsBackfill({ settings, setSettings, creds, readOnly }) {
  const tried = useRef(0)
  const missing = readOnly ? [] : missingFacts(settings)
  const key = missing.map((r) => r.id).join(',')
  useEffect(() => {
    if (readOnly || !missing.length || !creds || !whoOf(creds)) return undefined
    if (tried.current >= 2) return undefined
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return undefined
    const t = setTimeout(async () => {
      tried.current += 1
      try {
        const recipes = missing.slice(0, 40).map((r) => ({
          id: r.id, title: r.title, servings: r.servings,
          items: r.ingredients.map((i) => `${i.amount ? `${i.amount} ` : ''}${i.item}`),
        }))
        const data = await callServer({ action: 'facts', ...whoOf(creds), recipes })
        const facts = data.facts && typeof data.facts === 'object' ? data.facts : {}
        if (!Object.keys(facts).length) return
        setSettings((s) => ({
          ...s,
          recipes: recipesOf(s).map((r) => (facts[r.id] && !hasFacts(r) ? { ...r, ...factsOf(facts[r.id]) } : r)),
        }))
      } catch { /* tried again later (once more now, then on the next open) */ }
    }, tried.current ? 120_000 : 9000)
    return () => clearTimeout(t)
  }, [readOnly, key, !!creds]) // eslint-disable-line react-hooks/exhaustive-deps
}

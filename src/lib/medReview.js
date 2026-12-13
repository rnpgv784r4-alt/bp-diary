import { useEffect, useRef } from 'react'
import { medsOf, sameMedSig } from './meds.js'
import { STARTER_RECIPES, callServer, recipesOf, weekPlanOf, whoOf } from './recipes.js'

/** Her medicine list as one string (names and strengths), to notice when it changes. */
export function medSig(meds) {
  return meds.map((m) => `${m.name || ''} ${m.strength || ''}`.trim().toLowerCase()).filter(Boolean).sort().join('; ')
}

/** Recipe ids left out by the last medicine review: { [id]: reason }. */
export const reviewFlagsOf = (settings) => {
  const f = settings?.medReview?.flagged
  return f && typeof f === 'object' && !Array.isArray(f) ? f : {}
}

/**
 * When a medicine is added, changed or removed (and Meals is set up), her recipes are reviewed
 * against the new list. Risky ones are left out, taken off this week's shopping list, and she gets
 * a notice that Meals was updated. Waits a few seconds so several changes go in one review.
 */
export function useMedReview({ settings, setSettings, creds, readOnly, notify }) {
  const busy = useRef(false)
  const meds = medsOf(settings)
  const sig = medSig(meds)
  const setup = settings?.mealsSetup === 'done'
  const last = settings?.medReview?.sig
  useEffect(() => {
    if (readOnly || !setup) return undefined
    // First time: remember today's list; the weekly recipes already took it into account.
    if (last === undefined) {
      setSettings((s) => (s.medReview ? s : { ...s, medReview: { sig, flagged: {}, at: '' } }))
      return undefined
    }
    if (last === sig || sameMedSig(last, sig) || busy.current || !creds || !whoOf(creds)) return undefined
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return undefined
    const t = setTimeout(async () => {
      busy.current = true
      try {
        const all = [...recipesOf(settings), ...STARTER_RECIPES]
        const recipes = all.slice(0, 100).map((r) => ({ id: r.id, title: r.title, items: r.ingredients.map((i) => i.item) }))
        const names = meds.map((m) => `${m.name || ''} ${m.strength || ''}`.trim()).filter(Boolean)
        const data = names.length
          ? await callServer({ action: 'review', ...whoOf(creds), meds: names, recipes })
          : { flagged: {} }
        const flagged = data.flagged && typeof data.flagged === 'object' ? data.flagged : {}
        const n = Object.keys(flagged).length
        setSettings((s) => ({
          ...s,
          medReview: { sig, flagged, at: new Date().toISOString() },
          weekPlan: weekPlanOf(s).filter((id) => !flagged[id]),
        }))
        notify(n
          ? `Meals updated after reviewing your medicine changes. ${n === 1 ? '1 recipe was' : `${n} recipes were`} taken out.`
          : 'Meals updated after reviewing your medicine changes. All your recipes still fit.')
      } catch {
        /* tried again the next time the app opens */
      } finally {
        busy.current = false
      }
    }, 4000)
    return () => clearTimeout(t)
  }, [readOnly, setup, sig, last, !!creds]) // eslint-disable-line react-hooks/exhaustive-deps
}

import { supabase } from './supabase.js'
import { AI_PHOTO, STARTER_RECIPES, cleanPhotos, cleanRecipe, favRecipesOf, recipesOf } from './recipes.js'
import { appUrl } from './share.js'

/*
 * Shared recipe links (Lee, Dec 14): "Share" on a recipe sends a short link (…/bp-diary/?recipe=<id>) that opens
 * that recipe on the BP Diary site, so the person can look around the app. Only the dish is sent and stored:
 * no names, no diary, no medicines, no notes, no prices or "have it" marks, no week or reasons it was picked.
 */
const OPENVERSE = /^https:\/\/api\.openverse\.org\/v1\/images\/[0-9a-f-]{36}\/thumb\/$/
export const RECIPE_PARAM = 'recipe'
export const sharedRecipeId = () => {
  try {
    const id = new URLSearchParams(location.search).get(RECIPE_PARAM)
    return id && /^[0-9a-f]{12}$/.test(id) ? id : null
  } catch { return null }
}

/** The dish only, ready to share. */
export function publicRecipe(r, photo) {
  const c = cleanRecipe(r)
  const { id, photoQuery, ...dish } = c // eslint-disable-line no-unused-vars
  const src = String(photo?.src || '')
  return {
    ...dish,
    ingredients: dish.ingredients.map(({ item, amount }) => ({ item, amount })),
    ...(AI_PHOTO.test(src) ? { photo: src, ai: true } : OPENVERSE.test(src) ? { photo: src } : {}),
  }
}

/** Makes (or finds) the short link for a recipe. */
export async function recipeLink(r, photo) {
  if (!supabase) throw new Error('Sharing needs the BP Diary server.')
  const { data, error } = await supabase.rpc('bp_share_recipe', { p_data: publicRecipe(r, photo) })
  if (error || typeof data !== 'string') throw new Error('Couldn’t make the link. Try again.')
  return `${appUrl()}?${RECIPE_PARAM}=${data}`
}

/** A shared recipe by id, checked again before it's shown; null if not found. */
export async function fetchSharedRecipe(id) {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('bp_get_recipe', { p_id: id })
  if (error || !data || typeof data !== 'object') return null
  const r = cleanRecipe(data, {})
  const src = String(data.photo || '')
  return { ...r, ...(AI_PHOTO.test(src) ? { photo: src, ai: true } : OPENVERSE.test(src) ? { photo: src } : {}) }
}

/** Shares the link through the share sheet, or copies it. 'shared' | 'copied' | 'cancelled'. */
export async function shareRecipeLink(r, photo) {
  const url = await recipeLink(r, photo)
  const text = `${r.title}: a heart-healthy, low-sodium recipe from BP Diary.`
  if (navigator.share) {
    try {
      await navigator.share({ title: r.title, text, url })
      return 'shared'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled'
    }
  }
  await navigator.clipboard.writeText(`${text} ${url}`)
  return 'copied'
}

/*
 * Into her own app (Lee, Dec 15). A shared link opened in the installed app (Android opens in-scope links there),
 * or pasted into Meals (iPhone always opens links in Safari, and Safari can't hand anything to the Home Screen app,
 * so the Safari page copies the link and Meals pastes it), saves the dish to her recipes and Favorites.
 */
export const SHARED_EVENT = 'bpdiary:shared-recipe' // detail: { id } — opens a shared recipe inside the app
const INCOMING = 'bpdiary.incomingRecipe' // sessionStorage: the dish to save once her diary opens

/** The recipe id in a pasted message or link, or null. */
export function recipeIdIn(text) {
  const m = String(text || '').match(/[?&]recipe=([0-9a-f]{12})(?![0-9a-z])/i)
  return m ? m[1].toLowerCase() : null
}
export const sharedLinkFor = (id) => `${appUrl()}?${RECIPE_PARAM}=${id}`

export function stashIncoming(id, recipe) {
  try { sessionStorage.setItem(INCOMING, JSON.stringify({ id, recipe })) } catch { /* private mode */ }
}
export function takeIncoming() {
  try {
    const raw = sessionStorage.getItem(INCOMING)
    sessionStorage.removeItem(INCOMING)
    const x = raw ? JSON.parse(raw) : null
    return x && /^[0-9a-f]{12}$/.test(x.id) && x.recipe && typeof x.recipe === 'object' ? x : null
  } catch { return null }
}

/**
 * Adds a shared dish to her saved recipes and Favorites, with its picture.
 * Returns { settings, id, already } — already: it was in her recipes (or is a built-in one) and is now a favorite.
 */
export function addSharedRecipe(s, shareId, recipe) {
  const title = String(recipe?.title || '').trim().toLowerCase()
  const list = recipesOf(s)
  const favs = favRecipesOf(s)
  const known = list.find((r) => r.id === `sh-${shareId}` || r.title.trim().toLowerCase() === title)
    || STARTER_RECIPES.find((r) => r.title.trim().toLowerCase() === title)
  const fav = (id) => [id, ...favs.filter((x) => x !== id)].slice(0, 40)
  if (known) return { settings: { ...s, favRecipes: fav(known.id) }, id: known.id, already: true }
  const id = `sh-${shareId}`
  const { photo, ai, ...dish } = recipe
  const clean = cleanRecipe({ ...dish, id })
  const src = String(photo || '')
  const pic = AI_PHOTO.test(src) ? { src, ai: true } : OPENVERSE.test(src) ? { src } : null
  return {
    settings: {
      ...s,
      recipes: [clean, ...list].slice(0, 80),
      favRecipes: fav(id),
      ...(pic ? { recipePhotos: cleanPhotos({ ...(s.recipePhotos || {}), [id]: pic }) } : {}),
    },
    id,
    already: false,
  }
}

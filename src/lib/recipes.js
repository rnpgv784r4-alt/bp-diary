import { supabase } from './supabase.js'
import { cleanExercise, exerciseOf } from './exercise.js'

/**
 * Eat Well: heart-healthy, low-sodium recipes.
 * - A built-in starter set (below), so the tab is never empty and works offline.
 * - Once a week the phone asks the server for 3 new recipes (Claude), sending only the
 *   medicine NAMES. The server rejects any recipe over the sodium limit or with salt or a
 *   salt substitute; this file checks again against her medicines on the phone.
 */

/** Most sodium one serving may have (mg). Matches the server check. */
export const SODIUM_LIMIT = 600

// ------------------------------------------------------------ medicines ----
// Medicines where a food can be risky. Matched on the medicine name she saved (Doctor tab).
const POTASSIUM_MEDS = [
  /pril\b/i, // ACE inhibitors: lisinopril, enalapril, benazepril, ramipril…
  /sartan\b/i, // ARBs: losartan, valsartan, olmesartan…
  /spironolactone|aldactone|eplerenone|inspra|amiloride|triamterene|dyazide|maxzide|entresto|sacubitril/i,
]
const GRAPEFRUIT_MEDS = [
  /felodipine|nifedipine|nisoldipine|procardia|adalat/i,
  /simvastatin|zocor|lovastatin|mevacor|atorvastatin|lipitor/i,
  /amiodarone|cyclosporine|tacrolimus/i,
]
const VITAMIN_K_MEDS = [/warfarin|coumadin|jantoven/i]

const POTASSIUM_SALT = /salt substitute|potassium chloride|no ?salt\b(?!.*added)|nu-?salt|lite salt|morton lite|half salt/i
const GRAPEFRUIT = /grapefruit|pomelo|seville orange/i
const LEAFY_GREENS = /spinach|kale|collard|turnip green|swiss chard|mustard green|broccoli|brussels sprout/i
const LICORICE = /licorice|liquorice/i

/**
 * What her medicines mean for food. Returns { rules: [{ key, med, text }] } where each rule
 * names the medicine that triggered it, in plain words for the Eat Well screen.
 */
export function medRules(meds = []) {
  const rules = []
  const add = (key, med, text) => { if (!rules.some((r) => r.key === key)) rules.push({ key, med, text }) }
  for (const m of meds) {
    const name = String(m?.name || '').trim()
    if (!name) continue
    if (POTASSIUM_MEDS.some((re) => re.test(name))) {
      add('potassiumSalt', name, 'No salt substitutes like NoSalt or Nu-Salt. They’re made with potassium, which can build up with this medicine.')
    }
    if (GRAPEFRUIT_MEDS.some((re) => re.test(name))) {
      add('grapefruit', name, 'No grapefruit or grapefruit juice. It can change how much of this medicine gets into your blood.')
    }
    if (VITAMIN_K_MEDS.some((re) => re.test(name))) {
      add('vitaminK', name, 'Keep leafy greens about the same from week to week. Big changes affect how this medicine works.')
    }
  }
  return { rules }
}

const textOf = (r) => [r.title, ...(r.ingredients || []).map((i) => `${i.item} ${i.amount || ''}`)].join(' \n ')

/** Why a recipe isn't safe for her, or '' if it's fine. Removes risky recipes; leafy greens only get a note. */
export function recipeProblem(recipe, rules = []) {
  const t = textOf(recipe)
  if (LICORICE.test(t)) return 'licorice'
  if (POTASSIUM_SALT.test(t)) return 'potassiumSalt' // never in any recipe, medicine or not
  if (rules.some((r) => r.key === 'grapefruit') && GRAPEFRUIT.test(t)) return 'grapefruit'
  if (!(recipe.sodiumMg >= 0) || recipe.sodiumMg > SODIUM_LIMIT) return 'sodium'
  return ''
}

/** A gentle note to show on a recipe (not a reason to hide it). */
export function recipeNote(recipe, rules = []) {
  if (rules.some((r) => r.key === 'vitaminK') && LEAFY_GREENS.test(textOf(recipe))) {
    return 'Has leafy greens. With your blood thinner, keep how much you eat about the same each week.'
  }
  return ''
}

// --------------------------------------------------------- health needs ----
// Asked once before Meals is used. Each answer narrows the recipes.
export const CONDITIONS = [
  { key: 'diabetes', label: 'Diabetes or prediabetes', note: 'Recipes over 60 g of carbs per serving are left out, and each recipe shows its carbs.' },
  { key: 'kidney', label: 'Kidney disease', note: 'Recipes high in potassium (like potatoes, beans, tomatoes, spinach, oranges) are left out. Your kidney doctor or dietitian sets your exact limits.' },
  { key: 'heartFailure', label: 'Heart failure', note: 'Sodium is kept under 450 mg per serving. Follow any fluid limit your doctor gave you.' },
  { key: 'cholesterol', label: 'High cholesterol', note: 'No butter, cream, red meat or full-fat cheese.' },
  { key: 'gout', label: 'Gout', note: 'No shellfish, organ meats, sardines, anchovies or red meat.' },
  { key: 'gluten', label: 'Celiac disease or gluten-free', note: 'No wheat, barley, rye, regular bread, pasta or soy sauce.' },
  { key: 'chewing', label: 'Trouble chewing or swallowing', note: 'New recipes favor soft, tender foods.' },
  { key: 'vegetarian', label: 'Vegetarian (no meat or fish)', note: 'No meat, poultry or fish.' },
  { key: 'stroke', label: 'Had a stroke or mini-stroke (TIA)', note: 'Recipes focus on stroke prevention: vegetables, fish, beans, whole grains and olive oil.' },
]
// The eating plan her doctor recommended. Every recipe follows it, inside the sodium and carb limits.
export const PLANS = [
  { key: 'mediterranean', label: 'Mediterranean', note: 'Olive oil, fish and seafood, beans, vegetables, fruit, whole grains and nuts. Little red meat or sweets. Still kept low in sodium.' },
  { key: 'dash', label: 'DASH (for blood pressure)', note: 'Vegetables, fruit, whole grains, beans, fish, chicken and low-fat dairy. Low in sodium.' },
  { key: 'none', label: 'No plan from my doctor', note: 'Heart-healthy and low in sodium.' },
]
export const planOf = (diet) => PLANS.find((p) => p.key === diet?.plan) || PLANS[2]

export const ALLERGIES = [
  { key: 'peanuts', label: 'Peanuts' },
  { key: 'treeNuts', label: 'Tree nuts (walnuts, almonds, pecans…)' },
  { key: 'fish', label: 'Fish' },
  { key: 'shellfish', label: 'Shellfish' },
  { key: 'eggs', label: 'Eggs' },
  { key: 'milk', label: 'Milk or dairy' },
  { key: 'soy', label: 'Soy' },
  { key: 'wheat', label: 'Wheat' },
]

const FISH = /salmon|tuna|\bcod\b|tilapia|trout|halibut|catfish|\bfish\b|sardine|anchov|mackerel|haddock|flounder/i
const SHELLFISH = /shrimp|crab|lobster|scallop|clam|mussel|oyster|crawfish|shellfish/i
const MEAT = /chicken|turkey|beef|pork|lamb|veal|bacon|ham\b|sausage|steak|meat/i
const WHEAT = /wheat|\bflour\b|bread|pasta|spaghetti|noodle|couscous|cracker|tortilla(?!.*corn)|bulgur|panko|breadcrumb/i
const AVOID = {
  peanuts: /peanut/i,
  treeNuts: /walnut|almond(?! milk)|pecan|cashew|pistachio|hazelnut|macadamia|pine nut|brazil nut/i,
  fish: FISH,
  shellfish: SHELLFISH,
  eggs: /\beggs?\b(?!plant)/i,
  milk: /(?<!(soy|almond|oat|coconut|rice) )\bmilk\b|yogurt|cheese|(?<!(peanut|almond|nut) )\bbutter\b|\bcream\b|parmesan|mozzarella|ricotta|whey/i,
  soy: /\bsoy|tofu|edamame|tempeh|miso/i,
  wheat: WHEAT,
  kidney: /potato|(?<!green )\bbeans?\b|lentil|tomato|spinach|avocado|banana|orange|dried fruit|raisin|prune|chickpea/i,
  cholesterol: /\bbutter\b|\bcream\b|beef|pork|\bsteak\b|lard|coconut oil|bacon|sausage|(?<!(low-fat|part-skim|reduced-fat) )cheese/i,
  gout: /liver|kidneys?\b|organ meat|sweetbread|sardine|anchov|mussel|scallop|shrimp|crab|lobster|beef|pork|lamb|venison|beer/i,
  gluten: /wheat|barley|\brye\b|\bflour\b|bread|pasta|spaghetti|noodle|couscous|cracker|bulgur|panko|breadcrumb|soy sauce|(?<!gluten-free )\boats?\b/i,
  vegetarian: new RegExp(`${MEAT.source}|${FISH.source}|${SHELLFISH.source}`, 'i'),
}

export const blankDiet = () => ({ answered: false, plan: 'none', conditions: [], allergies: [], other: [], avoid: [], notes: '', age: null, sex: '' })
/** Age 18–110 or null; sex 'woman' | 'man' | '' (not given). Both optional. */
export const cleanAge = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 18 && n <= 110 ? n : null }
export const cleanSex = (v) => (v === 'woman' || v === 'man' ? v : '')
/** "70-year-old woman", "Man", "Age 70" or '' */
export function aboutLine(d) {
  const sex = d?.sex === 'woman' ? 'woman' : d?.sex === 'man' ? 'man' : ''
  const age = cleanAge(d?.age)
  if (age && sex) return `${age}-year-old ${sex}`
  if (age) return `Age ${age}`
  return sex ? sex[0].toUpperCase() + sex.slice(1) : ''
}
/** "strawberries, sesame" → ['strawberries', 'sesame'] */
export const otherAllergies = (text) => [...new Set(String(text || '').split(/[,;\n]+/).map((x) => x.replace(/[^\p{L}\p{N} '-]/gu, '').trim().toLowerCase().slice(0, 30)).filter((x) => x.length >= 3))].slice(0, 10)
const stem = (w) => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '')
/** "strawberries" also matches "strawberry", and "strawberry" matches "strawberries". */
const mentions = (low, w) => { const root = w.replace(/(ies|y)$/, '').replace(/(es|s)$/, ''); return low.includes(stem(w)) || (root.length >= 4 && low.includes(root)) }
export function dietOf(settings) {
  const d = settings?.diet
  if (!d || typeof d !== 'object') return blankDiet()
  const keep = (list, all) => (Array.isArray(list) ? list.filter((k) => all.some((x) => x.key === k)) : [])
  return {
    answered: !!d.answered, plan: PLANS.some((p) => p.key === d.plan) ? d.plan : 'none', conditions: keep(d.conditions, CONDITIONS), allergies: keep(d.allergies, ALLERGIES),
    other: otherAllergies((d.other || []).join(',')), avoid: otherAllergies((d.avoid || []).join(',')), notes: plain(d.notes, 500),
    age: cleanAge(d.age), sex: cleanSex(d.sex),
  }
}

/** Why a recipe doesn't fit her health needs, or ''. */
export function dietProblem(recipe, diet = blankDiet()) {
  const t = textOf(recipe)
  for (const k of [...diet.allergies, ...diet.conditions]) {
    if (AVOID[k]?.test(t)) return k
  }
  const low = t.toLowerCase()
  if ((diet.other || []).some((w) => mentions(low, w))) return 'other'
  if ((diet.avoid || []).some((w) => mentions(low, w))) return 'avoid'
  if (diet.conditions.includes('diabetes') && (recipe.carbsG == null || recipe.carbsG > 60)) return 'diabetes'
  if (diet.conditions.includes('heartFailure') && recipe.sodiumMg > 450) return 'heartFailure'
  if (recipe.satFatG != null && recipe.satFatG > SAT_FAT_LIMIT) return 'satFat'
  if (diet.conditions.includes('diabetes') && recipe.addedSugarG != null && recipe.addedSugarG > ADDED_SUGAR_LIMIT_DIABETES) return 'diabetes'
  return ''
}

// ------------------------------------------------------ nutrition facts ----
// Per serving, estimated (from the AI for new recipes, worked out by hand for the built-in ones).
export const SAT_FAT_LIMIT = 5
export const ADDED_SUGAR_LIMIT_DIABETES = 8
const FACT_MAX = { fatG: 150, satFatG: 60, cholMg: 1500, fiberG: 80, sugarG: 200, addedSugarG: 100, proteinG: 200 }
export function factsOf(r) {
  const out = {}
  for (const [k, max] of Object.entries(FACT_MAX)) {
    const v = Number(r?.[k])
    if (r?.[k] === null || r?.[k] === undefined || r?.[k] === '' || !Number.isFinite(v) || v < 0 || v > max) continue
    out[k] = k === 'cholMg' ? Math.round(v / 5) * 5 : Math.round(v * 2) / 2
  }
  return out
}
/** The label rows, in the order of a Nutrition Facts label. Missing values show as null. */
export function factRows(r) {
  const g = (v) => (v == null ? null : `${v} g`)
  const mg = (v) => (v == null ? null : `${v} mg`)
  return [
    { key: 'fat', label: 'Total Fat', value: g(r.fatG) },
    { key: 'sat', label: 'Saturated Fat', value: g(r.satFatG), indent: true },
    { key: 'chol', label: 'Cholesterol', value: mg(r.cholMg) },
    { key: 'sodium', label: 'Sodium', value: mg(r.sodiumMg) },
    { key: 'carbs', label: 'Total Carbohydrate', value: g(r.carbsG) },
    { key: 'fiber', label: 'Dietary Fiber', value: g(r.fiberG), indent: true },
    { key: 'sugar', label: 'Total Sugars', value: g(r.sugarG), indent: true },
    { key: 'added', label: `Includes ${r.addedSugarG ?? '?'} g Added Sugars`, value: null, indent: 2, hide: r.addedSugarG == null },
    { key: 'protein', label: 'Protein', value: g(r.proteinG) },
  ]
}
export const hasFacts = (r) => r && ['fatG', 'satFatG', 'cholMg', 'fiberG', 'sugarG', 'addedSugarG', 'proteinG'].some((k) => r[k] != null)

// ---------------------------------------------------------- meal types ----
export const MEALS = [
  { key: 'breakfast', label: 'Breakfast', icon: '🍳' },
  { key: 'lunch', label: 'Lunch', icon: '🥗' },
  { key: 'dinner', label: 'Dinner', icon: '🍽️' },
  { key: 'snack', label: 'Snacks', icon: '🥕' },
  { key: 'dessert', label: 'Desserts', icon: '🍓' },
]
export const MEAL_KEYS = ['breakfast', 'lunch', 'dinner', 'snack', 'dessert']
/** New recipes each week, for each meal. */
export const PER_MEAL = 4

/** Which meal a recipe is for. Older recipes (before meal types) are sorted by their name. */
export function mealOf(r) {
  if (MEAL_KEYS.includes(r?.meal)) return r.meal
  const t = String(r?.title || '').toLowerCase()
  if (/oat|pancake|egg|omelet|frittata|toast|granola|smoothie|breakfast|muffin|waffle/.test(t)) return 'breakfast'
  if (/baked apple|crisp|cobbler|pudding|sorbet|nice cream|parfait|dessert|cookie|poached pear|chocolate/.test(t)) return 'dessert'
  if (/snack|dip|trail mix|roasted chickpeas|hummus|bites/.test(t)) return 'snack'
  if (/salad|soup|wrap|sandwich|bowl|pita|stew|chili/.test(t)) return 'lunch'
  return 'dinner'
}

/** "What are you in the mood for?" searches: 2 a day. */
export const SEARCHES_PER_DAY = 2
export const searchesLeft = (settings, day) => SEARCHES_PER_DAY - (settings?.recipeSearch?.day === day ? settings.recipeSearch.used || 0 : 0)

/** Titles she swapped out with "Get 4 new" this week. */
export const swappedOf = (settings, week) => (settings?.recipeSwapped?.week === week && Array.isArray(settings.recipeSwapped.titles) ? settings.recipeSwapped.titles : [])

/** Names sent so new recipes differ: this meal's first (what she has, built-in, swapped out), then the rest. */
export function haveFor(meal, recipes, starters, swapped = []) {
  const all = [...recipes, ...starters]
  const titles = [
    ...all.filter((r) => mealOf(r) === meal).map((r) => r.title),
    ...swapped,
    ...all.filter((r) => mealOf(r) !== meal).map((r) => r.title),
  ]
  return [...new Set(titles)].slice(0, 80)
}

/** Recipe ids she starred. Recipes she saved before stars existed count as favorites. */
export function favRecipesOf(settings) {
  if (Array.isArray(settings?.favRecipes)) return settings.favRecipes.filter((x) => typeof x === 'string')
  return recipesOf(settings).filter((r) => /^s-/.test(r.id)).map((r) => r.id)
}

/**
 * One meal's shelf: the newest week's recipes for that meal, topped up to 4 with older weekly
 * recipes, then built-in ones (a different order each week).
 */
export function mealShelf({ recipes, starters, meal, fits, week, skip = [] }) {
  // skip: titles she swapped out this week ("Get 4 new"), so they don't come back to fill the shelf.
  const gone = new Set(skip.map((t) => String(t).toLowerCase()))
  const weekly = recipes.filter((r) => r.week && mealOf(r) === meal && fits(r) && !gone.has(r.title.toLowerCase())).sort((a, b) => (a.week < b.week ? 1 : a.week > b.week ? -1 : 0))
  const newest = weekly[0]?.week
  const shelf = weekly.filter((r) => r.week === newest)
  const titles = new Set(shelf.map((r) => r.title.toLowerCase()))
  const extra = weekly.filter((r) => r.week !== newest)
  const base = starters.filter((r) => mealOf(r) === meal && fits(r) && !gone.has(r.title.toLowerCase()))
  const turn = base.length ? Math.floor(Date.parse(`${week || weekOf()}T00:00:00Z`) / 604800000) % base.length : 0
  for (const r of [...extra, ...base.slice(turn), ...base.slice(0, turn)]) {
    if (shelf.length >= PER_MEAL) break
    if (titles.has(r.title.toLowerCase())) continue
    titles.add(r.title.toLowerCase()); shelf.push(r)
  }
  return shelf
}

/**
 * A new week's recipes arrive: they replace last week's. Favorites, recipes on her shopping list,
 * and anything already from this week stay.
 */
export function rotateRecipes(old, fresh, { week, keep = [] } = {}) {
  const keepIds = new Set(keep)
  const seen = new Set()
  fresh = fresh.filter((r) => { const t = r.title.toLowerCase(); if (seen.has(t)) return false; seen.add(t); return true })
  const titles = new Set(fresh.map((r) => r.title.toLowerCase()))
  const stay = old.filter((r) => (r.week === week || keepIds.has(r.id)) && !(titles.has(r.title.toLowerCase()) && !keepIds.has(r.id)))
  const stayTitles = new Set(stay.map((r) => r.title.toLowerCase()))
  return [...fresh.filter((r) => !stayTitles.has(r.title.toLowerCase())), ...stay].slice(0, 80)
}

// ---------------------------------------------------------------- weeks ----
/** The Monday that starts this week, as YYYY-MM-DD (local time). */
export function weekOf(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// ------------------------------------------------- how it was picked ----
const CARB_NOTE = { diabetes: '60 g carbs or less per serving', heartFailure: '450 mg sodium or less per serving' }
const fmtWeek = (w) => {
  const d = new Date(`${w}T12:00:00`)
  return Number.isNaN(d.getTime()) ? w : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
/** What the recipe is and what it was checked against, in plain lines for the recipe screen. */
export function basisLines(recipe, { diet = blankDiet(), meds = [], rules = [], readOnly = false, who = '' } = {}) {
  const b = recipe.basis // what was sent when an AI recipe was made
  const out = []
  if (recipe.starter) out.push(['Source', 'A built-in BP Diary recipe.'])
  else if (recipe.fromKitchen || b?.pantry?.length) out.push(['Source', `Made by AI from the foods you typed${b?.pantry?.length ? `: ${b.pantry.join(', ')}` : ''}.`])
  else if (recipe.week) out.push(['Source', `Made by AI for the week of ${fmtWeek(recipe.week)}.`])
  else out.push(['Source', 'Saved to your recipes.'])
  if (readOnly) {
    out.push(['Health needs', `${who || 'Their'}${who ? '’s' : ''} health needs, eating plan and allergies stay on ${who ? 'her' : 'their'} device, so they weren’t used here.`])
  } else {
    const d = b || diet
    if (aboutLine(d)) out.push(['About you', `${aboutLine(d)}.`])
    const plan = PLANS.find((p) => p.key === d.plan)
    if (plan && plan.key !== 'none') out.push(['Eating plan', `${plan.label.replace(/ \(.*\)/, '')}.`])
    const conds = CONDITIONS.filter((c) => (d.conditions || []).includes(c.key)).map((c) => (CARB_NOTE[c.key] ? `${c.label} (${CARB_NOTE[c.key]})` : c.label))
    if (conds.length) out.push(['Health needs', `${conds.join('; ')}.`])
    const left = [...ALLERGIES.filter((a) => (d.allergies || []).includes(a.key)).map((a) => a.label.replace(/ \(.*\)/, '')), ...(d.other || [])]
    if (left.length) out.push(['Allergies left out', `${left.join(', ')}.`])
    if (d.avoid?.length) out.push(['Foods left out', `${d.avoid.join(', ')}.`])
    if (b?.notes) out.push(['In your own words', `“${b.notes}”`])
  }
  const medNames = b?.meds || meds.map((m) => m.name).filter(Boolean)
  if (!medNames.length) out.push(['Medicines checked', 'None saved yet.'])
  else {
    const why = { potassiumSalt: 'no salt substitutes', grapefruit: 'no grapefruit', vitaminK: 'steady leafy greens' }
    out.push(['Medicines checked', `${medNames.map((n) => {
      const r = rules.filter((x) => x.med === n).map((x) => why[x.key])
      return r.length ? `${n} (${r.join(', ')})` : n
    }).join(', ')}.`])
  }
  out.push(['Sodium', `About ${recipe.sodiumMg} mg per serving (the limit is ${(b || diet).conditions?.includes('heartFailure') && !readOnly ? 450 : SODIUM_LIMIT} mg). No added salt.`])
  return out
}

// -------------------------------------------------- shared with family ----
/** What Mom's phone shares with family (her own words stay on her phone). */
export function mealsShareOf(settings) {
  if (settings?.mealsSetup !== 'done') return null
  const d = dietOf(settings)
  const st = settings.store
  return {
    v: 1,
    diet: { plan: d.plan, conditions: d.conditions, allergies: d.allergies, other: d.other, avoid: d.avoid, age: d.age, sex: d.sex },
    // Her own words stay on her phone, so they're taken out of each recipe's record too.
    recipes: recipesOf(settings).slice(0, 80).map((r) => (r.basis ? { ...r, basis: { ...r.basis, notes: '' } } : r)),
    favRecipes: favRecipesOf(settings).slice(0, 40),
    recipePhotos: settings.recipePhotos && typeof settings.recipePhotos === 'object' ? settings.recipePhotos : {},
    weekPlan: (Array.isArray(settings.weekPlan) ? settings.weekPlan : []).slice(0, 20),
    // Recipes her last medicine review left out (reasons only, no medicine details beyond what family already see).
    flagged: Object.fromEntries(Object.entries(settings.medReview?.flagged || {}).slice(0, 100).map(([k, v]) => [plain(k, 80), plain(v, 160)])),
    store: st?.name ? { name: plain(st.name, 60), address: plain(st.address || '', 100) } : null,
    // Her exercise log rides along here (Dec 22), so family see the week on Today and in the reports. No server change.
    exercise: exerciseOf(settings).slice(-120),
  }
}
/** Family phones: put her shared Meals choices into the followed profile (cleaned again here). */
/** Her shared pictures win, except an AI picture is never replaced by an example photo or nothing
 *  (a family device may have made it first, Lee, Dec 14). */
export function mergePhotos(mine, hers) {
  const out = { ...hers }
  for (const [id, p] of Object.entries(mine)) if (p?.ai && !out[id]?.ai) out[id] = p
  return out
}
export function applySharedMeals(cur, m) {
  return {
    ...cur,
    mealsShared: true,
    mealsSetup: 'done',
    diet: { ...dietOf({ diet: { ...(m.diet || {}), answered: true } }), notes: '' },
    favRecipes: (Array.isArray(m.favRecipes) ? m.favRecipes : []).filter((x) => typeof x === 'string').map((x) => plain(x, 60)).slice(0, 40),
    recipes: (Array.isArray(m.recipes) ? m.recipes : []).slice(0, 80).map((r) => cleanRecipe(r, { ...(r?.week ? { week: plain(r.week, 10) } : {}), ...(r?.basis ? { basis: r.basis } : {}) })),
    weekPlan: (Array.isArray(m.weekPlan) ? m.weekPlan : []).filter((x) => typeof x === 'string').slice(0, 20),
    recipePhotos: mergePhotos(cleanPhotos(cur.recipePhotos), cleanPhotos(m.recipePhotos)),
    medReview: { flagged: m.flagged && typeof m.flagged === 'object' && !Array.isArray(m.flagged) ? Object.fromEntries(Object.entries(m.flagged).slice(0, 100).map(([k, v]) => [plain(k, 80), plain(v, 160)])) : {} },
    store: m.store?.name ? { id: 'shared', name: plain(m.store.name, 60), address: plain(m.store.address || '', 100) } : null,
    exercise: cleanExercise(m.exercise),
  }
}

/** Only Openverse thumbnails (public domain) are kept; anything else is dropped. */
/** An AI picture in BP Diary's public Storage bucket: https://<project>.supabase.co/storage/v1/object/public/recipe-photos/<64 hex>.webp */
export const AI_PHOTO = /^https:\/\/[a-z0-9]{10,40}\.supabase\.co\/storage\/v1\/object\/public\/recipe-photos\/[0-9a-f]{64}\.webp$/
export function cleanPhotos(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return {}
  const out = {}
  for (const [k, v] of Object.entries(map).slice(0, 150)) {
    const id = plain(k, 60)
    if (!id) continue
    if (v === false) { out[id] = false; continue }
    const src = String(v?.src || '')
    // A picture made by AI for this dish (Lee, Dec 14), saved in BP Diary's own Storage
    if (AI_PHOTO.test(src)) { out[id] = { src, ai: true }; continue }
    if (!/^https:\/\/api\.openverse\.org\/v1\/images\/[0-9a-f-]{36}\/thumb\/$/.test(src)) continue
    const page = String(v?.page || '')
    out[id] = { src, ...(/^https:\/\/[^\s"<>]{3,290}$/.test(page) ? { page } : {}) }
  }
  return out
}

// ------------------------------------------------------------- storage ----
const LIMITS = { title: 80, summary: 200, item: 80, amount: 40, step: 300 }
const plain = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

/** Keeps a recipe to known fields and short plain text. */
export function cleanRecipe(r, extra = {}) {
  return {
    id: plain(r?.id, 60) || `r-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: plain(r?.title, LIMITS.title),
    summary: plain(r?.summary, LIMITS.summary),
    servings: Math.min(12, Math.max(1, Math.round(Number(r?.servings) || 2))),
    minutes: Math.min(240, Math.max(5, Math.round(Number(r?.minutes) || 30))),
    sodiumMg: Math.max(0, Math.round(Number(r?.sodiumMg))),
    carbsG: Number.isFinite(Number(r?.carbsG)) && r?.carbsG !== null && r?.carbsG !== '' ? Math.max(0, Math.round(Number(r.carbsG))) : null,
    ...factsOf(r),
    ingredients: (Array.isArray(r?.ingredients) ? r.ingredients : []).slice(0, 20)
      .map((i) => ({
        item: plain(i?.item, LIMITS.item), amount: plain(i?.amount, LIMITS.amount),
        ...(Number(i?.price) > 0 && Number(i?.price) < 100 ? { price: Math.round(Number(i.price) * 100) / 100 } : {}),
        ...(i?.have === true ? { have: true } : {}),
      })).filter((i) => i.item),
    steps: (Array.isArray(r?.steps) ? r.steps : []).slice(0, 12).map((s) => plain(s, LIMITS.step)).filter(Boolean),
    ...(MEAL_KEYS.includes(r?.meal) ? { meal: r.meal } : {}),
    ...(plain(r?.photoQuery, 40) ? { photoQuery: plain(r.photoQuery, 40) } : {}),
    ...extra,
  }
}

export const recipesOf = (settings) => (Array.isArray(settings?.recipes) ? settings.recipes : [])

// Store sections, in the order most stores are laid out.
export const SECTIONS = [
  { key: 'produce', label: 'Produce', re: /lettuce|romaine|spinach|kale|broccoli|carrot|celery|onion|garlic|ginger|pepper(?!corn)|tomato(?!.*(can|canned|diced))|potato|squash|zucchini|cucumber|mushroom|avocado|lemon|lime|orange(?! juice)|apple|banana|berr|grape|melon|peach|pear|cilantro|parsley|basil|herb|green bean|snap pea|asparagus|cabbage|cauliflower|green onion|scallion|beet|corn on/i },
  { key: 'meat', label: 'Meat and seafood', re: /chicken|turkey|beef|pork|lamb|salmon|cod|tilapia|trout|shrimp|fish|fillet|halibut/i },
  { key: 'dairy', label: 'Dairy and eggs', re: /milk|yogurt|cheese|egg|butter|cream/i },
  { key: 'frozen', label: 'Frozen', re: /frozen/i },
  { key: 'bakery', label: 'Bread', re: /bread|tortilla|pita|bun\b|roll\b/i },
  { key: 'spices', label: 'Spices and oils', re: /oil|vinegar|paprika|cumin|thyme|oregano|dill|cinnamon|powder|black pepper|spice|seasoning|chili flake|bay leaf|nutmeg/i },
  { key: 'pantry', label: 'Canned and dry goods', re: /./ },
]
export function sectionOf(item) {
  const t = String(item || '')
  if (/frozen/i.test(t) && !/fresh or frozen|frozen or fresh/i.test(t)) return 'frozen'
  if (/\bcan\b|canned|no salt added|broth|dry |dried|rice|oats|lentil|beans?\b|pasta|quinoa|nuts?\b|walnut|almond|peanut|juice/i.test(t) && !/fresh|green bean/i.test(t)) return 'pantry'
  return SECTIONS.find((x) => x.re.test(t)).key
}
/**
 * Tidies a recipe for showing: the AI marks what she must buy with "(buy)" in kitchen meals.
 * That note never shows; everything else in a kitchen meal is already in her kitchen.
 */
export function tidyRecipe(r) {
  if (!r?.ingredients) return r
  const kitchen = !!(r.fromKitchen || r.basis?.pantry?.length)
  let changed = false
  const ingredients = r.ingredients.map((i) => {
    const buy = /\(buy\)/i.test(i.item)
    const item = buy ? i.item.replace(/\s*\(buy\)\s*/gi, ' ').replace(/\s+/g, ' ').trim() : i.item
    const have = i.have || (kitchen && !buy) ? true : undefined
    if (item === i.item && !!have === !!i.have) return i
    changed = true
    const { have: _h, ...rest } = i
    return { ...rest, item, ...(have ? { have: true } : {}) }
  })
  return changed ? { ...r, ingredients } : r
}

export function groupedList(recipe) {
  return SECTIONS.map((sec) => ({ ...sec, items: recipe.ingredients.filter((i) => sectionOf(i.item) === sec.key) })).filter((g) => g.items.length)
}

// ------------------------------------------------- what to buy, and cost ----
// Prices are estimates (typical U.S. supermarket price of the package you'd buy), not this store's.
const STAPLE = /olive oil|canola oil|\boil\b|black pepper|^dried |dried (dill|thyme|oregano)|paprika|cumin|cinnamon|powder|oregano|thyme|\bdill\b|spice|vinegar/i
/** One name per ingredient, so "I have it" carries across recipes. */
export const itemKey = (item) => String(item || '').toLowerCase().replace(/\(.*?\)|“.*?”|".*?"/g, ' ').replace(/,.*$/, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
/** Does she already have it? Her own taps win; otherwise staples (and kitchen items) start as "have". */
export function hasItem(ing, itemState = {}) {
  const k = itemKey(ing.item)
  if (k in itemState) return !!itemState[k]
  return !!ing.have || STAPLE.test(ing.item)
}
/** Price to show for an ingredient: the store's live price when we have it, else the estimate.
 *  Cooking for more people can need more than one package (`packs`, set by scaleRecipe in scale.js). */
export const priceOf = (ing, live) => Math.round((live?.prices?.[ing.item]?.price || ing.price || 0) * (ing.packs > 0 ? ing.packs : 1) * 100) / 100
export function costOf(recipe, itemState = {}, live = null) {
  const buy = recipe.ingredients.filter((i) => !hasItem(i, itemState))
  const priced = buy.filter((i) => priceOf(i, live) > 0)
  return { buy, total: Math.round(priced.reduce((t, i) => t + priceOf(i, live), 0) * 100) / 100, unpriced: buy.length - priced.length }
}
export const money = (n) => `$${Number(n || 0).toFixed(2)}`

// ------------------------------------------------- this week's list ----
/**
 * Combines the week's meals into one shopping list. The same ingredient in several recipes becomes
 * one line that says how much each recipe needs; its price counts once per recipe (each needs its own),
 * except oils and spices, where one bottle or jar covers the week.
 */
export function combineRecipes(recipes) {
  const byKey = new Map()
  for (const r of recipes) {
    for (const ing of r.ingredients) {
      const k = itemKey(ing.item) || ing.item.toLowerCase()
      const short = r.title.length > 28 ? `${r.title.slice(0, 26)}…` : r.title
      const use = `${ing.amount || 'some'} for ${short}`
      const cur = byKey.get(k)
      if (cur) {
        cur.uses.push(use)
        // One bottle or jar covers every recipe for oils and spices; other items count per recipe.
        if (!STAPLE.test(ing.item)) cur.price = Math.round(((cur.price || 0) + priceOf(ing)) * 100) / 100
        cur.have = cur.have && !!ing.have
      } else {
        byKey.set(k, { item: ing.item, uses: [use], price: priceOf(ing), have: !!ing.have })
      }
    }
  }
  return {
    id: 'week',
    title: 'This week’s shopping list',
    ingredients: [...byKey.values()].map((x) => ({
      item: x.item,
      amount: x.uses.length > 1 ? x.uses.join(' · ') : x.uses[0].replace(/ for .*$/, ''),
      ...(x.price ? { price: x.price } : {}),
      ...(x.have ? { have: true } : {}),
    })),
  }
}
export const weekPlanOf = (settings) => (Array.isArray(settings?.weekPlan) ? settings.weekPlan : [])

/** The shopping list as plain text, grouped by store section, for Share or Copy. */
export function shoppingText(recipe, store, itemState = {}, live = null) {
  const lines = [recipe.id === 'week' ? recipe.title : `Shopping list: ${recipe.title}`]
  if (store?.name) lines.push(`At ${store.name}${store.address ? `, ${store.address}` : ''}`)
  for (const g of groupedList(recipe)) {
    const buy = g.items.filter((i) => !hasItem(i, itemState))
    if (buy.length) lines.push('', g.label.toUpperCase(), ...buy.map((i) => { const lp = live?.prices?.[i.item]; const pr = priceOf(i, live); return `• ${i.item}${i.amount ? ` (${i.amount})` : ''}${pr ? ` ${lp ? '' : 'about '}${money(pr)}` : ''}${lp?.aisle ? `, ${lp.aisle}` : ''}` }))
  }
  const { buy, total } = costOf(recipe, itemState, live)
  lines.push('', buy.length ? (live?.source === 'kroger' ? `Total ${money(total)} (${store?.name || 'store'} prices)` : `About ${money(total)} total (estimated prices)`) : 'You already have everything.')
  return lines.join('\n')
}

// --------------------------------------------------------------- server ----
const MESSAGES = {
  not_configured: 'This isn’t set up yet.',
  limit: 'Too many requests today. Try again tomorrow.',
  zip_not_found: 'That ZIP code wasn’t found. Check it and try again.',
  stores_failed: 'Couldn’t reach the store list just now. Try again in a minute, or type your store’s name below.',
  busy: 'Too busy right now. Try again in a few minutes.',
  not_allowed: 'New recipes need this device’s own diary.',
  offline: 'You seem to be offline. Try again when you’re connected.',
  failed: 'That didn’t work this time. Please try again later.',
}

export async function callServer(body) {
  if (!supabase) throw new Error(MESSAGES.offline)
  let res
  try {
    res = await supabase.functions.invoke('notify-family', { body })
  } catch (e) {
    throw Object.assign(new Error(MESSAGES.offline), { detail: `no connection (${String(e?.name || e?.message || '').slice(0, 40)})` })
  }
  const { data, error } = res
  if (error) {
    let kind = 'failed'
    try {
      const b = await error.context?.json?.()
      if (b?.error && MESSAGES[b.error]) kind = b.error
    } catch { /* keep the general message */ }
    if (!error.context && /fetch|network/i.test(String(error.message))) kind = 'offline'
    // A short code shown in small print, so a failure can be traced without the server logs.
    const status = error.context?.status
    throw Object.assign(new Error(MESSAGES[kind]), { detail: status ? `HTTP ${status}${kind !== 'failed' ? ` ${kind}` : ''}` : `no answer (${String(error.name || error.message || '').slice(0, 40)})` })
  }
  if (!data?.ok) throw Object.assign(new Error(MESSAGES[data?.error] || MESSAGES.failed), { detail: `server said ${String(data?.error || 'no').slice(0, 30)}` })
  return data
}

export const whoOf = (creds) => (creds?.code && creds?.ownerKey ? { code: creds.code, ownerKey: creds.ownerKey } : creds?.deviceKey ? { deviceKey: creds.deviceKey } : null)

/**
 * Asks the server for new recipes: this week's 4 for one meal (breakfast, lunch…), or (with pantry) meals from what's in her kitchen.
 * Sends only medicine names, her checked health needs, and recipe titles she already has.
 */
export async function fetchWeeklyRecipes({ creds, meds = [], have = [], diet = blankDiet(), pantry = null, meal = null, craving = '' }) {
  const who = whoOf(creds)
  if (!who) throw new Error(MESSAGES.not_allowed)
  const data = await callServer({
    action: 'recipes', ...who,
    meds: meds.map((m) => plain(m?.name, 80)).filter(Boolean).slice(0, 30),
    have: have.map((t) => plain(t, 80)).slice(0, 80),
    plan: diet.plan || 'none', conditions: diet.conditions, allergies: diet.allergies, other: diet.other || [], avoid: diet.avoid || [], notes: diet.notes || '',
    ...(cleanAge(diet.age) ? { age: cleanAge(diet.age) } : {}), ...(cleanSex(diet.sex) ? { sex: cleanSex(diet.sex) } : {}),
    ...(pantry ? { pantry: pantry.map((t) => plain(t, 40)).filter(Boolean).slice(0, 30) } : {}),
    ...(MEAL_KEYS.includes(meal) ? { meal } : {}),
    ...(craving ? { craving: plain(craving, 80) } : {}),
  })
  if (!Array.isArray(data.recipes)) throw new Error(MESSAGES.failed)
  // Remember exactly what was sent, to show on the recipe ("How this recipe was picked").
  const basis = {
    plan: diet.plan || 'none', conditions: diet.conditions, allergies: diet.allergies, other: diet.other || [], avoid: diet.avoid || [],
    age: cleanAge(diet.age), sex: cleanSex(diet.sex),
    notes: plain(diet.notes || '', 200), meds: meds.map((m) => plain(m?.name, 80)).filter(Boolean).slice(0, 30),
    ...(pantry ? { pantry: pantry.map((t) => plain(t, 40)).filter(Boolean).slice(0, 30) } : {}),
  }
  return data.recipes.map((r) => cleanRecipe(MEAL_KEYS.includes(meal) ? { ...r, meal } : r, { basis }))
}

/** Splits what she typed ("chicken, rice\nfrozen peas") into items. */
export const pantryItems = (text) => [...new Set(String(text || '').split(/[,\n;]+/).map((x) => plain(x, 40)).filter(Boolean))].slice(0, 30)

/** Reads what she typed about her health and diet; resolves to { conditions, allergies, other, avoid } for her to confirm. */
export async function readDiet({ creds, text }) {
  const who = whoOf(creds)
  if (!who) throw new Error(MESSAGES.not_allowed)
  const data = await callServer({ action: 'diet', ...who, text: plain(text, 500) })
  return data.diet || {}
}

/** Live prices for a Kroger-family store ({ source: 'kroger', prices: { [item]: { price, sale, aisle } } }), else { source: 'estimate' }. */
export async function fetchPrices({ creds, store, items }) {
  if (!store?.kroger || !whoOf(creds)) return { source: 'estimate' }
  try {
    const data = await callServer({ action: 'prices', ...whoOf(creds), store: { lat: store.lat, lon: store.lon, kroger: true }, items: items.slice(0, 20) })
    return data.source === 'kroger' ? data : { source: 'estimate' }
  } catch {
    return { source: 'estimate' }
  }
}

/** Grocery stores near a rough location ({ lat, lon }, rounded here to about half a mile) or a 5-digit ZIP. */
export async function findStores({ lat, lon, zip }) {
  const body = zip ? { action: 'stores', zip: String(zip).trim() } : { action: 'stores', lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 }
  const data = await callServer(body)
  const stores = Array.isArray(data.stores) ? data.stores : []
  stores.source = data.source === 'google' ? 'google' : 'osm'
  return stores
}

// --------------------------------------------------------- starter set ----
// Sodium (mg) and carbs (g) per serving are estimates from typical U.S. nutrition data for the ingredients as written
// (fresh or "no salt added" products, no salt added in cooking).
export const STARTER_RECIPES = [
  {
    id: 'starter-salmon',
    meal: 'dinner',
    title: 'Lemon herb salmon with green beans',
    summary: 'Baked salmon with lemon, garlic and dill, and crisp green beans on the same pan.',
    servings: 2, minutes: 25, sodiumMg: 110, carbsG: 10,
    fatG: 22, satFatG: 4, cholMg: 65, fiberG: 3, sugarG: 3, addedSugarG: 0, proteinG: 25, // estimated per serving
    ingredients: [
      { item: 'Salmon fillets, fresh or frozen (plain, not seasoned)', amount: '2 (4 oz each)', price: 9.99 },
      { item: 'Fresh green beans, ends trimmed', amount: '½ lb', price: 1.99 },
      { item: 'Olive oil', amount: '1 tbsp', price: 7.99 },
      { item: 'Lemon', amount: '1', price: 0.79 },
      { item: 'Garlic cloves, chopped', amount: '2', price: 0.69 },
      { item: 'Dried dill', amount: '1 tsp', price: 2.49 },
      { item: 'Black pepper', amount: 'to taste', price: 2.99 },
    ],
    steps: [
      'Heat the oven to 400°F. Line a baking sheet with foil.',
      'Put the salmon and green beans on the sheet. Drizzle with olive oil.',
      'Sprinkle with garlic, dill and pepper. Lay thin lemon slices on the salmon.',
      'Bake 12 to 15 minutes, until the salmon flakes easily with a fork.',
      'Squeeze the rest of the lemon over everything before serving.',
    ],
  },
  {
    id: 'starter-chicken',
    meal: 'dinner',
    title: 'Sheet pan chicken with sweet potato and broccoli',
    summary: 'One pan, no salt needed: paprika and garlic do the work.',
    servings: 2, minutes: 35, sodiumMg: 140, carbsG: 20,
    fatG: 13.5, satFatG: 2.5, cholMg: 85, fiberG: 4.5, sugarG: 5, addedSugarG: 0, proteinG: 30, // estimated per serving
    ingredients: [
      { item: 'Boneless chicken breast (plain, not “enhanced” or with “solution added”)', amount: '8 oz', price: 4.49 },
      { item: 'Sweet potato, cut in 1-inch cubes', amount: '1 medium', price: 1.29 },
      { item: 'Broccoli florets', amount: '2 cups', price: 2.99 },
      { item: 'Olive oil', amount: '1½ tbsp', price: 7.99 },
      { item: 'Paprika', amount: '1 tsp', price: 1.99 },
      { item: 'Garlic powder (not garlic salt)', amount: '1 tsp', price: 1.99 },
      { item: 'Black pepper', amount: 'to taste', price: 2.99 },
    ],
    steps: [
      'Heat the oven to 425°F.',
      'Toss the sweet potato with half the oil. Roast 10 minutes.',
      'Cut the chicken into bite-size pieces. Toss chicken and broccoli with the rest of the oil and the spices.',
      'Add them to the pan and roast 15 to 18 minutes more, until the chicken is no longer pink inside.',
    ],
  },
  {
    id: 'starter-beans',
    meal: 'lunch',
    title: 'Black bean and corn bowl',
    summary: 'Brown rice topped with beans, corn, fresh tomato, avocado and lime.',
    servings: 2, minutes: 20, sodiumMg: 60, carbsG: 70,
    fatG: 9.5, satFatG: 1.5, cholMg: 0, fiberG: 19.5, sugarG: 5, addedSugarG: 0, proteinG: 18.5, // estimated per serving
    ingredients: [
      { item: 'Black beans, “no salt added”, rinsed', amount: '1 can (15 oz)', price: 1.09 },
      { item: 'Frozen corn', amount: '1 cup', price: 1.79 },
      { item: 'Cooked brown rice (plain)', amount: '1 cup', price: 2.29 },
      { item: 'Tomato, chopped', amount: '1', price: 0.89 },
      { item: 'Avocado', amount: '½', price: 1.29 },
      { item: 'Lime', amount: '1', price: 0.5 },
      { item: 'Ground cumin', amount: '½ tsp', price: 2.49 },
      { item: 'Fresh cilantro (optional)', amount: 'a handful', price: 0.99 },
    ],
    steps: [
      'Warm the beans and corn in a pan with the cumin for 5 minutes.',
      'Put the rice in two bowls and spoon the beans and corn on top.',
      'Add the tomato, sliced avocado and cilantro. Squeeze lime over the top.',
    ],
  },
  {
    id: 'starter-oats',
    meal: 'breakfast',
    title: 'Overnight oats with berries and walnuts',
    summary: 'Make it the night before. Breakfast is ready when you wake up.',
    servings: 1, minutes: 5, sodiumMg: 110, carbsG: 47,
    fatG: 9.5, satFatG: 2, cholMg: 10, fiberG: 6.5, sugarG: 16, addedSugarG: 0, proteinG: 12.5, // estimated per serving
    ingredients: [
      { item: 'Old-fashioned rolled oats', amount: '½ cup', price: 3.49 },
      { item: 'Low-fat milk or unsweetened soy milk', amount: '¾ cup', price: 2.89 },
      { item: 'Berries, fresh or frozen', amount: '½ cup', price: 3.99 },
      { item: 'Unsalted walnuts, chopped', amount: '1 tbsp', price: 4.99 },
      { item: 'Cinnamon', amount: '¼ tsp', price: 2.49 },
    ],
    steps: [
      'Stir the oats, milk and cinnamon together in a jar.',
      'Put the berries on top, cover, and refrigerate overnight.',
      'In the morning, top with walnuts. Eat cold or warm it up for 1 minute.',
    ],
  },
  {
    id: 'starter-lentil',
    meal: 'lunch',
    title: 'Lentil vegetable soup',
    summary: 'A big pot of hearty soup that keeps for days. Freezes well too.',
    servings: 4, minutes: 45, sodiumMg: 150, carbsG: 38,
    fatG: 4, satFatG: 0.5, cholMg: 0, fiberG: 7.5, sugarG: 5, addedSugarG: 0, proteinG: 13.5, // estimated per serving
    ingredients: [
      { item: 'Dry lentils, rinsed', amount: '1 cup', price: 1.79 },
      { item: 'Diced tomatoes, “no salt added”', amount: '1 can (14.5 oz)', price: 1.19 },
      { item: 'Vegetable broth, “no salt added” or “unsalted”', amount: '4 cups', price: 2.99 },
      { item: 'Carrots, chopped', amount: '2', price: 1.29 },
      { item: 'Celery stalks, chopped', amount: '2', price: 1.99 },
      { item: 'Onion, chopped', amount: '1', price: 0.99 },
      { item: 'Garlic cloves, chopped', amount: '2', price: 0.69 },
      { item: 'Olive oil', amount: '1 tbsp', price: 7.99 },
      { item: 'Dried thyme', amount: '1 tsp', price: 2.49 },
    ],
    steps: [
      'Warm the oil in a large pot. Cook the onion, carrot and celery for 5 minutes.',
      'Add the garlic and thyme and stir for 1 minute.',
      'Add the lentils, tomatoes and broth. Bring to a boil.',
      'Turn the heat down, cover, and simmer 25 to 30 minutes until the lentils are soft.',
      'Season with black pepper and a squeeze of lemon if you like.',
    ],
  },
  {
    id: 'starter-stirfry',
    meal: 'dinner',
    title: 'Turkey and vegetable stir-fry with ginger',
    summary: 'Fresh ginger, garlic and orange juice instead of salty soy sauce.',
    servings: 2, minutes: 25, sodiumMg: 140, carbsG: 36,
    fatG: 17, satFatG: 3, cholMg: 85, fiberG: 4.5, sugarG: 8.5, addedSugarG: 0, proteinG: 26.5, // estimated per serving
    ingredients: [
      { item: 'Lean ground turkey (plain)', amount: '8 oz', price: 5.49 },
      { item: 'Bell pepper, sliced', amount: '1', price: 1.29 },
      { item: 'Snap peas or green beans', amount: '1 cup', price: 2.99 },
      { item: 'Carrot, thinly sliced', amount: '1', price: 1.29 },
      { item: 'Fresh ginger, grated', amount: '1 tbsp', price: 0.99 },
      { item: 'Garlic cloves, chopped', amount: '2', price: 0.69 },
      { item: 'Orange juice', amount: '¼ cup', price: 3.49 },
      { item: 'Olive or canola oil', amount: '1 tbsp', price: 7.99 },
      { item: 'Cooked brown rice (plain)', amount: '1 cup', price: 2.29 },
    ],
    steps: [
      'Heat the oil in a large pan. Cook the turkey until browned, about 6 minutes.',
      'Add the vegetables and cook 4 to 5 minutes until just tender.',
      'Stir in the ginger, garlic and orange juice. Cook 2 more minutes.',
      'Serve over the rice.',
    ],
  },
  {
    id: 'starter-eggs',
    meal: 'breakfast',
    title: 'Egg and tomato scramble with whole wheat toast',
    summary: 'A quick, filling breakfast with fresh tomato and herbs.',
    servings: 1, minutes: 10, sodiumMg: 290, carbsG: 15,
    fatG: 15.5, satFatG: 3.5, cholMg: 370, fiberG: 3, sugarG: 3.5, addedSugarG: 1, proteinG: 17, // estimated per serving
    ingredients: [
      { item: 'Eggs', amount: '2', price: 3.49 },
      { item: 'Cherry tomatoes, halved', amount: '½ cup', price: 2.99 },
      { item: 'Green onion, sliced', amount: '1', price: 0.99 },
      { item: 'Olive oil', amount: '1 tsp', price: 7.99 },
      { item: 'Whole wheat bread', amount: '1 slice', price: 3.49 },
      { item: 'Black pepper', amount: 'to taste', price: 2.99 },
    ],
    steps: [
      'Warm the oil in a small pan. Cook the tomatoes and green onion for 2 minutes.',
      'Beat the eggs, pour them in and stir gently until set.',
      'Season with pepper and serve with the toast.',
    ],
  },
  {
    id: 'starter-tuna',
    meal: 'lunch',
    title: 'Tuna salad lettuce wraps',
    summary: 'No-cook lunch with crunchy celery and a lemon-yogurt dressing.',
    servings: 2, minutes: 10, sodiumMg: 90, carbsG: 5,
    fatG: 1, satFatG: 0, cholMg: 20, fiberG: 1.5, sugarG: 2.5, addedSugarG: 0, proteinG: 15, // estimated per serving
    ingredients: [
      { item: 'Tuna in water, “no salt added”', amount: '1 can (5 oz)', price: 1.79 },
      { item: 'Plain Greek yogurt', amount: '3 tbsp', price: 1.49 },
      { item: 'Celery stalk, chopped', amount: '1', price: 1.99 },
      { item: 'Red onion, chopped', amount: '2 tbsp', price: 1.19 },
      { item: 'Lemon', amount: '½', price: 0.79 },
      { item: 'Butter or romaine lettuce leaves', amount: '6', price: 2.49 },
      { item: 'Black pepper', amount: 'to taste', price: 2.99 },
    ],
    steps: [
      'Drain the tuna and put it in a bowl.',
      'Stir in the yogurt, celery, onion, a squeeze of lemon and pepper.',
      'Spoon onto lettuce leaves and roll them up.',
    ],
  },
  {
    id: 'starter-cod',
    meal: 'dinner',
    title: 'Mediterranean baked cod with tomatoes and garlic',
    summary: 'White fish baked in olive oil with tomatoes, garlic, lemon and oregano.',
    servings: 2, minutes: 25, sodiumMg: 120, carbsG: 10,
    fatG: 11, satFatG: 1.5, cholMg: 60, fiberG: 2.5, sugarG: 5, addedSugarG: 0, proteinG: 27, // estimated per serving
    ingredients: [
      { item: 'Cod fillets, fresh or frozen (plain)', amount: '2 (5 oz each)', price: 8.99 },
      { item: 'Diced tomatoes, “no salt added”', amount: '1 can (14.5 oz)', price: 1.19 },
      { item: 'Garlic cloves, sliced', amount: '3', price: 0.69 },
      { item: 'Extra-virgin olive oil', amount: '1½ tbsp', price: 7.99 },
      { item: 'Lemon', amount: '1', price: 0.79 },
      { item: 'Dried oregano', amount: '1 tsp', price: 1.99 },
      { item: 'Fresh parsley (optional)', amount: 'a handful', price: 0.99 },
    ],
    steps: [
      'Heat the oven to 400°F.',
      'Stir the tomatoes, garlic, oregano and half the olive oil in a baking dish.',
      'Lay the cod on top, drizzle with the rest of the oil, and add a squeeze of lemon.',
      'Bake 15 to 18 minutes, until the fish flakes easily with a fork.',
      'Top with parsley and more lemon.',
    ],
  },
  {
    id: 'starter-chickpea',
    meal: 'lunch',
    title: 'Chickpea, cucumber and tomato salad',
    summary: 'A no-cook Mediterranean salad with lemon and olive oil. Good for lunch.',
    servings: 2, minutes: 10, sodiumMg: 40, carbsG: 30,
    fatG: 12, satFatG: 1.5, cholMg: 0, fiberG: 9.5, sugarG: 5, addedSugarG: 0, proteinG: 10.5, // estimated per serving
    ingredients: [
      { item: 'Chickpeas, “no salt added”, rinsed', amount: '1 can (15 oz)', price: 1.09 },
      { item: 'Cucumber, chopped', amount: '1', price: 0.79 },
      { item: 'Cherry tomatoes, halved', amount: '1 cup', price: 2.99 },
      { item: 'Red onion, chopped', amount: '¼ cup', price: 1.19 },
      { item: 'Extra-virgin olive oil', amount: '1½ tbsp', price: 7.99 },
      { item: 'Lemon', amount: '1', price: 0.79 },
      { item: 'Dried oregano', amount: '½ tsp', price: 1.99 },
      { item: 'Black pepper', amount: 'to taste', price: 2.99 },
    ],
    steps: [
      'Put the chickpeas, cucumber, tomatoes and onion in a bowl.',
      'Whisk the olive oil, the juice of the lemon, oregano and pepper.',
      'Pour over the salad and toss. It keeps 2 days in the fridge.',
    ],
  },
  // ---- more breakfasts
  {
    id: 'starter-pancakes',
    meal: 'breakfast',
    title: 'Banana oat pancakes with berries',
    summary: 'Three-ingredient pancakes, naturally sweet, with no flour and no added salt.',
    servings: 2, minutes: 15, sodiumMg: 75, carbsG: 44,
    fatG: 8.5, satFatG: 2, cholMg: 185, fiberG: 7, sugarG: 21, addedSugarG: 0, proteinG: 10, // estimated per serving
    ingredients: [
      { item: 'Ripe bananas', amount: '2', price: 0.58 },
      { item: 'Eggs', amount: '2', price: 3.49 },
      { item: 'Old-fashioned rolled oats', amount: '½ cup', price: 3.49 },
      { item: 'Cinnamon', amount: '½ tsp', price: 2.49 },
      { item: 'Canola oil', amount: '1 tsp', price: 3.99 },
      { item: 'Berries, fresh or frozen', amount: '1 cup', price: 3.99 },
    ],
    steps: [
      'Mash the bananas in a bowl. Stir in the eggs, oats and cinnamon.',
      'Heat a nonstick pan on medium-low with the oil.',
      'Pour in small pancakes, about 2 tablespoons each. Cook 2 minutes a side.',
      'Top with the berries.',
    ],
  },
  {
    id: 'starter-pbtoast',
    meal: 'breakfast',
    title: 'Peanut butter and banana toast',
    summary: 'Whole-grain toast with unsalted peanut butter and banana. Quick and filling.',
    servings: 2, minutes: 5, sodiumMg: 140, carbsG: 38,
    fatG: 9, satFatG: 1.5, cholMg: 0, fiberG: 4.5, sugarG: 10, addedSugarG: 1, proteinG: 9, // estimated per serving
    ingredients: [
      { item: 'Low-sodium whole wheat bread', amount: '2 slices', price: 3.99 },
      { item: 'Unsalted natural peanut butter', amount: '2 tbsp', price: 3.49 },
      { item: 'Banana, sliced', amount: '1', price: 0.29 },
      { item: 'Cinnamon', amount: 'a pinch', price: 2.49 },
    ],
    steps: [
      'Toast the bread.',
      'Spread each slice with 1 tablespoon of peanut butter.',
      'Top with banana slices and a pinch of cinnamon.',
    ],
  },
  // ---- snacks
  {
    id: 'starter-beandip',
    meal: 'snack',
    title: 'Carrots and celery with white bean dip',
    summary: 'A creamy lemon and garlic dip made at home, so there is almost no salt.',
    servings: 4, minutes: 10, sodiumMg: 70, carbsG: 18,
    fatG: 7.5, satFatG: 1, cholMg: 0, fiberG: 8, sugarG: 6, addedSugarG: 0, proteinG: 6, // estimated per serving
    ingredients: [
      { item: 'Cannellini beans, “no salt added”, rinsed', amount: '1 can (15 oz)', price: 1.29 },
      { item: 'Lemon', amount: '1', price: 0.79 },
      { item: 'Garlic clove', amount: '1', price: 0.69 },
      { item: 'Extra-virgin olive oil', amount: '2 tbsp', price: 7.99 },
      { item: 'Dried dill', amount: '½ tsp', price: 2.49 },
      { item: 'Baby carrots', amount: '1 bag (1 lb)', price: 1.49 },
      { item: 'Celery', amount: '1 bunch', price: 1.99 },
    ],
    steps: [
      'Blend the beans, lemon juice, garlic, olive oil and dill until smooth. Add a spoon of water if it’s thick.',
      'Cut the celery into sticks.',
      'Serve the dip with the carrots and celery. It keeps 4 days in the fridge.',
    ],
  },
  {
    id: 'starter-apple',
    meal: 'snack',
    title: 'Apple slices with almond butter',
    summary: 'Crisp apple with unsalted almond butter and a little cinnamon.',
    servings: 2, minutes: 5, sodiumMg: 5, carbsG: 22,
    fatG: 9, satFatG: 0.5, cholMg: 0, fiberG: 6, sugarG: 20, addedSugarG: 0, proteinG: 3.5, // estimated per serving
    ingredients: [
      { item: 'Apples, any crisp kind', amount: '2', price: 1.79 },
      { item: 'Unsalted almond butter', amount: '2 tbsp', price: 6.99 },
      { item: 'Cinnamon', amount: 'a pinch', price: 2.49 },
    ],
    steps: [
      'Core and slice the apples.',
      'Put 1 tablespoon of almond butter on each plate and sprinkle with cinnamon.',
      'Dip and enjoy.',
    ],
  },
  {
    id: 'starter-chickpeasnack',
    meal: 'snack',
    title: 'Crunchy roasted chickpeas',
    summary: 'A salty-snack swap: crisp, smoky chickpeas with no salt added.',
    servings: 4, minutes: 35, sodiumMg: 15, carbsG: 17,
    fatG: 4.5, satFatG: 0.5, cholMg: 0, fiberG: 4, sugarG: 2, addedSugarG: 0, proteinG: 4.5, // estimated per serving
    ingredients: [
      { item: 'Chickpeas, “no salt added”, rinsed and patted dry', amount: '1 can (15 oz)', price: 1.09 },
      { item: 'Extra-virgin olive oil', amount: '1 tbsp', price: 7.99 },
      { item: 'Smoked paprika', amount: '1 tsp', price: 2.99 },
      { item: 'Garlic powder (not garlic salt)', amount: '½ tsp', price: 1.99 },
    ],
    steps: [
      'Heat the oven to 400°F.',
      'Toss the chickpeas with the oil, paprika and garlic powder.',
      'Spread on a baking sheet. Bake 25 to 30 minutes, shaking the pan halfway, until crunchy.',
      'Let them cool. They stay crisp for a day in an open bowl.',
    ],
  },
  {
    id: 'starter-yogurt',
    meal: 'snack',
    title: 'Greek yogurt with blueberries',
    summary: 'Plain Greek yogurt for protein, sweetened only by the berries.',
    servings: 2, minutes: 3, sodiumMg: 60, carbsG: 14,
    fatG: 0.5, satFatG: 0, cholMg: 5, fiberG: 1, sugarG: 8.5, addedSugarG: 0, proteinG: 15, // estimated per serving
    ingredients: [
      { item: 'Plain nonfat Greek yogurt', amount: '2 cups (5.3 oz each)', price: 2.50 },
      { item: 'Blueberries, fresh or frozen', amount: '½ cup', price: 3.99 },
      { item: 'Cinnamon', amount: 'a pinch', price: 2.49 },
    ],
    steps: [
      'Spoon the yogurt into two bowls.',
      'Top with the blueberries and a pinch of cinnamon.',
    ],
  },
  // ---- desserts
  {
    id: 'starter-bakedapple',
    meal: 'dessert',
    title: 'Baked cinnamon apples',
    summary: 'Warm, soft apples with cinnamon and a drizzle of honey. Tastes like pie without the crust.',
    servings: 2, minutes: 30, sodiumMg: 3, carbsG: 30,
    fatG: 2.5, satFatG: 0, cholMg: 0, fiberG: 5, sugarG: 22, addedSugarG: 3, proteinG: 1, // estimated per serving
    ingredients: [
      { item: 'Apples, cored and sliced', amount: '2', price: 1.79 },
      { item: 'Cinnamon', amount: '1 tsp', price: 2.49 },
      { item: 'Honey', amount: '1 tsp', price: 4.49 },
      { item: 'Unsalted walnuts, chopped', amount: '1 tbsp', price: 4.99 },
    ],
    steps: [
      'Heat the oven to 375°F.',
      'Put the apple slices in a small baking dish with 2 tablespoons of water. Sprinkle with cinnamon.',
      'Cover and bake 20 to 25 minutes, until soft.',
      'Drizzle with honey and top with walnuts.',
    ],
  },
  {
    id: 'starter-nicecream',
    meal: 'dessert',
    title: 'Chocolate banana “nice cream”',
    summary: 'Frozen bananas blended until creamy, like soft-serve. No sugar added.',
    servings: 2, minutes: 5, sodiumMg: 35, carbsG: 31,
    fatG: 1, satFatG: 0, cholMg: 0, fiberG: 4, sugarG: 14.5, addedSugarG: 0, proteinG: 2, // estimated per serving
    ingredients: [
      { item: 'Ripe bananas, sliced and frozen', amount: '2', price: 0.58 },
      { item: 'Unsweetened cocoa powder', amount: '1 tbsp', price: 3.49 },
      { item: 'Unsweetened almond milk', amount: '2 tbsp', price: 2.99 },
      { item: 'Vanilla extract', amount: '½ tsp', price: 4.49 },
    ],
    steps: [
      'Put everything in a blender or food processor.',
      'Blend, stopping to scrape the sides, until smooth like soft-serve.',
      'Eat right away, or freeze 30 minutes for a firmer scoop.',
    ],
  },
  {
    id: 'starter-strawberries',
    meal: 'dessert',
    title: 'Dark chocolate dipped strawberries',
    summary: 'A little dark chocolate goes a long way. Rich, sweet and light.',
    servings: 4, minutes: 20, sodiumMg: 5, carbsG: 14,
    fatG: 6.5, satFatG: 3.5, cholMg: 0, fiberG: 4, sugarG: 9, addedSugarG: 3.5, proteinG: 1.5, // estimated per serving
    ingredients: [
      { item: 'Strawberries, washed and dried', amount: '1 lb', price: 3.99 },
      { item: 'Dark chocolate (70% or more)', amount: '2 oz', price: 2.99 },
    ],
    steps: [
      'Melt the chocolate in the microwave, 20 seconds at a time, stirring each time.',
      'Dip each strawberry halfway and set it on wax paper.',
      'Chill 15 minutes until the chocolate is firm.',
    ],
  },
  {
    id: 'starter-crisp',
    meal: 'dessert',
    title: 'Warm berry oat crisp',
    summary: 'Bubbling berries under a crunchy oat and walnut topping, made with oil instead of butter.',
    servings: 4, minutes: 35, sodiumMg: 3, carbsG: 26,
    fatG: 9, satFatG: 0.5, cholMg: 0, fiberG: 4.5, sugarG: 11.5, addedSugarG: 4, proteinG: 3, // estimated per serving
    ingredients: [
      { item: 'Frozen mixed berries', amount: '3 cups', price: 3.99 },
      { item: 'Old-fashioned rolled oats', amount: '½ cup', price: 3.49 },
      { item: 'Unsalted walnuts, chopped', amount: '¼ cup', price: 4.99 },
      { item: 'Canola oil', amount: '1 tbsp', price: 3.99 },
      { item: 'Honey', amount: '1 tbsp', price: 4.49 },
      { item: 'Cinnamon', amount: '1 tsp', price: 2.49 },
    ],
    steps: [
      'Heat the oven to 375°F. Put the berries in a small baking dish.',
      'Mix the oats, walnuts, oil, honey and cinnamon. Sprinkle over the berries.',
      'Bake 25 to 30 minutes, until the berries bubble and the top is golden.',
    ],
  },
].map((r) => cleanRecipe(r, { starter: true }))

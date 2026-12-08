import { supabase } from './supabase.js'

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

export const blankDiet = () => ({ answered: false, plan: 'none', conditions: [], allergies: [], other: [], avoid: [], notes: '' })
/** "strawberries, sesame" → ['strawberries', 'sesame'] */
export const otherAllergies = (text) => [...new Set(String(text || '').split(/[,;\n]+/).map((x) => x.replace(/[^\p{L}\p{N} '-]/gu, '').trim().toLowerCase().slice(0, 30)).filter((x) => x.length >= 3))].slice(0, 10)
const stem = (w) => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '')
export function dietOf(settings) {
  const d = settings?.diet
  if (!d || typeof d !== 'object') return blankDiet()
  const keep = (list, all) => (Array.isArray(list) ? list.filter((k) => all.some((x) => x.key === k)) : [])
  return {
    answered: !!d.answered, plan: PLANS.some((p) => p.key === d.plan) ? d.plan : 'none', conditions: keep(d.conditions, CONDITIONS), allergies: keep(d.allergies, ALLERGIES),
    other: otherAllergies((d.other || []).join(',')), avoid: otherAllergies((d.avoid || []).join(',')), notes: plain(d.notes, 500),
  }
}

/** Why a recipe doesn't fit her health needs, or ''. */
export function dietProblem(recipe, diet = blankDiet()) {
  const t = textOf(recipe)
  for (const k of [...diet.allergies, ...diet.conditions]) {
    if (AVOID[k]?.test(t)) return k
  }
  const low = t.toLowerCase()
  if ((diet.other || []).some((w) => low.includes(stem(w)))) return 'other'
  if ((diet.avoid || []).some((w) => low.includes(stem(w)))) return 'avoid'
  if (diet.conditions.includes('diabetes') && (recipe.carbsG == null || recipe.carbsG > 60)) return 'diabetes'
  if (diet.conditions.includes('heartFailure') && recipe.sodiumMg > 450) return 'heartFailure'
  return ''
}

// ---------------------------------------------------------------- weeks ----
/** The Monday that starts this week, as YYYY-MM-DD (local time). */
export function weekOf(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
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
    ingredients: (Array.isArray(r?.ingredients) ? r.ingredients : []).slice(0, 20)
      .map((i) => ({
        item: plain(i?.item, LIMITS.item), amount: plain(i?.amount, LIMITS.amount),
        ...(Number(i?.price) > 0 && Number(i?.price) < 100 ? { price: Math.round(Number(i.price) * 100) / 100 } : {}),
        ...(i?.have === true ? { have: true } : {}),
      })).filter((i) => i.item),
    steps: (Array.isArray(r?.steps) ? r.steps : []).slice(0, 12).map((s) => plain(s, LIMITS.step)).filter(Boolean),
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
/** Price to show for an ingredient: the store's live price when we have it, else the estimate. */
export const priceOf = (ing, live) => live?.prices?.[ing.item]?.price || ing.price || 0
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
        if (!STAPLE.test(ing.item)) cur.price = Math.round(((cur.price || 0) + (ing.price || 0)) * 100) / 100
        cur.have = cur.have && !!ing.have
      } else {
        byKey.set(k, { item: ing.item, uses: [use], price: ing.price || 0, have: !!ing.have })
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
  not_allowed: 'New recipes need this phone’s own diary.',
  offline: 'You seem to be offline. Try again when you’re connected.',
  failed: 'That didn’t work this time. Please try again later.',
}

async function callServer(body) {
  if (!supabase) throw new Error(MESSAGES.offline)
  let res
  try {
    res = await supabase.functions.invoke('notify-family', { body })
  } catch {
    throw new Error(MESSAGES.offline)
  }
  const { data, error } = res
  if (error) {
    let kind = 'failed'
    try {
      const b = await error.context?.json?.()
      if (b?.error && MESSAGES[b.error]) kind = b.error
    } catch { /* keep the general message */ }
    if (!error.context && /fetch|network/i.test(String(error.message))) kind = 'offline'
    throw new Error(MESSAGES[kind])
  }
  if (!data?.ok) throw new Error(MESSAGES[data?.error] || MESSAGES.failed)
  return data
}

const whoOf = (creds) => (creds?.code && creds?.ownerKey ? { code: creds.code, ownerKey: creds.ownerKey } : creds?.deviceKey ? { deviceKey: creds.deviceKey } : null)

/**
 * Asks the server for new recipes: this week's 3, or (with pantry) meals from what's in her kitchen.
 * Sends only medicine names, her checked health needs, and recipe titles she already has.
 */
export async function fetchWeeklyRecipes({ creds, meds = [], have = [], diet = blankDiet(), pantry = null }) {
  const who = whoOf(creds)
  if (!who) throw new Error(MESSAGES.not_allowed)
  const data = await callServer({
    action: 'recipes', ...who,
    meds: meds.map((m) => plain(m?.name, 80)).filter(Boolean).slice(0, 30),
    have: have.map((t) => plain(t, 80)).slice(-40),
    plan: diet.plan || 'none', conditions: diet.conditions, allergies: diet.allergies, other: diet.other || [], avoid: diet.avoid || [], notes: diet.notes || '',
    ...(pantry ? { pantry: pantry.map((t) => plain(t, 40)).filter(Boolean).slice(0, 30) } : {}),
  })
  if (!Array.isArray(data.recipes)) throw new Error(MESSAGES.failed)
  return data.recipes.map((r) => cleanRecipe(r))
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
    title: 'Lemon herb salmon with green beans',
    summary: 'Baked salmon with lemon, garlic and dill, and crisp green beans on the same pan.',
    servings: 2, minutes: 25, sodiumMg: 110, carbsG: 10,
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
    title: 'Sheet pan chicken with sweet potato and broccoli',
    summary: 'One pan, no salt needed: paprika and garlic do the work.',
    servings: 2, minutes: 35, sodiumMg: 140, carbsG: 20,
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
    title: 'Black bean and corn bowl',
    summary: 'Brown rice topped with beans, corn, fresh tomato, avocado and lime.',
    servings: 2, minutes: 20, sodiumMg: 60, carbsG: 70,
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
    title: 'Overnight oats with berries and walnuts',
    summary: 'Make it the night before. Breakfast is ready when you wake up.',
    servings: 1, minutes: 5, sodiumMg: 110, carbsG: 47,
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
    title: 'Lentil vegetable soup',
    summary: 'A big pot of hearty soup that keeps for days. Freezes well too.',
    servings: 4, minutes: 45, sodiumMg: 150, carbsG: 38,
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
    title: 'Turkey and vegetable stir-fry with ginger',
    summary: 'Fresh ginger, garlic and orange juice instead of salty soy sauce.',
    servings: 2, minutes: 25, sodiumMg: 140, carbsG: 36,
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
    title: 'Egg and tomato scramble with whole wheat toast',
    summary: 'A quick, filling breakfast with fresh tomato and herbs.',
    servings: 1, minutes: 10, sodiumMg: 290, carbsG: 15,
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
    title: 'Tuna salad lettuce wraps',
    summary: 'No-cook lunch with crunchy celery and a lemon-yogurt dressing.',
    servings: 2, minutes: 10, sodiumMg: 90, carbsG: 5,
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
    title: 'Mediterranean baked cod with tomatoes and garlic',
    summary: 'White fish baked in olive oil with tomatoes, garlic, lemon and oregano.',
    servings: 2, minutes: 25, sodiumMg: 120, carbsG: 10,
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
    title: 'Chickpea, cucumber and tomato salad',
    summary: 'A no-cook Mediterranean salad with lemon and olive oil. Good for lunch.',
    servings: 2, minutes: 10, sodiumMg: 40, carbsG: 30,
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
].map((r) => cleanRecipe(r, { starter: true }))

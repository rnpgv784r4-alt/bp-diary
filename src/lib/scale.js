// "Cooking for" (Lee, Dec 17): change a recipe's amounts for more or fewer people, worked out on this device
// (no AI, nothing sent anywhere). Nutrition is per serving, so it never changes.
//
// What changes: each ingredient's amount, the same amounts where the steps say them, the number of bowls or
// plates, and the estimated cost when more packages are needed. What never changes: oven heat, times, pan sizes,
// and any amount a step gives "each" (per bowl), because that stays the same for every person.

export const COOK_MIN = 1
export const COOK_MAX = 12
const KEY = 'bpdiary.cookFor'

/** The household's number (1 to 12), or null to use each recipe as written. Kept on this device. */
export function readCookFor() {
  try {
    const n = Number(JSON.parse(localStorage.getItem(KEY)))
    return Number.isInteger(n) && n >= COOK_MIN && n <= COOK_MAX ? n : null
  } catch {
    return null
  }
}
export function saveCookFor(n) {
  try {
    if (n == null) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(n))
  } catch { /* private mode: it still works until the app is closed */ }
}

// ------------------------------------------------------------- numbers ----
const GLYPH = { '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 }
const G = Object.keys(GLYPH).join('')
// One amount: "1½", "1 ½", "½", "1 1/2", "1/2", "1.5", "2"
const NUM = `(?:\\d+\\s*[${G}]|[${G}]|\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?)`
// Sometimes a range: "2 to 3", "2-3"
const QTY = `${NUM}(?:\\s*(?:to|-|–)\\s*${NUM})?`

export function parseNum(text) {
  const t = String(text).trim()
  let m
  if ((m = t.match(new RegExp(`^(\\d+)?\\s*([${G}])$`)))) return (Number(m[1]) || 0) + GLYPH[m[2]]
  if ((m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return Number(m[1]) + Number(m[2]) / Number(m[3])
  if ((m = t.match(/^(\d+)\/(\d+)$/))) return Number(m[1]) / Number(m[2])
  return Number(t)
}

// The fractions on ordinary measuring spoons and cups (no ⅜ or ⅝).
const FRACTIONS = [[0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [1, '']]
const HALVES = [[0, ''], [1 / 2, '½'], [1, '']]
const QUARTERS = [[0, ''], [1 / 4, '¼'], [1 / 2, '½'], [3 / 4, '¾'], [1, '']]
/** A kitchen number: 1.5 → "1½", 0.667 → "⅔", 2 → "2". With halves (whole things like onions): to the nearest half, or quarter below one. */
export function showNum(v, halves = false) {
  if (!(v > 0)) return '0'
  if (v >= 20) return String(Math.round(v))
  const whole = Math.floor(v + 1e-9)
  const part = v - whole
  let best = null
  for (const [f, g] of !halves ? FRACTIONS : v < 1 ? QUARTERS : HALVES) if (!best || Math.abs(f - part) < Math.abs(best[0] - part)) best = [f, g]
  const w = best[0] === 1 ? whole + 1 : whole
  if (!w && !best[1]) return halves ? '¼' : '⅛' // never "0 onions"
  return `${w || ''}${best[1]}`
}
/** The value showNum() will show, as a number. */
const shown = (v, halves) => parseNum(showNum(v, halves))

// --------------------------------------------------------------- units ----
// kind: spoon (one jar or bottle covers it), cup, weight, count (cans and whole things), size (medium, large)
const UNITS = {
  tsp: ['tsp', 'spoon'], teaspoon: ['tsp', 'spoon'], teaspoons: ['tsp', 'spoon'],
  tbsp: ['tbsp', 'spoon'], tablespoon: ['tbsp', 'spoon'], tablespoons: ['tbsp', 'spoon'],
  cup: ['cup', 'cup'], cups: ['cup', 'cup'],
  oz: ['oz', 'weight'], ounce: ['oz', 'weight'], ounces: ['oz', 'weight'],
  lb: ['lb', 'weight'], lbs: ['lb', 'weight'], pound: ['lb', 'weight'], pounds: ['lb', 'weight'],
  pinch: ['pinch', 'spoon'], dash: ['dash', 'spoon'],
  clove: ['clove', 'spoon'], cloves: ['clove', 'spoon'],
  can: ['can', 'count'], cans: ['can', 'count'], jar: ['jar', 'count'], jars: ['jar', 'count'],
  package: ['package', 'count'], packages: ['package', 'count'], bag: ['bag', 'count'], bags: ['bag', 'count'],
  bunch: ['bunch', 'count'], head: ['head', 'count'], heads: ['head', 'count'],
  stalk: ['stalk', 'count'], stalks: ['stalk', 'count'], sprig: ['sprig', 'spoon'], sprigs: ['sprig', 'spoon'],
  ear: ['ear', 'count'], ears: ['ear', 'count'],
  slice: ['slice', 'piece'], slices: ['slice', 'piece'], piece: ['piece', 'piece'], pieces: ['piece', 'piece'],
  fillet: ['fillet', 'piece'], fillets: ['fillet', 'piece'],
  small: ['small', 'size'], medium: ['medium', 'size'], large: ['large', 'size'], whole: ['whole', 'size'],
}
const PLURAL = { cup: 'cups', can: 'cans', jar: 'jars', package: 'packages', bag: 'bags', head: 'heads', stalk: 'stalks', sprig: 'sprigs', ear: 'ears', clove: 'cloves', bunch: 'bunches', slice: 'slices', piece: 'pieces', fillet: 'fillets' }
const UNIT_WORDS = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|')
// In a step, "2 large" could be pans and "4 slices" could be how to cut it, so those words only count when the
// ingredient's own name follows (see countNouns).
const STEP_UNIT_WORDS = Object.keys(UNITS).filter((k) => UNITS[k][1] !== 'size' && UNITS[k][1] !== 'piece').sort((a, b) => b.length - a.length).join('|')

/** value + unit after the change, in the handiest unit: 6 tsp → 2 tbsp, 8 tbsp → ½ cup, 24 oz → 1½ lb. */
function convert(v, unit) {
  const clean = (x, step) => Math.abs(x / step - Math.round(x / step)) < 0.02
  if (unit === 'tsp' && v >= 3 && clean(v, 1.5)) return [v / 3, 'tbsp']
  if (unit === 'tbsp' && v >= 4 && clean(v, 4)) return [v / 16, 'cup']
  if (unit === 'tbsp' && v < 1) return [v * 3, 'tsp']
  if (unit === 'cup' && v < 0.24) return [v * 16, 'tbsp']
  if (unit === 'oz' && v >= 16 && clean(v, 4)) return [v / 16, 'lb']
  if (unit === 'lb' && v < 1 && !clean(v, 0.25)) return [v * 16, 'oz']
  return [v, unit]
}

/** "1 can" × 2 → { text: "2 cans" }. word is the unit as written ("cups", "medium", or '' for none). */
function scaleQty(numText, word, f) {
  const [a, b] = numText.split(/\s*(?:to|–|-(?!\d*\/))\s*/).map(parseNum)
  const def = UNITS[word.toLowerCase()]
  const [unit, kind] = def || ['', 'count']
  const halves = kind === 'count' || kind === 'size' || kind === 'piece' || unit === 'clove'
  let [v, u] = convert(a * f, unit)
  if (u === 'oz' && v >= 2) v = Math.round(v)
  let num
  if (u === 'tsp' && v < 0.09) return { text: 'a pinch' }
  if (!Number.isFinite(b)) {
    // Two measures when one would be awkward: 5 tsp → 1 tbsp + 2 tsp; ⅝ cup → ½ cup + 2 tbsp.
    if (u === 'tsp' && v >= 3) {
      const tb = Math.floor(v / 3 + 1e-9)
      const rest = shown(v - tb * 3)
      if (rest > 0 && rest < 3) return { text: `${tb} tbsp + ${showNum(rest)} tsp` }
    }
    if (u === 'cup' && Math.abs(v * 4 - Math.round(v * 4)) > 0.02 && Math.abs(v * 3 - Math.round(v * 3)) > 0.02 && Math.abs(v * 16 - Math.round(v * 16)) < 0.02) {
      const q = Math.floor(v * 4 + 1e-9) / 4
      const tb = Math.round((v - q) * 16)
      return { text: q > 0 ? `${showNum(q)} ${q > 1 ? 'cups' : 'cup'} + ${tb} tbsp` : `${tb} tbsp` }
    }
  }
  if (Number.isFinite(b)) {
    // A range keeps its unit as it is.
    num = `${showNum(a * f, halves)} to ${showNum(b * f, halves)}`
    u = unit
    v = b * f
  } else {
    num = showNum(v, halves)
  }
  const many = shown(v, halves) > 1
  // Units are written the short way (tbsp, lb), so "2 tablespoons" never becomes "1 tablespoons".
  const name = !def ? word : (many && PLURAL[u]) || u
  return { text: name ? `${num} ${name}` : num }
}

// ---------------------------------------------------------- ingredients ----
const LEAD = new RegExp(`^(${QTY})(?:\\s*(${UNIT_WORDS})\\b)?`, 'i')
const JUICE = new RegExp(`^((?:juice|zest) of )(${QTY})\\b`, 'i')
const STAPLE = /olive oil|canola oil|\boil\b|black pepper|^dried |dried (dill|thyme|oregano)|paprika|cumin|cinnamon|powder|oregano|thyme|\bdill\b|spice|vinegar/i

const BY_THE_PACK = /egg|clove|lea(?:f|ves)|stalk|celery|\bslices?\b|sprig|green onion|scallion|tortilla|bread|cracker|herb|cilantro|parsley|basil|mint/i
/** One amount, changed: "½ cup" × 3 → "1½ cups". Amounts with no number ("to taste") stay as they are. */
export function scaleAmount(amount, f) {
  const text = String(amount || '')
  if (!(f > 0) || Math.abs(f - 1) < 1e-9) return text
  let m = text.match(JUICE)
  if (m) return `${m[1]}${showNum(parseNum(m[2]) * f, true)}${text.slice(m[0].length)}`
  m = text.match(LEAD)
  if (!m) return text
  return `${scaleQty(m[1], m[2] || '', f).text}${text.slice(m[0].length)}`
}

/**
 * How many times the listed price is needed after the change (the price is for the package she would buy).
 * Oils, spices, spoonfuls and cups: one container still covers it. Meat by the pound: more pounds cost more.
 * Cans and whole things: whole ones only, rounded up (1½ cans means buying 2).
 */
export function packsFor(ing, f) {
  const m = String(ing?.amount || '').match(LEAD)
  if (!m || STAPLE.test(ing.item || '')) return 1
  const a = parseNum(m[1].split(/\s*(?:to|–|-(?!\d*\/))\s*/)[0])
  const kind = (UNITS[(m[2] || '').toLowerCase()] || ['', 'count'])[1]
  if (!(a > 0)) return 1
  if (kind === 'weight') return f > 1 ? f : 1
  // Cans, and produce sold one by one. Eggs, cloves, leaves, stalks, slices and bunches come in a pack that covers it.
  const each = kind === 'count' ? !!m[2] || (a <= 3 && !BY_THE_PACK.test(ing.item || '')) : kind === 'size'
  if (each) return Math.ceil(shown(a * f, true) - 1e-9) / Math.ceil(a - 1e-9)
  return 1
}

// ---------------------------------------------------------------- steps ----
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The thing's own name in a step: "bell peppers, sliced" → peppers; "Large eggs" → eggs. Only for whole things. */
function countNouns(ingredients) {
  const out = []
  for (const i of ingredients) {
    const m = String(i.amount || '').match(LEAD)
    if (!m) continue
    const kind = (UNITS[(m[2] || '').toLowerCase()] || ['', 'count'])[1]
    if (m[2] && kind !== 'size') continue
    const name = String(i.item || '').replace(/\(.*?\)/g, ' ').split(',')[0].trim().toLowerCase()
    const noun = name.split(/\s+/).pop().replace(/[^a-z-]/g, '')
    if (noun.length < 3) continue
    const stem = /oes$/.test(noun) || /(?:ch|sh|x|ss)es$/.test(noun) ? noun.slice(0, -2) : /[^s]s$/.test(noun) ? noun.slice(0, -1) : noun
    // Describing words she may see between the number and the name: "1 diced tomato", "2 large eggs".
    const words = String(i.item || '').toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/\s+/).filter((w) => w && w !== noun)
    out.push({ stem, words })
  }
  return out
}
const plural = (noun, many) => {
  const isPlural = /[^s]s$/.test(noun)
  if (many && !isPlural) return /(?:o|ch|sh|x)$/.test(noun) ? `${noun}es` : `${noun}s`
  if (!many && isPlural) return noun.replace(/oes$/, 'o').replace(/s$/, '')
  return noun
}
// Only the plural: "in 1 bowl" is a mixing bowl, "in 4 bowls" is one for each person.
const SERVING_WORDS = 'bowls|plates|servings|portions|glasses|dishes|mugs|people'
const PER_PERSON = /\beach\b|\bapiece\b|\bper (?:serving|bowl|plate|person|portion)\b|\bevery (?:bowl|plate|serving)\b/i

/** One step, changed to match the list. from/to are the recipe's servings and the number being cooked for. */
export function scaleStep(step, f, from, to, ingredients = []) {
  const text = String(step || '')
  if (!(f > 0) || Math.abs(f - 1) < 1e-9) return text
  const nouns = countNouns(ingredients)
  const extra = [...new Set(nouns.flatMap((n) => n.words))].map(esc)
  const between = `(?:(?:small|medium|large|whole|ripe|fresh|more${extra.length ? `|${extra.join('|')}` : ''})\\s+){0,2}`
  const nounAlt = nouns.map((n) => `${esc(n.stem)}(?:es|s)?`).join('|')
  const re = new RegExp(
    `(?<![\\d/.${G}])(${QTY})(?:\\s*(${STEP_UNIT_WORDS})\\b|(\\s+(?:serving\\s+|shallow\\s+|small\\s+)?(?:${SERVING_WORDS}))\\b${nounAlt ? `|(\\s+${between})(${nounAlt})\\b` : ''})(?![\\d°])`, 'gi')
  // Sentence by sentence: an amount given "each" (per bowl) is the same for every person.
  return text.split(/(?<=[.;!?])\s+/).map((sentence) => {
    const perPerson = PER_PERSON.test(sentence)
    return sentence.replace(re, (all, num, unit, servWord, gap, noun) => {
      if (servWord) return from >= 2 && parseNum(num) === from ? `${to}${to === 1 ? servWord.replace(/(bowl|plate|serving|portion|mug)s$/i, '$1').replace(/glasses$/i, 'glass').replace(/dishes$/i, 'dish').replace(/people$/i, 'person') : servWord}` : all
      if (perPerson) return all
      if (unit) return scaleQty(num, unit, f).text
      const v = parseNum(num) * f
      return `${showNum(v, true)}${gap}${plural(noun, shown(v, true) > 1)}`
    })
  }).join(' ')
}

// --------------------------------------------------------------- recipe ----
/**
 * The recipe for `people` (null or the recipe's own number: unchanged, the same object).
 * Each ingredient keeps its price and gains `packs` (how many of that price); `scaledFrom` is the recipe's own servings.
 */
export function scaleRecipe(r, people) {
  const from = Number(r?.servings)
  if (!r || !Number.isInteger(people) || !(from > 0) || people === from || !Array.isArray(r.ingredients)) return r
  const f = people / from
  return {
    ...r,
    servings: people,
    scaledFrom: from,
    ingredients: r.ingredients.map((i) => {
      const packs = Math.round(packsFor(i, f) * 100) / 100
      return { ...i, amount: scaleAmount(i.amount, f), ...(packs !== 1 ? { packs } : {}) }
    }),
    steps: (r.steps || []).map((s) => scaleStep(s, f, from, people, r.ingredients)),
  }
}

// Run: node --experimental-strip-types --no-warnings tests/recipes.test.mjs
import assert from 'node:assert/strict'
import { cleanRecipes, recipePrompt, RECIPE_SODIUM_LIMIT } from '../supabase/functions/notify-family/index.ts'

const ok = (title, extra = {}) => ({
  title, summary: 'Tasty.', servings: 2, minutes: 30, sodiumMg: 200,
  ingredients: [{ item: 'Cod fillets', amount: '8 oz' }, { item: 'Black beans, no salt added', amount: '1 can' }],
  steps: ['Bake it.'], ...extra,
})

// Good recipes pass, at most 3.
let out = cleanRecipes({ recipes: [ok('A'), ok('B'), ok('C'), ok('D')] })
assert.equal(out.length, 3)
assert.equal(out[0].title, 'A')

// Too much sodium, missing sodium, added salt, salt substitutes, licorice, soy sauce and bouillon are thrown out.
out = cleanRecipes({ recipes: [
  ok('Salty', { sodiumMg: RECIPE_SODIUM_LIMIT + 1 }),
  ok('No number', { sodiumMg: undefined }),
  ok('Added salt', { ingredients: [{ item: 'Kosher salt', amount: '1 tsp' }, { item: 'Rice', amount: '1 cup' }] }),
  ok('Substitute', { ingredients: [{ item: 'NoSalt salt substitute', amount: '1 tsp' }, { item: 'Rice', amount: '1 cup' }] }),
  ok('Potassium', { ingredients: [{ item: 'Potassium chloride', amount: 'pinch' }, { item: 'Rice', amount: '1 cup' }] }),
  ok('Licorice tea', {}),
  ok('Soy', { ingredients: [{ item: 'Soy sauce', amount: '2 tbsp' }, { item: 'Rice', amount: '1 cup' }] }),
  ok('Cube', { ingredients: [{ item: 'Chicken bouillon cube', amount: '1' }, { item: 'Rice', amount: '1 cup' }] }),
  ok('Fine', { ingredients: [{ item: 'Unsalted almonds', amount: '¼ cup' }, { item: 'Low-sodium soy sauce', amount: '1 tsp' }] }),
] })
assert.deepEqual(out.map((r) => r.title), ['Fine'])

// Grapefruit is removed only when a medicine clashes with it.
const gf = ok('Citrus salad', { ingredients: [{ item: 'Grapefruit', amount: '1' }, { item: 'Spinach', amount: '2 cups' }] })
assert.equal(cleanRecipes({ recipes: [gf] }, ['Lisinopril']).length, 1)
assert.equal(cleanRecipes({ recipes: [gf] }, ['Atorvastatin 20 mg']).length, 0)

// Text is cleaned and capped.
out = cleanRecipes({ recipes: [ok('<b>Bold</b>\n title', { steps: ['x'.repeat(500)] })] })
assert.equal(out[0].title, 'b Bold /b title')
assert.equal(out[0].steps[0].length, 300)

// Junk input never throws.
assert.deepEqual(cleanRecipes(null), [])
assert.deepEqual(cleanRecipes({ recipes: 'nope' }), [])

// The prompt names her medicines and the sodium rule.
const p = recipePrompt(['Lisinopril', 'Atorvastatin'], ['Lemon herb salmon'])
assert.match(p, /Lisinopril, Atorvastatin/)
assert.match(p, /under 500 mg of sodium/)
assert.match(p, /Lemon herb salmon/)
assert.match(recipePrompt([], []), /avoid grapefruit and salt substitutes/)

console.log('recipes: all passed')

// ---- health needs and kitchen
import { recipePrompt as rp, storesFromOsm, milesBetween } from '../supabase/functions/notify-family/index.ts'
const nut = ok('Walnut oats', { carbsG: 40, ingredients: [{ item: 'Oats', amount: '½ cup' }, { item: 'Walnuts', amount: '1 tbsp' }] })
assert.equal(cleanRecipes({ recipes: [nut] }, [], { allergies: ['treeNuts'] }).length, 0)
assert.equal(cleanRecipes({ recipes: [nut] }, [], { allergies: ['peanuts'] }).length, 1)
assert.equal(cleanRecipes({ recipes: [ok('Carby', { carbsG: 75 })] }, [], { conditions: ['diabetes'] }).length, 0)
assert.equal(cleanRecipes({ recipes: [ok('No carbs given')] }, [], { conditions: ['diabetes'] }).length, 0)
assert.equal(cleanRecipes({ recipes: [ok('Fine carbs', { carbsG: 45 })] }, [], { conditions: ['diabetes'] })[0].carbsG, 45)
assert.equal(cleanRecipes({ recipes: [ok('Salty-ish', { sodiumMg: 500 })] }, [], { conditions: ['heartFailure'] }).length, 0)
assert.equal(cleanRecipes({ recipes: [ok('Almond milk ok', { ingredients: [{ item: 'Almond milk', amount: '1 cup' }, { item: 'Oats', amount: '½ cup' }] })] }, [], { allergies: ['milk'] }).length, 1)
const pp = rp(['Metformin'], [], { conditions: ['diabetes', 'kidney'], allergies: ['shellfish'], pantry: ['chicken', 'rice'] })
assert.match(pp, /chicken, rice/)
assert.match(pp, /45 g of carbohydrate/)
assert.match(pp, /high-potassium/)
assert.match(pp, /allergic to: shellfish/)
assert.match(pp, /Suggest 2/)

// ---- store finder
const here = { lat: 36.1, lon: -86.75 }
const els = [
  { type: 'node', id: 1, lat: 36.11, lon: -86.75, tags: { shop: 'supermarket', name: 'Kroger', 'addr:housenumber': '100', 'addr:street': 'Main St', 'addr:city': 'Nashville' } },
  { type: 'way', id: 2, center: { lat: 36.101, lon: -86.751 }, tags: { shop: 'supermarket', name: 'Publix' } },
  { type: 'node', id: 3, lat: 36.11, lon: -86.75, tags: { shop: 'supermarket', name: 'Kroger', 'addr:housenumber': '100', 'addr:street': 'Main St', 'addr:city': 'Nashville' } },
  { type: 'node', id: 4, lat: 36.2, lon: -86.75, tags: { shop: 'supermarket' } },
  { type: 'node', id: 5, lat: 36.3, lon: -86.75, tags: { shop: 'supermarket', name: 'Harris Teeter' } },
]
const st = storesFromOsm(els, here)
assert.deepEqual(st.map((x) => x.name), ['Publix', 'Kroger', 'Harris Teeter'])
assert.equal(st[1].address, '100 Main St, Nashville')
assert.equal(st[1].kroger, true)
assert.equal(st[0].kroger, false)
assert.equal(st[2].kroger, true)
assert.ok(Math.abs(milesBetween(here, { lat: 36.2, lon: -86.75 }) - 6.9) < 0.1)
console.log('health, kitchen, stores: all passed')
// other allergies typed in
const berry = ok('Strawberry oats', { ingredients: [{ item: 'Strawberries', amount: '1 cup' }, { item: 'Oats', amount: '½ cup' }] })
assert.equal(cleanRecipes({ recipes: [berry] }, [], { other: ['strawberries'] }).length, 0)
assert.equal(cleanRecipes({ recipes: [berry] }, [], { other: ['sesame'] }).length, 1)
assert.match(rp([], [], { allergies: ['eggs'], other: ['sesame'] }), /allergic to: eggs, sesame/)
console.log('other allergies: passed')
// diet in her own words
import { cleanDiet } from '../supabase/functions/notify-family/index.ts'
const cd = cleanDiet({ conditions: ['diabetes', 'bogus', 'diabetes'], allergies: ['shellfish', 'nope'], otherAllergies: ['Sesame!', 'x'], avoid: ['Pork', 'mushrooms'] })
assert.deepEqual(cd, { plan: 'none', conditions: ['diabetes'], allergies: ['shellfish'], other: ['sesame'], avoid: ['pork', 'mushrooms'] })
assert.deepEqual(cleanDiet(null), { plan: 'none', conditions: [], allergies: [], other: [], avoid: [] })
assert.equal(cleanRecipes({ recipes: [ok('Pork chops', { ingredients: [{ item: 'Pork chops', amount: '2' }, { item: 'Apples', amount: '2' }] })] }, [], { avoid: ['pork'] }).length, 0)
const np = rp([], [], { avoid: ['pork'], notes: 'I hate spicy food' })
assert.match(np, /does not eat: pork/)
assert.match(np, /In their own words.*I hate spicy food/)
console.log('own words: passed')
// eating plan
import { PLAN_PROMPTS } from '../supabase/functions/notify-family/index.ts'
const med = rp([], [], { plan: 'mediterranean' })
assert.match(med, /Mediterranean diet/)
assert.ok(!med.includes('Follow the DASH eating style'))
assert.match(rp([], [], {}), /Follow the DASH eating style/)
assert.match(rp([], [], { plan: 'bogus' }), /DASH/)
assert.equal(cleanDiet({ plan: 'mediterranean' }).plan, 'mediterranean')
assert.equal(cleanDiet({ plan: 'keto' }).plan, 'none')
assert.ok(PLAN_PROMPTS.mediterranean.includes('low in sodium'))
console.log('eating plan: passed')
// store search fallbacks
import { overpassQuery, storesFromNominatim } from '../supabase/functions/notify-family/index.ts'
const oq = overpassQuery({ lat: 36.07, lon: -86.95 })
assert.match(oq, /node\["shop"="supermarket"\]\(around:12000,36.07,-86.95\)/)
assert.ok(!oq.includes('~'), 'no slow regex')
const nst = storesFromNominatim([
  { osm_type: 'way', osm_id: 9, name: 'Kroger', lat: '36.08', lon: '-86.94', address: { house_number: '7640', road: 'US 70 S', city: 'Nashville' } },
  { osm_type: 'node', osm_id: 8, name: 'Publix', lat: '36.07', lon: '-86.95', address: { road: 'Old Hickory Blvd', suburb: 'Bellevue' } },
], { lat: 36.07, lon: -86.95 })
assert.deepEqual(nst.map((x) => x.name), ['Publix', 'Kroger'])
assert.equal(nst[1].address, '7640 US 70 S, Nashville')
assert.equal(nst[1].kroger, true)
console.log('store fallbacks: passed')
// department stores only when they sell groceries; non-shops dropped
const dep = storesFromNominatim([
  { osm_type: 'way', osm_id: 1, category: 'shop', type: 'department_store', name: 'Walmart Supercenter', lat: '36.07', lon: '-86.95' },
  { osm_type: 'way', osm_id: 2, category: 'shop', type: 'department_store', name: 'Macy’s', lat: '36.07', lon: '-86.95' },
  { osm_type: 'node', osm_id: 3, category: 'highway', type: 'bus_stop', name: 'Aldi', lat: '36.07', lon: '-86.95' },
  { osm_type: 'node', osm_id: 4, category: 'shop', type: 'supermarket', name: 'ALDI', lat: '36.07', lon: '-86.95' },
], { lat: 36.07, lon: -86.95 })
assert.deepEqual(dep.map((x) => x.name).sort(), ['ALDI', 'Walmart Supercenter'])
console.log('grocery department stores: passed')
// Google Places results
import { storesFromGoogle } from '../supabase/functions/notify-family/index.ts'
const gs = storesFromGoogle([
  { id: 'W1', displayName: { text: 'Walmart Supercenter' }, shortFormattedAddress: '7044 Charlotte Pike', location: { latitude: 36.09, longitude: -86.92 } },
  { id: 'A1', displayName: { text: 'ALDI' }, shortFormattedAddress: '7092 Hwy 70 S', location: { latitude: 36.065, longitude: -86.94 } },
  { id: 'X', displayName: {}, location: {} },
], { lat: 36.07, lon: -86.95 })
assert.deepEqual(gs.map((x) => x.name), ['ALDI', 'Walmart Supercenter'])
assert.equal(gs[0].id, 'g-A1')
assert.equal(gs[0].address, '7092 Hwy 70 S')
console.log('google stores: passed')
// well-known grocers first; department stores only when they're supercenters; no duplicates
const gs2 = storesFromGoogle([
  { id: 'C', displayName: { text: 'Neighborhood Co-op Grocery' }, types: ['grocery_store'], location: { latitude: 37.7265, longitude: -89.24 } },
  { id: 'W', displayName: { text: 'Walmart Supercenter' }, types: ['department_store', 'discount_store'], location: { latitude: 37.73, longitude: -89.19 } },
  { id: 'M', displayName: { text: 'Macy’s' }, types: ['department_store'], location: { latitude: 37.73, longitude: -89.2 } },
  { id: 'A', displayName: { text: 'ALDI' }, types: ['discount_supermarket'], location: { latitude: 37.725, longitude: -89.2 } },
  { id: 'C', displayName: { text: 'Neighborhood Co-op Grocery' }, types: ['grocery_store'], location: { latitude: 37.7265, longitude: -89.24 } },
  { id: 'D', displayName: { text: 'Dollar General' }, types: ['discount_store', 'grocery_store'], location: { latitude: 37.727, longitude: -89.238 } },
], { lat: 37.7265, lon: -89.24 })
assert.deepEqual(gs2.map((x) => x.name), ['ALDI', 'Walmart Supercenter', 'Neighborhood Co-op Grocery', 'Dollar General'])
console.log('google stores, big grocers first: passed')
// prices: recipe prices kept; kitchen items marked have; Kroger search terms
import { krogerTerm } from '../supabase/functions/notify-family/index.ts'
const pr = cleanRecipes({ recipes: [ok('Priced', { ingredients: [{ item: 'Cod', amount: '1', price: 8.994 }, { item: 'Rice', amount: '1', price: 500 }] })] })
assert.equal(pr[0].ingredients[0].price, 8.99)
assert.equal(pr[0].ingredients[1].price, undefined)
const kit = cleanRecipes({ recipes: [ok('Kitchen', { ingredients: [{ item: 'Chicken', amount: '1' }, { item: 'Lemon (buy)', amount: '1', price: 0.79 }] })] }, [], { pantryMode: true })
assert.equal(kit[0].ingredients[0].have, true)
assert.equal(kit[0].ingredients[1].have, undefined)
assert.equal(krogerTerm('Black beans, “no salt added”, rinsed'), 'black beans no salt added')
assert.equal(krogerTerm('Fresh green beans, ends trimmed'), 'green beans')
assert.match(rp([], [], {}), /estimated price/)
console.log('prices: passed')

// ---- recipes for each meal (Dec 8)
{
  const p = recipePrompt([], [], { meal: 'dessert' })
  assert.match(p, /^Write 5 new heart-healthy light dessert recipes/)
  assert.match(p, /Set meal to "dessert"/)
  assert.match(recipePrompt([], [], { meal: 'breakfast' }), /No bacon, sausage/)
  assert.match(recipePrompt([], [], {}), /^Write 3 new heart-healthy dinner, lunch or breakfast recipes/)
  const r = (t) => ({ title: t, summary: 's', servings: 2, minutes: 10, sodiumMg: 50, carbsG: 20, ingredients: [{ item: 'Apples', amount: '2' }, { item: 'Cinnamon', amount: '1 tsp' }], steps: ['Bake.'], meal: 'lunch' })
  const out = cleanRecipes({ recipes: [r('A'), r('B'), r('C'), r('D'), r('E')] }, [], { meal: 'dessert', max: 4 })
  assert.equal(out.length, 4)
  assert.ok(out.every((x) => x.meal === 'dessert'), 'weekly meal wins over what the helper said')
  assert.equal(cleanRecipes({ recipes: [r('A')] }, [])[0].meal, 'lunch', 'kitchen meals keep the helper’s meal')
  assert.equal(cleanRecipes({ recipes: [{ ...r('A'), meal: 'brunch' }] }, [])[0].meal, undefined)
  // "strawberries" allergy also catches "strawberry"
  assert.equal(cleanRecipes({ recipes: [{ ...r('Strawberry cup'), ingredients: [{ item: 'Strawberry', amount: '1' }, { item: 'Yogurt', amount: '1' }] }] }, [], { other: ['strawberries'] }).length, 0)
  console.log('meal recipes ok')
}

// ---- who the recipes are for (Dec 9): from her answers, nothing assumed
import { personLine, voice } from '../supabase/functions/notify-family/index.ts'
{
  assert.equal(personLine(70, 'woman', ['stroke']), 'They are for a 70-year-old woman who is watching their blood pressure who had a stroke or mini-stroke (TIA). Portions and textures should suit an older adult, with enough protein.')
  assert.equal(personLine(null, '', []), 'They are for an adult who is watching their blood pressure.')
  assert.equal(personLine(80, 'man', []).startsWith('They are for an 80-year-old man'), true)
  assert.equal(personLine(45, 'man', []), 'They are for a 45-year-old man who is watching their blood pressure.')
  const p = recipePrompt([], [], { meal: 'dinner', age: 52, sex: 'man', conditions: ['diabetes'] })
  assert.doesNotMatch(p, /Tennessee|older woman|\bShe\b|\bher\b/)
  assert.match(p, /52-year-old man/)
  assert.match(p, /He has diabetes/)
  const q = recipePrompt([], [], { meal: 'lunch' })
  assert.match(q, /This person has not listed their medicines/)
  assert.doesNotMatch(q, /\bShe\b|\bher\b|TIA/)
  assert.match(recipePrompt([], [], { meal: 'lunch', sex: 'woman', conditions: ['stroke'] }), /She had a stroke or mini-stroke/)
  assert.equal(voice('Her doctor said she can.', 'man'), 'His doctor said he can.')
  assert.deepEqual(cleanDiet({ conditions: ['stroke'], allergies: [], otherAllergies: [], avoid: [], age: 70, sex: 'woman' }), { plan: 'none', conditions: ['stroke'], allergies: [], other: [], avoid: [], age: 70, sex: 'woman' })
  assert.equal(cleanDiet({ conditions: [], allergies: [], otherAllergies: [], avoid: [], age: 7, sex: 'x' }).age, undefined)
  console.log('person and voice: passed')
}

// ---- medicine review (Dec 9)
import { cleanReview, cleanReviewRecipes, reviewPrompt } from '../supabase/functions/notify-family/index.ts'
{
  const rs = cleanReviewRecipes([{ id: 'a', title: 'Grapefruit salad', items: ['Grapefruit', 'Spinach'] }, { id: '', title: 'x' }, { id: 'b<script>', title: 'Oats', items: ['Oats'] }])
  assert.equal(rs.length, 2)
  assert.equal(rs[1].id, 'b script')
  const p = reviewPrompt(['Atorvastatin 20 mg'], rs)
  assert.match(p, /Medicines: Atorvastatin 20 mg\./)
  assert.match(p, /- a \| Grapefruit salad \| Grapefruit, Spinach/)
  assert.deepEqual(cleanReview({ flagged: [{ id: 'a', reason: 'Grapefruit raises statin levels.' }, { id: 'zzz', reason: 'not sent' }, { id: 'a', reason: 'dup' }] }, ['a', 'b']), { a: 'Grapefruit raises statin levels.' })
  assert.deepEqual(cleanReview({ flagged: [{ id: 'b', reason: '' }] }, ['b']), { b: 'May not mix well with a medicine.' })
  console.log('medicine review: passed')
}

// ---- Nutrition Facts (Dec 9)
import { nutritionOf } from '../supabase/functions/notify-family/index.ts'
{
  assert.deepEqual(nutritionOf({ fatG: 11.3, satFatG: '1.6', cholMg: 62, fiberG: 2.4, sugarG: 5, addedSugarG: 0, proteinG: 27.2, junk: 5 }),
    { fatG: 11.5, satFatG: 1.5, cholMg: 60, fiberG: 2.5, sugarG: 5, addedSugarG: 0, proteinG: 27 })
  assert.deepEqual(nutritionOf({ fatG: -1, satFatG: 'x', cholMg: 99999, fiberG: null }), {})
  const base = { title: 'X', summary: 's', servings: 2, minutes: 10, sodiumMg: 100, carbsG: 30, ingredients: [{ item: 'Oats', amount: '1' }, { item: 'Berries', amount: '1' }], steps: ['Mix.'] }
  const mk = (t, extra) => ({ ...base, title: t, ...extra })
  const out = cleanRecipes({ recipes: [
    mk('Ok one', { fatG: 8, satFatG: 2, cholMg: 10, fiberG: 5, sugarG: 12, addedSugarG: 2, proteinG: 10 }),
    mk('Too much sat fat', { satFatG: 6 }),
    mk('Too much added sugar', { addedSugarG: 10 }),
    mk('Fruity, natural sugar', { sugarG: 25, addedSugarG: 0 }),
  ] }, [], { conditions: ['diabetes'], max: 5 })
  assert.deepEqual(out.map((r) => r.title), ['Ok one', 'Fruity, natural sugar'])
  assert.equal(out[0].proteinG, 10)
  assert.equal(cleanRecipes({ recipes: [mk('Sweet but no diabetes', { addedSugarG: 10 })] }, [], {}).length, 1)
  assert.match(recipePrompt([], [], { meal: 'dinner', conditions: ['diabetes'] }), /added sugars under 6 g/)
  console.log('nutrition facts: passed')
}

// ---- Nutrition Facts for older recipes (Dec 9)
import { cleanFacts, cleanFactsRecipes, factsPrompt } from '../supabase/functions/notify-family/index.ts'
{
  const rs = cleanFactsRecipes([{ id: 'a', title: 'Avocado toast', servings: 2, items: ['2 slices Bread', '1 Avocado'] }, { id: 'b', title: 'No items', items: [] }])
  assert.equal(rs.length, 1)
  assert.match(factsPrompt(rs), /- a \| Avocado toast \| serves 2 \| 2 slices Bread; 1 Avocado/)
  assert.deepEqual(cleanFacts({ recipes: [{ id: 'a', fatG: 14.2, satFatG: 2.4, cholMg: 33, fiberG: 8, sugarG: 3, addedSugarG: 1, proteinG: 20 }, { id: 'zzz', fatG: 1 }] }, ['a']),
    { a: { fatG: 14, satFatG: 2.5, cholMg: 35, fiberG: 8, sugarG: 3, addedSugarG: 1, proteinG: 20 } })
  console.log('older recipe facts: passed')
}

// ---- "What are you in the mood for?" (Dec 9)
{
  const p = recipePrompt(['Lisinopril'], [], { craving: 'pizza', conditions: ['diabetes'], sex: 'woman' })
  assert.match(p, /^She is in the mood for: "pizza"\. Write 4 different recipes/)
  assert.match(p, /closest heart-healthy version/)
  assert.match(p, /Set meal to breakfast, lunch, dinner, snack or dessert/)
  assert.match(p, /Each serving must have under 500 mg of sodium/)
  assert.match(p, /Lisinopril/)
  assert.match(recipePrompt([], [], { craving: 'tacos' }), /^This person is in the mood for: "tacos"\. Write 4 different recipes that satisfy that craving/)
  assert.match(recipePrompt([], [], { craving: "chili" }), /first recipe the real dish itself/)
  assert.doesNotMatch(recipePrompt([], [], { craving: "chili" }), /for chili|for pizza/)
  console.log('craving search prompt: passed')
}

// ---- measurements and meal photos ----
import { pickPhoto, photoQueryOf } from '../supabase/functions/notify-family/index.ts'
{
  const p = recipePrompt([], [], { meal: 'lunch' })
  assert.match(p, /Measure everything: give every ingredient an exact amount/)
  assert.match(p, /never "half the oil"/)
  assert.equal(photoQueryOf('Turkey Chili!! (lean)'), 'turkey chili lean')
  const id = '0123abcd-0123-4567-89ab-0123456789ab'
  const thumb = `https://api.openverse.org/v1/images/${id}/thumb/`
  const good = { license: 'cc0', thumbnail: thumb, title: 'Bowl of chili', tags: [], foreign_landing_url: 'https://commons.wikimedia.org/x' }
  assert.deepEqual(pickPhoto([good], 'turkey chili'), { src: thumb, page: 'https://commons.wikimedia.org/x', license: 'cc0' })
  assert.equal(pickPhoto([{ ...good, license: 'by' }], 'turkey chili'), null, 'only public domain')
  assert.equal(pickPhoto([{ ...good, title: 'Red peppers', tags: [{ name: 'pepper' }] }], 'turkey chili'), null, 'must name the dish')
  assert.equal(pickPhoto([{ ...good, thumbnail: 'https://evil.example/x.jpg' }], 'turkey chili'), null, 'only Openverse thumbnails')
  assert.ok(pickPhoto([{ ...good, title: 'Supper', tags: [{ name: 'chilis' }] }], 'beef chilis'), 'tags count, plural ok')
  const kept = cleanRecipes({ recipes: [{ title: 'Lean turkey chili', summary: 's', servings: 4, minutes: 40, sodiumMg: 300, carbsG: 30, fatG: 8, satFatG: 2, cholMg: 50, fiberG: 9, sugarG: 6, addedSugarG: 0, proteinG: 25, photoQuery: 'Turkey chili', ingredients: [{ item: 'Lean ground turkey', amount: '1 lb', price: 5 }, { item: 'No-salt-added kidney beans', amount: '1 can (15 oz)', price: 1 }], steps: ['Brown 1 lb turkey.'] }] }, [], {})
  assert.equal(kept[0]?.photoQuery, 'turkey chili')
  console.log('measurements and meal photos: passed')
}

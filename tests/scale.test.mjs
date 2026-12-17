// Run: node tests/scale.test.mjs
// "Cooking for": amounts, steps and cost change on the device, with no AI.
import assert from 'node:assert/strict'
import { scaleAmount, scaleStep, scaleRecipe, packsFor, showNum, parseNum } from '../src/lib/scale.js'

// Numbers read and shown the kitchen way
assert.equal(parseNum('1½'), 1.5)
assert.equal(parseNum('1 1/2'), 1.5)
assert.equal(parseNum('¾'), 0.75)
assert.equal(showNum(1.5), '1½')
assert.equal(showNum(2 / 3), '⅔')
assert.equal(showNum(2), '2')
assert.equal(showNum(0.75, true), '¾')
assert.equal(showNum(1.3, true), '1½')

// Amounts
const A = (a, f) => scaleAmount(a, f)
assert.equal(A('½ cup', 3), '1½ cups')
assert.equal(A('1 cup', 0.5), '½ cup')
assert.equal(A('1 can (15 oz)', 2), '2 cans (15 oz)')
assert.equal(A('2 cans (15 oz)', 0.5), '1 can (15 oz)')
assert.equal(A('2 (4 oz each)', 2.5), '5 (4 oz each)')
assert.equal(A('1 tsp', 3), '1 tbsp')
assert.equal(A('1 tsp', 5), '1 tbsp + 2 tsp')
assert.equal(A('1 tbsp', 0.5), '1½ tsp')
assert.equal(A('6 tbsp', 2), '¾ cup')
assert.equal(A('¼ cup', 0.5), '2 tbsp')
assert.equal(A('¼ cup', 2.5), '½ cup + 2 tbsp')
assert.equal(A('8 oz', 2.5), '1¼ lb')
assert.equal(A('1 lb', 2 / 3), '11 oz')
assert.equal(A('1 medium', 1.5), '1½ medium')
assert.equal(A('½ medium', 0.5), '¼ medium')
assert.equal(A('2 cloves', 0.5), '1 clove')
assert.equal(A('1 slice', 5), '5 slices')
assert.equal(A('⅛ tsp', 0.25), 'a pinch')
assert.equal(A('2 tablespoons', 0.5), '1 tbsp')
assert.equal(A('2 to 3', 2), '4 to 6')
// No number: left alone. Same number of people: left alone.
assert.equal(A('to taste', 3), 'to taste')
assert.equal(A('a handful', 3), 'a handful')
assert.equal(A('½ cup', 1), '½ cup')

// Steps: amounts change; heat, time and pans do not; "each" amounts do not; bowls follow the people.
const ING = [
  { item: 'bell peppers, sliced', amount: '2 medium' }, { item: 'onion, sliced', amount: '1 medium' },
  { item: 'tomato, diced', amount: '1 large' }, { item: 'lime', amount: '2 medium' }, { item: 'Eggs', amount: '2' },
]
const S = (s, f, from, to) => scaleStep(s, f, from, to, ING)
assert.equal(S('Heat oven to 400°F. Line a 9x13 pan with foil. Bake 12 to 15 minutes.', 2, 2, 4), 'Heat oven to 400°F. Line a 9x13 pan with foil. Bake 12 to 15 minutes.')
assert.equal(S('Cook 1 lb chicken with 1 tsp cumin for 6 minutes.', 2, 3, 6), 'Cook 2 lb chicken with 2 tsp cumin for 6 minutes.')
assert.equal(S('Add 2 peppers and 1 onion. Cook 8 minutes.', 2, 3, 6), 'Add 4 peppers and 2 onions. Cook 8 minutes.')
assert.equal(S('Add 2 peppers and 1 onion. Cook 8 minutes.', 0.5, 4, 2), 'Add 1 pepper and ½ onion. Cook 8 minutes.')
assert.equal(S('Serve in 3 bowls with 2 tbsp yogurt each.', 2, 3, 6), 'Serve in 6 bowls with 2 tbsp yogurt each.')
assert.equal(S('Warm 2 cups brown rice. Put ½ cup in each of 4 bowls.', 0.5, 4, 2), 'Warm 1 cup brown rice. Put ½ cup in each of 2 bowls.')
assert.equal(S('Top with 1 diced tomato and the juice of 2 limes.', 1.5, 4, 6), 'Top with 1½ diced tomatoes and the juice of 3 limes.')
assert.equal(S('Whisk 2 eggs in 1 large bowl. Use 2 large pans.', 2, 1, 2), 'Whisk 4 eggs in 1 large bowl. Use 2 large pans.')
assert.equal(S('Divide among 4 plates.', 0.25, 4, 1), 'Divide among 1 plate.')
assert.equal(S('Cut into 8 slices. Simmer 5 minutes until the onion softens.', 2, 2, 4), 'Cut into 8 slices. Simmer 5 minutes until the onion softens.')
assert.equal(S('Stir in 2 tablespoons of water.', 0.5, 2, 1), 'Stir in 1 tbsp of water.')

// Cost: one jar of spice or bottle of oil still covers it; meat by the pound and cans cost more; a carton of eggs covers it.
assert.equal(packsFor({ item: 'ground cumin', amount: '1 tsp' }, 3), 1)
assert.equal(packsFor({ item: 'Olive oil', amount: '1 tbsp' }, 3), 1)
assert.equal(packsFor({ item: 'chicken breast', amount: '1 lb' }, 2), 2)
assert.equal(packsFor({ item: 'chicken breast', amount: '1 lb' }, 0.5), 1)
assert.equal(packsFor({ item: 'black beans, no salt added', amount: '1 can (15 oz)' }, 1.5), 2)
assert.equal(packsFor({ item: 'black beans, no salt added', amount: '1 can (15 oz)' }, 0.5), 1)
assert.equal(packsFor({ item: 'Lemon', amount: '1' }, 2), 2)
assert.equal(packsFor({ item: 'Eggs', amount: '2' }, 5), 1)
assert.equal(packsFor({ item: 'Apples, cored and sliced', amount: '2' }, 2), 2)
assert.equal(packsFor({ item: 'baby spinach', amount: '3 cups' }, 3), 1)

// A whole recipe
const r = {
  id: 'x', title: 'Taco bowl', servings: 3, minutes: 25, sodiumMg: 120, carbsG: 30,
  ingredients: [{ item: 'chicken breast, sliced thin', amount: '1 lb', price: 5 }, { item: 'ground cumin', amount: '1 tsp', price: 2.5 }, { item: 'no-salt-added pinto beans', amount: '1 can (15 oz)', price: 1.19 }],
  steps: ['Cook 1 lb chicken with 1 tsp cumin for 6 minutes.', 'Stir in 1 can pinto beans.', 'Serve in 3 bowls.'],
}
assert.equal(scaleRecipe(r, 3), r) // the recipe's own number: the very same object
assert.equal(scaleRecipe(r, null), r)
const six = scaleRecipe(r, 6)
assert.equal(six.servings, 6)
assert.equal(six.scaledFrom, 3)
assert.equal(six.sodiumMg, 120) // per serving: never changes
assert.deepEqual(six.ingredients.map((i) => i.amount), ['2 lb', '2 tsp', '2 cans (15 oz)'])
assert.deepEqual(six.ingredients.map((i) => i.packs || 1), [2, 1, 2])
assert.deepEqual(six.ingredients.map((i) => i.item), r.ingredients.map((i) => i.item)) // names stay, so "I have it" still matches
assert.deepEqual(six.steps, ['Cook 2 lb chicken with 2 tsp cumin for 6 minutes.', 'Stir in 2 cans pinto beans.', 'Serve in 6 bowls.'])
assert.equal(r.ingredients[0].amount, '1 lb') // the saved recipe is untouched

console.log('cooking-for tests passed')

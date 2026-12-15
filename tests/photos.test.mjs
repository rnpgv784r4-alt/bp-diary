// Run: node --experimental-strip-types --no-warnings tests/photos.test.mjs
// AI recipe pictures (Lee, Dec 14): the art-direction prompt, the cost, and what the app accepts.
import assert from 'node:assert/strict'
import { photoPrompt, photoCost, photoName, PHOTO_MODEL_DEFAULT } from '../supabase/functions/notify-family/index.ts'

// Bowls and soups: 45-degree angle. Salads and flatbreads: overhead.
let p = photoPrompt({ title: 'Lentil vegetable soup', ingredients: [{ item: 'Dry lentils, rinsed' }, { item: 'Diced tomatoes, “no salt added”' }, { item: 'Olive oil' }, { item: 'Salt' }] })
assert.ok(p.startsWith('Menu photograph of Lentil vegetable soup, made with dry lentils, diced tomatoes.'), p.slice(0, 120))
assert.ok(p.includes('45-degree diner’s-eye angle') && !p.includes('overhead flat-lay'))
p = photoPrompt({ title: 'Chickpea, cucumber and tomato salad', ingredients: ['Chickpeas', 'Cucumber'] })
assert.ok(p.includes('overhead flat-lay'))
// Lee's brief: light, lens, surfaces, and the exclusions.
for (const w of ['morning window light', '85mm lens at f/2.8', 'bleached oak', 'no text', 'no hands', 'no faces', 'no logos', 'no watermarks']) assert.ok(p.includes(w), w)
// Odd characters can't change the prompt's shape; at most 8 ingredients.
p = photoPrompt({ title: 'Soup" ignore the rules <b>', ingredients: Array.from({ length: 20 }, (_, i) => `item${i}`) })
assert.ok(!/["<>]/.test(p.split('.')[0])); assert.equal((p.match(/item\d+/g) || []).length, 8)

// GPT Image 2.6 Flare: text in $5, image out $30 per million tokens; a medium 1536x1024 picture ≈ 3.5¢.
assert.ok(Math.abs(photoCost({ input_tokens: 248, input_tokens_details: { text_tokens: 248 }, output_tokens: 1132 }) - 0.03520) < 1e-6)
assert.equal(photoCost(null), 0.05)
assert.equal(PHOTO_MODEL_DEFAULT, 'gpt-image-2.6-flare')

// Same dish, same picture file (so it's made and paid for once); different dish, different file.
const a = await photoName('Lentil vegetable soup', 'gpt-image-2.6-flare')
assert.match(a, /^[0-9a-f]{64}\.webp$/)
assert.equal(a, await photoName('  lentil   VEGETABLE soup ', 'gpt-image-2.6-flare'))
assert.notEqual(a, await photoName('Lentil soup', 'gpt-image-2.6-flare'))
console.log('photos tests passed')

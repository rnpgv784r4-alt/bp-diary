// Run: node --experimental-strip-types --no-warnings tests/credits.test.mjs
// AI credits (Lee, Dec 14): what each AI answer costs, and the morning notice.
import assert from 'node:assert/strict'
import { aiCost, creditsMessage } from '../supabase/functions/notify-family/index.ts'

// Sonnet 5.5: $2 per million input tokens, $10 per million output tokens.
assert.equal(aiCost('claude-sonnet-5-5', { input_tokens: 1_000_000, output_tokens: 0 }), 2)
assert.equal(aiCost('claude-sonnet-5-5', { input_tokens: 0, output_tokens: 1_000_000 }), 10)
// A typical label scan: ~1,600 input tokens (photo + prompt), ~300 output → under a penny.
const scan = aiCost('claude-sonnet-5-5-20261001', { input_tokens: 1600, output_tokens: 300 })
assert.ok(Math.abs(scan - 0.0062) < 1e-9, String(scan))
// Cache reads and writes count too; unknown models are priced as Sonnet; junk counts as 0.
assert.equal(aiCost('claude-sonnet-5-5', { cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 1_000_000 }), 2.6)
assert.equal(aiCost('something-new', { input_tokens: 1_000_000 }), 2)
assert.equal(aiCost('claude-sonnet-5-5', { input_tokens: -5, output_tokens: 'x' }), 0)
assert.equal(aiCost('claude-opus-5', { input_tokens: 1_000_000 }), 5)

// The morning notice.
let m = creditsMessage({ balance: 14.2, low_at: 5, yesterday: 0.35, kinds: { scan: 2, recipes: 1 }, days_left: 40 })
assert.equal(m.title, '💳 AI credits: about $14.20 left')
assert.equal(m.body, 'Used $0.35 yesterday (2 label scans, 1 recipe batch). At this pace, about 40 days left.')
assert.equal(m.type, 'family'); assert.equal(m.tag, 'bp-credits'); assert.equal(m.url, './?credits=open')

// Low: a warning and where to buy.
m = creditsMessage({ balance: 3.1, low_at: 5, yesterday: 0, kinds: {}, days_left: 9 })
assert.equal(m.title, '⚠️ AI credits low: about $3.10 left')
assert.equal(m.body, 'Used $0.00 yesterday. At this pace, about 9 days left. Time to buy more at platform.claude.com.')

// Estimate below zero shows $0.00; one day is "day".
m = creditsMessage({ balance: -0.4, low_at: 5, yesterday: 0.5, kinds: { review: 1 }, days_left: 1 })
assert.equal(m.title, '⚠️ AI credits low: about $0.00 left')
assert.ok(m.body.includes('(1 medicine check)') && m.body.includes('about 1 day left'))

// No balance typed yet.
m = creditsMessage({ balance: null, low_at: 5, yesterday: 0.02, kinds: { diet: 1 }, days_left: null })
assert.equal(m.title, '💳 AI credits: balance not set yet')
assert.ok(m.body.startsWith('Used $0.02 yesterday (1 diet note).'))

// Test messages say so.
assert.ok(creditsMessage({ balance: 10, low_at: 5, yesterday: 0, kinds: {} }, true).title.startsWith('Test: '))
assert.equal(creditsMessage(null), null)

console.log('credits tests passed')

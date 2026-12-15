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
assert.equal(aiCost('claude-sonnet-5-5', { cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 1_000_000 }), 2.7)
assert.equal(aiCost('something-new', { input_tokens: 1_000_000 }), 2)
assert.equal(aiCost('claude-sonnet-5-5', { input_tokens: -5, output_tokens: 'x' }), 0)
assert.equal(aiCost('claude-opus-5', { input_tokens: 1_000_000 }), 5)

// The morning notice: Claude and OpenAI each estimated (Lee, Dec 15).
let m = creditsMessage({ balance: 14.2, low_at: 5, openai_balance: 7.01, openai_low_at: 3, yesterday: 0.35, openai_yesterday: 0.07,
  kinds: { scan: 2, recipes: 1, photo: 2 } })
assert.equal(m.title, '💳 AI credits: Claude $14.20 · OpenAI $7.01 left')
assert.equal(m.body, 'Used $0.42 yesterday (2 label scans, 1 recipe batch, 2 recipe pictures).')
assert.equal(m.type, 'family'); assert.equal(m.tag, 'bp-credits'); assert.equal(m.url, './?credits=open')

// One low: asks him to approve that company's top-up (nothing is bought automatically).
m = creditsMessage({ balance: 3.1, low_at: 5, topup: 20, openai_balance: 6, openai_low_at: 3, yesterday: 0, kinds: {} })
assert.equal(m.title, '⚠️ Approve AI credits: Claude about $3.10 left')
assert.equal(m.body, 'Tap to approve adding $20.00 for Claude. Used $0.00 yesterday.')

// Both low; an estimate below zero shows $0.00.
m = creditsMessage({ balance: -0.4, low_at: 5, openai_balance: 1, openai_low_at: 3, openai_topup: 10, yesterday: 0.5, kinds: { review: 1 } })
assert.equal(m.title, '⚠️ Approve AI credits: Claude and OpenAI are low')
assert.ok(m.body.startsWith('Tap to approve adding $20.00 for Claude and $10.00 for OpenAI.'), m.body)
m = creditsMessage({ balance: -0.4, low_at: 5, openai_balance: 8, yesterday: 0, kinds: {} })
assert.equal(m.title, '⚠️ Approve AI credits: Claude about $0.00 left')

// A balance not typed yet.
m = creditsMessage({ balance: 9, low_at: 5, openai_balance: null, yesterday: 0.02, kinds: { diet: 1 } })
assert.equal(m.title, '💳 AI credits: Claude $9.00 left')
assert.equal(m.body, 'Used $0.02 yesterday (1 diet note). Type your OpenAI balance in BP Diary → Me → AI credits.')
assert.equal(creditsMessage({ balance: null, openai_balance: null, yesterday: 0, kinds: {} }).title, '💳 AI credits: balances not set yet')

// Test messages say so.
assert.ok(creditsMessage({ balance: 10, low_at: 5, yesterday: 0, kinds: {} }, true).title.startsWith('Test: '))
assert.ok(creditsMessage({ balance: 1, low_at: 5, yesterday: 0, kinds: {} }, true).title.startsWith('Test: ⚠️'))
assert.equal(creditsMessage(null), null)

console.log('credits tests passed')

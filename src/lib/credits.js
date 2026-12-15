import { supabase } from './supabase.js'
import { creditsSubscription, creditsEndpoint } from './push.js'

/*
 * AI credits (Lee, Dec 14, 2026). The pill-bottle scan and the recipe helpers are paid from prepaid Anthropic
 * credits. Anthropic can't tell an app the balance, so the server writes down what each AI answer cost; Lee types
 * the balance from his Billing page (and any purchase), and the app shows "about $X left". Every morning his device
 * gets the same as a notification. Only a device holding the private credits key sees any of this (the key is
 * typed once: tap "App version" at the bottom of Me 5 times). It is never stored in the repo.
 */
export const CREDITS_KEY = 'bpdiary.credits.key'
export const BILLING_URL = 'https://platform.claude.com/settings/billing'
export const OPENAI_BILLING_URL = 'https://platform.openai.com/settings/organization/billing/overview'
export const UNLOCK_EVENT = 'bpdiary:credits-unlock'

export const readCreditsKey = () => { try { return localStorage.getItem(CREDITS_KEY) || '' } catch { return '' } }
export const saveCreditsKey = (k) => { try { k ? localStorage.setItem(CREDITS_KEY, k) : localStorage.removeItem(CREDITS_KEY) } catch { /* private mode */ } }
export const cleanKey = (k) => String(k || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 80)

/** Today on this device, as 2026-12-14. */
export const today = (d = new Date()) => {
  // Chicago's date, like the morning notice, even on a trip (Dec 15).
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d) } catch {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
}

function fail(m) { return Object.assign(new Error(m), { kind: 'credits' }) }
async function call(fn, args) {
  if (!supabase) throw fail('The server isn’t set up in this copy of BP Diary.')
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw fail(error.code === 'PGRST202' ? 'The server hasn’t been updated for AI credits yet.' : 'Couldn’t reach the server. Try again.')
  return data
}

/** Numbers for the card, or null if the key is wrong. */
export const creditsStatus = (key, endpoint) => call('bp_credits_status', { p_key: key, p_day: today(), p_endpoint: endpoint || '' })
/** "My balance is $X" (add = false) or "I bought $X" (add = true). */
export const setCredits = (key, amount, add) => call('bp_credits_set', { p_key: key, p_amount: amount, p_add: add, p_day: today() })
export const setLowAt = (key, low) => call('bp_credits_low', { p_key: key, p_low: low })

/*
 * Both companies (Lee, Dec 15): Claude (label scan, recipes) and OpenAI (recipe pictures) each keep their own
 * estimated balance. Neither lets an app read the balance or buy credits, so when one runs low the card asks him to
 * approve a top-up: Approve opens that company's Billing page (his card is saved there; he confirms the purchase),
 * and when he comes back, "Yes, it went through" adds it here. No automatic refills.
 */
export const COMPANIES = {
  claude: { name: 'Claude', what: 'label scan and recipes', url: BILLING_URL, balance: 'balance', setAt: 'set_at', low: 'low_at', lowDefault: 5,
    days: 'days_left', topup: 'topup', topupDefault: 20, month: 'claude_month' },
  openai: { name: 'OpenAI', what: 'recipe pictures', url: OPENAI_BILLING_URL, balance: 'openai_balance', setAt: 'openai_set_at', low: 'openai_low_at', lowDefault: 3,
    days: 'openai_days_left', topup: 'openai_topup', topupDefault: 10, month: 'photos_month' },
}
/** One company's numbers from the server's answer: { left, isLow, days, topup, lowAt, setAt, month }. */
export function companyState(n, id) {
  const c = COMPANIES[id]
  const left = n?.[c.balance] == null ? null : Number(n[c.balance])
  const lowAt = Number(n?.[c.low] ?? c.lowDefault)
  return { left, lowAt, isLow: left != null && left <= lowAt, days: n?.[c.days] ?? null,
    topup: Number(n?.[c.topup] ?? c.topupDefault), setAt: n?.[c.setAt] || null, month: Number(n?.[c.month] || 0) }
}
/** "The Billing page says $X" (add = false) or "I added $X" (add = true), for 'claude' or 'openai'. */
export const setCreditsFor = (key, company, amount, add) =>
  call('bp_credits_set_for', { p_key: key, p_company: company, p_amount: amount, p_add: add, p_day: today() })
/** Warn below and/or the amount to approve; null leaves it as it is. */
export const setLimitsFor = (key, company, { low = null, topup = null } = {}) =>
  call('bp_credits_low_for', { p_key: key, p_company: company, p_low: low, p_topup: topup })

/** A top-up he approved and is finishing on the Billing page: { company, amount, at }. Kept on this device. */
const PENDING = 'bpdiary.credits.pending'
export const readPending = () => {
  try {
    const x = JSON.parse(localStorage.getItem(PENDING) || 'null')
    return x && COMPANIES[x.company] && x.amount > 0 && Date.now() - x.at < 14 * 86400000 ? x : null // kept 2 weeks, so a purchase is never quietly lost
  } catch { return null }
}
export const savePending = (x) => { try { x ? localStorage.setItem(PENDING, JSON.stringify(x)) : localStorage.removeItem(PENDING) } catch { /* private mode */ } }

/** Morning notification on (asks permission; call from a tap) or off for this device. */
export async function creditsNotify(key, on) {
  if (!on) {
    const endpoint = await creditsEndpoint()
    if (!endpoint) return true
    return call('bp_credits_sub', { p_key: key, p_endpoint: endpoint, p_p256dh: '', p_auth: '', p_on: false })
  }
  const sub = await creditsSubscription()
  return call('bp_credits_sub', { p_key: key, p_endpoint: sub.endpoint, p_p256dh: sub.keys?.p256dh, p_auth: sub.keys?.auth, p_on: true })
}

export async function creditsTest(key) {
  if (!supabase) throw fail('The server isn’t set up in this copy of BP Diary.')
  const { data, error } = await supabase.functions.invoke('notify-family', { body: { action: 'credits_test', key } })
  if (error) throw fail('Couldn’t send the test. Try again.')
  return data?.sent || 0
}

/** "$14.20" */
export const money = (x) => `$${Math.max(0, Number(x) || 0).toFixed(2)}`
/** Typed money ("$20", "20.5", "1,000") → number, or null. */
export const parseMoney = (t) => {
  const n = Number(String(t || '').replace(/[$,\s]/g, ''))
  return Number.isFinite(n) && n >= 0 && n <= 100000 && String(t || '').trim() !== '' ? Math.round(n * 100) / 100 : null
}

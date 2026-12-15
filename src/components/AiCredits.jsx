import { useCallback, useEffect, useState } from 'react'
import Fold from './Fold.jsx'
import { btnPrimary, btnSecondary, field } from './ui.js'
import {
  BILLING_URL, UNLOCK_EVENT, cleanKey, creditsNotify, creditsStatus, creditsTest, money, parseMoney,
  readCreditsKey, saveCreditsKey, setCredits, setLowAt,
} from '../lib/credits.js'
import { creditsEndpoint } from '../lib/push.js'

const KIND = { scan: ['label scan', 'label scans'], recipes: ['recipe batch', 'recipe batches'], diet: ['diet note', 'diet notes'],
  review: ['medicine check', 'medicine checks'], facts: ['nutrition check', 'nutrition checks'] }
const kindsText = (k) => Object.entries(k || {}).filter(([, n]) => n > 0).map(([x, n]) => `${n} ${(KIND[x] || [x, x])[n === 1 ? 0 : 1]}`).join(', ')
const shortDate = (iso) => { try { return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }) } catch { return '' } }

/**
 * AI credits (Lee, Dec 14): about how much is left of the prepaid credits that pay for the pill-bottle scan and
 * the recipe helpers, and a notification every morning. Only on a device that has the private credits key
 * (tap "App version" at the bottom of Me 5 times to type it). Everyone else never sees this card.
 */
export default function AiCredits({ toast }) {
  const [key, setKey] = useState(readCreditsKey)
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState('')
  const [n, setN] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [bal, setBal] = useState('')
  const [bought, setBought] = useState('')
  const [low, setLow] = useState('')

  useEffect(() => {
    const open = () => setAsking(true)
    window.addEventListener(UNLOCK_EVENT, open)
    return () => window.removeEventListener(UNLOCK_EVENT, open)
  }, [])

  const load = useCallback(async (k = key) => {
    if (!k) return
    try {
      const s = await creditsStatus(k, await creditsEndpoint())
      if (!s) { setError('This credits key doesn’t work anymore.'); return }
      setN(s); setError(''); setLow(String(Number(s.low_at ?? 5)))
    } catch (e) { setError(e.message) }
  }, [key])
  useEffect(() => {
    load()
    const again = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [load])

  const run = async (fn) => {
    setBusy(true); setError('')
    try { await fn() } catch (e) { setError(e.message || 'Something went wrong. Try again.') } finally { setBusy(false) }
  }

  const unlock = () => run(async () => {
    const k = cleanKey(typed)
    const s = k.length >= 20 ? await creditsStatus(k, await creditsEndpoint()) : null
    if (!s) throw new Error('That key didn’t work. Check it and try again.')
    saveCreditsKey(k); setKey(k); setN(s); setLow(String(Number(s.low_at ?? 5))); setAsking(false); setTyped('')
    toast?.('AI credits added to Me')
  })

  if (asking && !key) {
    return (
      <section aria-labelledby="credits-key-h" className="mb-3 rounded-3xl bg-card/90 p-5 elev" data-testid="credits-unlock">
        <h2 id="credits-key-h" className="m-0 text-xl font-extrabold">AI credits key</h2>
        <p className="m-0 mt-1 text-lg text-ink-soft">For the person who pays for BP Diary’s AI. Type the private key you were given.</p>
        <input aria-label="AI credits key" className={`${field} mt-3 font-mono uppercase`} autoCapitalize="characters" autoComplete="off"
          spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" />
        {error && <p role="alert" className="m-0 mt-2 text-lg font-bold text-s1-ink">{error}</p>}
        <div className="mt-3 space-y-2">
          <button type="button" className={btnPrimary} disabled={busy} onClick={unlock}>Save key</button>
          <button type="button" className={btnSecondary} onClick={() => { setAsking(false); setError('') }}>Cancel</button>
        </div>
      </section>
    )
  }
  if (!key) return null

  const left = n?.balance == null ? null : Number(n.balance)
  const isLow = left != null && left <= Number(n?.low_at ?? 5)
  const summary = !n ? 'Prepaid credits for the label scan and recipes'
    : left == null ? 'Type your balance to start'
      : `About ${money(left)} left${n.notify ? ' · morning notice on' : ''}`

  return (
    <Fold id="me-credits" headingId="me-credits-h" title="AI credits" summary={summary} icon="💳">
      <div className="space-y-4 pt-4" data-testid="ai-credits">
        {error && <p role="alert" className="m-0 rounded-2xl bg-s1-bg p-4 text-lg font-bold text-s1-ink">{error}</p>}
        {n && (
          <div className={`rounded-2xl p-4 ${isLow ? 'bg-due-bg text-due-ink' : 'bg-sunk'}`}>
            {left == null ? (
              <p className="m-0 text-lg font-bold">Type your balance from the Billing page below to start.</p>
            ) : (
              <>
                <p className="m-0 text-base font-bold">{isLow ? '⚠️ Running low' : 'Estimated balance'}</p>
                <p className="m-0 text-[min(2.25rem,10vw)] font-extrabold leading-tight tabular-nums [overflow-wrap:normal]" data-testid="credits-left">About <span className="whitespace-nowrap">{money(left)}</span></p>
                <p className="m-0 mt-1 text-base">
                  {n.days_left != null ? <>At this pace, about <b>{n.days_left} {n.days_left === 1 ? 'day' : 'days'}</b> left. </> : null}
                  Based on the balance you typed on {shortDate(n.set_at)}, minus what BP Diary’s AI used since.
                </p>
              </>
            )}
            <dl className="m-0 mt-3 grid grid-cols-2 gap-2 text-base [overflow-wrap:normal] max-[360px]:grid-cols-1">
              <div><dt className="text-ink-soft">Used today</dt><dd className="m-0 font-bold tabular-nums">{money(n.today)}</dd></div>
              <div><dt className="text-ink-soft">Yesterday</dt><dd className="m-0 font-bold tabular-nums">{money(n.yesterday)}</dd></div>
              <div className="col-span-2 max-[360px]:col-span-1"><dt className="text-ink-soft">Average per day (last 2 weeks)</dt><dd className="m-0 font-bold tabular-nums">{money(n.per_day)}</dd></div>
            </dl>
            {kindsText(n.kinds) && <p className="m-0 mt-2 text-base text-ink-soft">Yesterday: {kindsText(n.kinds)}.</p>}
            {n.photos_count > 0 && (
              <p className="m-0 mt-2 text-base text-ink-soft" data-testid="credits-photos">
                Recipe pictures (OpenAI, paid separately): {money(n.photos_month)} this month, {n.photos_count} {n.photos_count === 1 ? 'picture' : 'pictures'}.
              </p>
            )}
          </div>
        )}

        <div>
          <h3 className="m-0 text-lg font-extrabold">Your balance on the Billing page</h3>
          <p className="m-0 mt-1 text-base text-ink-soft">Check it now and then and type it here, so the estimate stays right.</p>
          <a href={BILLING_URL} target="_blank" rel="noreferrer" className={`${btnSecondary} mt-2 no-underline`}>Open the Billing page</a>
          <div className="mt-2 flex gap-2 max-[360px]:flex-col">
            <input aria-label="Balance in dollars" inputMode="decimal" className={`${field} min-w-0 flex-1 max-[360px]:flex-none`} placeholder="$ 0.00" value={bal} onChange={(e) => setBal(e.target.value)} />
            <button type="button" disabled={busy || parseMoney(bal) == null} className="min-h-12 shrink-0 rounded-2xl bg-brand px-5 text-lg font-bold text-on-brand disabled:opacity-50"
              onClick={() => run(async () => { const s = await setCredits(key, parseMoney(bal), false); if (s) setN({ ...n, ...s }); setBal(''); toast?.('Balance saved') })}>Save</button>
          </div>
        </div>

        <div>
          <h3 className="m-0 text-lg font-extrabold">Bought more credits?</h3>
          <div className="mt-2 flex gap-2 max-[360px]:flex-col">
            <input aria-label="Amount bought in dollars" inputMode="decimal" className={`${field} min-w-0 flex-1 max-[360px]:flex-none`} placeholder="$ 0.00" value={bought} onChange={(e) => setBought(e.target.value)} />
            <button type="button" disabled={busy || !parseMoney(bought)} className="min-h-12 shrink-0 rounded-2xl bg-brand px-5 text-lg font-bold text-on-brand disabled:opacity-50"
              onClick={() => run(async () => { const s = await setCredits(key, parseMoney(bought), true); if (s) setN({ ...n, ...s }); setBought(''); toast?.('Added') })}>Add</button>
          </div>
        </div>

        <div>
          <h3 className="m-0 text-lg font-extrabold">Morning notification</h3>
          <p className="m-0 mt-1 text-base text-ink-soft">Every morning at about 7 AM: how much is left and what was used yesterday.</p>
          {n?.notify ? (
            <div className="mt-2 space-y-2">
              <p className="m-0 rounded-2xl bg-ok-bg p-3 text-lg font-bold text-ok-ink">✓ On for this device</p>
              <button type="button" className={btnSecondary} disabled={busy}
                onClick={() => run(async () => { const sent = await creditsTest(key); toast?.(sent ? 'Test sent' : 'No device to send to yet') })}>Send a test to this device</button>
              <button type="button" className="block min-h-12 w-full text-lg font-semibold text-ink-soft underline underline-offset-4" disabled={busy}
                onClick={() => run(async () => { await creditsNotify(key, false); setN({ ...n, notify: false }) })}>Turn off</button>
            </div>
          ) : (
            <button type="button" className={`${btnPrimary} mt-2`} disabled={busy}
              onClick={() => run(async () => { await creditsNotify(key, true); setN({ ...n, notify: true }); toast?.('Morning notification on') })}>Turn on</button>
          )}
        </div>

        <div>
          <h3 className="m-0 text-lg font-extrabold">Warn me when it’s below</h3>
          <div className="mt-2 flex gap-2 max-[360px]:flex-col">
            <input aria-label="Warn below, in dollars" inputMode="decimal" className={`${field} min-w-0 flex-1 max-[360px]:flex-none`} value={low} onChange={(e) => setLow(e.target.value)} />
            <button type="button" disabled={busy || parseMoney(low) == null} className="min-h-12 shrink-0 rounded-2xl border-2 border-line-strong bg-card px-4 text-lg font-bold disabled:opacity-50"
              onClick={() => run(async () => { await setLowAt(key, parseMoney(low)); setN({ ...n, low_at: parseMoney(low) }); toast?.('Saved') })}>Save</button>
          </div>
        </div>

        <p className="m-0 text-base text-ink-soft">
          An estimate: BP Diary adds up what each AI answer cost (Claude Sonnet 5.5: $2 per million tokens in, $10 out).
          The Billing page has the exact number.
        </p>
        <button type="button" className="block min-h-12 w-full text-base font-semibold text-ink-soft underline underline-offset-4"
          onClick={() => { if (window.confirm('Remove AI credits from this device? You can add it back with the key.')) { saveCreditsKey(''); setKey(''); setN(null) } }}>
          Remove AI credits from this device
        </button>
      </div>
    </Fold>
  )
}

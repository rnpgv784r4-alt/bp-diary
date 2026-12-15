import { useCallback, useEffect, useState } from 'react'
import Fold from './Fold.jsx'
import { btnPrimary, btnSecondary, field } from './ui.js'
import {
  COMPANIES, UNLOCK_EVENT, cleanKey, companyState, creditsNotify, creditsStatus, creditsTest, money, parseMoney,
  readCreditsKey, readPending, saveCreditsKey, savePending, setCreditsFor, setLimitsFor,
} from '../lib/credits.js'
import { creditsEndpoint } from '../lib/push.js'

const KIND = { scan: ['label scan', 'label scans'], recipes: ['recipe batch', 'recipe batches'], diet: ['diet note', 'diet notes'],
  review: ['medicine check', 'medicine checks'], facts: ['nutrition check', 'nutrition checks'], photo: ['recipe picture', 'recipe pictures'] }
const kindsText = (k) => Object.entries(k || {}).filter(([, n]) => n > 0).map(([x, n]) => `${n} ${(KIND[x] || [x, x])[n === 1 ? 0 : 1]}`).join(', ')
const shortDate = (iso) => { try { return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }) } catch { return '' } }

const smallBtn = 'min-h-12 shrink-0 rounded-2xl border-2 border-line-strong bg-card px-4 text-lg font-bold disabled:opacity-50'

/** One amount box with its button. */
function MoneyRow({ label, value, onChange, button, onSave, busy, testid }) {
  return (
    <div className="mt-2 flex gap-2 max-[360px]:flex-col">
      <input aria-label={label} inputMode="decimal" className={`${field} min-w-0 flex-1 max-[360px]:flex-none`} placeholder="$ 0.00"
        value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid} />
      <button type="button" disabled={busy || parseMoney(value) == null} className={smallBtn} onClick={onSave}>{button}</button>
    </div>
  )
}

/**
 * One company's estimated balance (Lee, Dec 15). When it's low: "Approve adding $20" opens that company's Billing
 * page, where his saved card buys it once he confirms; back here, "Yes, it went through" adds it. Nothing is ever
 * bought without him.
 */
function Company({ id, n, keyVal, setN, run, busy, toast, pending, setPending }) {
  const c = COMPANIES[id]
  const st = companyState(n, id)
  const [open, setOpen] = useState(false)
  const [bal, setBal] = useState('')
  const [low, setLow] = useState(String(st.lowAt))
  const [topup, setTopup] = useState(String(st.topup))
  const mine = pending?.company === id ? pending : null
  const approve = () => {
    const p = { company: id, amount: st.topup, at: Date.now() }
    savePending(p); setPending(p)
    window.open(c.url, '_blank', 'noopener')
  }
  const confirm = (yes) => run(async () => {
    if (yes) { const s = await setCreditsFor(keyVal, id, mine.amount, true); if (!s) throw new Error('That didn’t save. Try again.'); setN({ ...n, ...s }) }
    savePending(null); setPending(null)
    toast?.(yes ? `Added ${money(mine.amount)} to ${c.name}` : 'Nothing added')
  })
  const tone = st.isLow ? 'bg-due-bg text-due-ink' : 'bg-sunk'
  return (
    <div className={`rounded-2xl p-4 ${tone}`} data-testid={`credits-${id}`}>
      <p className="m-0 text-lg font-extrabold">{c.name} <span className="text-base font-semibold opacity-80">({c.what})</span></p>
      {st.left == null ? (
        <>
          <p className="m-0 mt-1 text-lg">Type the balance from {c.name}’s Billing page to start.</p>
          <a href={c.url} target="_blank" rel="noreferrer" className={`${btnSecondary} mt-2 no-underline`}>Open {c.name} Billing</a>
          <MoneyRow label={`${c.name} balance in dollars`} value={bal} onChange={setBal} button="Save" busy={busy} testid={`credits-${id}-start`}
            onSave={() => run(async () => { const s = await setCreditsFor(keyVal, id, parseMoney(bal), false); if (s) setN({ ...n, ...s }); setBal(''); toast?.('Balance saved') })} />
        </>
      ) : (
        <>
          {st.isLow && <p className="m-0 mt-1 text-base font-bold">⚠️ Running low</p>}
          <p className="m-0 text-[min(2.25rem,10vw)] font-extrabold leading-tight tabular-nums [overflow-wrap:normal]" data-testid={`credits-${id}-left`}>
            About <span className="whitespace-nowrap">{money(st.left)}</span> left
          </p>
          <p className="m-0 mt-1 text-base">
            {st.days != null ? <>At this pace, about <b>{st.days} {st.days === 1 ? 'day' : 'days'}</b>. </> : null}
            {money(st.month)} used this month.
          </p>
          {mine ? (
            <div className="mt-3 rounded-2xl bg-card p-4 text-ink" data-testid={`credits-${id}-pending`}>
              <p className="m-0 text-lg font-bold">Did the {money(mine.amount)} go through?</p>
              <p className="m-0 mt-1 text-base">On {c.name}’s Billing page, buy {money(mine.amount)} of credits with your saved card. Then come back here.</p>
              <div className="mt-3 space-y-2">
                <button type="button" className={btnPrimary} disabled={busy} onClick={() => confirm(true)} data-testid={`credits-${id}-yes`}>Yes, add {money(mine.amount)}</button>
                <button type="button" className={btnSecondary} disabled={busy} onClick={() => confirm(false)}>No, I didn’t buy it</button>
                <a href={c.url} target="_blank" rel="noreferrer" className="block min-h-12 pt-3 text-center text-lg font-semibold text-sage-ink underline underline-offset-4">Open {c.name} Billing again</a>
              </div>
            </div>
          ) : st.isLow ? (
            <button type="button" className={`${btnPrimary} mt-3`} onClick={approve} data-testid={`credits-${id}-approve`}>Approve adding {money(st.topup)}</button>
          ) : (
            <button type="button" className="mt-1 block min-h-12 text-left text-lg font-semibold text-sage-ink underline underline-offset-4" onClick={approve}
              data-testid={`credits-${id}-approve`}>Add {money(st.topup)} now</button>
          )}
          <button type="button" className="block min-h-12 text-left text-base font-semibold underline underline-offset-4 opacity-80" aria-expanded={open}
            onClick={() => setOpen((x) => !x)}>{open ? 'Hide settings' : 'Settings and corrections'}</button>
          {open && (
            <div className="mt-1 space-y-4 rounded-2xl bg-card p-4 text-ink">
              <p className="m-0 text-base text-ink-soft">Based on the balance set {shortDate(st.setAt)}, minus what BP Diary used since.</p>
              <div>
                <p className="m-0 text-lg font-bold">Warn me below</p>
                <MoneyRow label={`Warn below, ${c.name}, in dollars`} value={low} onChange={setLow} button="Save" busy={busy}
                  onSave={() => run(async () => { if (!await setLimitsFor(keyVal, id, { low: parseMoney(low) })) throw new Error('That didn’t save. Try again.'); setN({ ...n, [c.low]: parseMoney(low) }); toast?.('Saved') })} />
              </div>
              <div>
                <p className="m-0 text-lg font-bold">Amount to approve each time</p>
                <MoneyRow label={`Amount to approve, ${c.name}, in dollars`} value={topup} onChange={setTopup} button="Save" busy={busy}
                  onSave={() => run(async () => { if (!await setLimitsFor(keyVal, id, { topup: parseMoney(topup) })) throw new Error('At least $5. Try again.'); setN({ ...n, [c.topup]: parseMoney(topup) }); toast?.('Saved') })} />
              </div>
              <div>
                <p className="m-0 text-lg font-bold">Correct the balance</p>
                <p className="m-0 text-base text-ink-soft">Only if the Billing page shows something different.</p>
                <MoneyRow label={`${c.name} balance in dollars`} value={bal} onChange={setBal} button="Save" busy={busy}
                  onSave={() => run(async () => { const s = await setCreditsFor(keyVal, id, parseMoney(bal), false); if (s) setN({ ...n, ...s }); setBal(''); toast?.('Balance saved') })} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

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
  const [pending, setPending] = useState(readPending)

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
      setN(s); setError('')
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
    saveCreditsKey(k); setKey(k); setN(s); setAsking(false); setTyped('')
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

  const cl = companyState(n, 'claude')
  const oa = companyState(n, 'openai')
  const lowOnes = [['Claude', cl], ['OpenAI', oa]].filter(([, x]) => x.isLow).map(([name]) => name)
  const summary = !n ? 'Prepaid credits for the label scan, recipes and pictures'
    : lowOnes.length ? `⚠️ ${lowOnes.join(' and ')} running low`
      : cl.left == null || oa.left == null ? 'Type your balances to start'
        : `Claude ${money(cl.left)} · OpenAI ${money(oa.left)}${n.notify ? ' · morning notice on' : ''}`
  const yday = Number(n?.yesterday || 0) + Number(n?.openai_yesterday || 0)

  return (
    <Fold id="me-credits" headingId="me-credits-h" title="AI credits" summary={summary} icon="💳">
      <div className="space-y-4 pt-4" data-testid="ai-credits">
        {error && <p role="alert" className="m-0 rounded-2xl bg-s1-bg p-4 text-lg font-bold text-s1-ink">{error}</p>}
        {n && ['claude', 'openai'].map((id) => (
          <Company key={id} id={id} n={n} keyVal={key} setN={setN} run={run} busy={busy} toast={toast} pending={pending} setPending={setPending} />
        ))}
        {n && (
          <dl className="m-0 grid grid-cols-2 gap-2 px-1 text-base [overflow-wrap:normal] max-[360px]:grid-cols-1">
            <div><dt className="text-ink-soft">Used today</dt><dd className="m-0 font-bold tabular-nums">{money(Number(n.today || 0) + Number(n.openai_today || 0))}</dd></div>
            <div><dt className="text-ink-soft">Yesterday</dt><dd className="m-0 font-bold tabular-nums">{money(yday)}</dd></div>
            {kindsText(n.kinds) && <div className="col-span-2 max-[360px]:col-span-1"><dt className="text-ink-soft">Yesterday’s AI</dt><dd className="m-0">{kindsText(n.kinds)}</dd></div>}
          </dl>
        )}

        <div>
          <h3 className="m-0 text-lg font-extrabold">Morning notification</h3>
          <p className="m-0 mt-1 text-base text-ink-soft">Every morning at about 7 AM: what’s left at Claude and OpenAI, and what was used yesterday. If one is low, it asks you to approve adding more.</p>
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

        <p className="m-0 text-base text-ink-soft">
          Estimates: BP Diary adds up what each AI answer cost (Claude Sonnet 5.5: $2 per million tokens in, $10 out; about
          3.5¢ a picture). Each Billing page has the exact number. Nothing is ever bought without your OK.
        </p>
        <button type="button" className="block min-h-12 w-full text-base font-semibold text-ink-soft underline underline-offset-4"
          onClick={() => { if (window.confirm('Remove AI credits from this device? You can add it back with the key.')) { saveCreditsKey(''); setKey(''); setN(null) } }}>
          Remove AI credits from this device
        </button>
      </div>
    </Fold>
  )
}

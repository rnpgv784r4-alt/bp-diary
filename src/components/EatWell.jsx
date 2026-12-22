import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { medsOf } from '../lib/meds.js'
import {
  ALLERGIES, CONDITIONS, PLANS, STARTER_RECIPES, planOf, cleanRecipe, dietOf, dietProblem, fetchWeeklyRecipes, findStores, groupedList, readDiet,
  basisLines, combineRecipes, tidyRecipe, costOf, fetchPrices, weekPlanOf, hasItem, itemKey, medRules, money, otherAllergies, pantryItems, priceOf, recipeNote, recipeProblem, recipesOf, shoppingText, weekOf,
  SEARCHES_PER_DAY, searchesLeft, MEALS, MEAL_KEYS, PER_MEAL, favRecipesOf, mealOf, mealShelf, rotateRecipes, haveFor, swappedOf, factRows, hasFacts, aboutLine, cleanAge, cleanSex,
} from '../lib/recipes.js'
import Fold from './Fold.jsx'
import CheatMeals from './CheatMeals.jsx'
import { reviewFlagsOf } from '../lib/medReview.js'
import { mealIconSrc, photosOf } from '../lib/recipePhotos.js'
import { makeRecipePdf } from '../lib/recipePdf.js'
import { SHARED_EVENT, recipeIdIn, shareRecipeLink } from '../lib/sharedRecipe.js'
import { deliverPdf, isTouchPhone } from '../lib/share.js'
import { dayKey } from '../lib/dates.js'
import { COOK_MAX, COOK_MIN, readCookFor, saveCookFor, scaleRecipe } from '../lib/scale.js'
import { CheckIcon, ChevronIcon, ShareIcon, PrintIcon, SparkleIcon } from './Icons.jsx'
import Sheet from './Sheet.jsx'
import { btnPrimary, btnSecondary, field } from './ui.js'

const RETRY_MS = 6 * 3600000 // after a failed weekly request, wait before asking again
const STEPS = ['health', 'meds', 'store']
const linkBtn = 'min-h-12 w-full text-lg font-bold text-brand-ink underline underline-offset-4'

/**
 * Meals tab (Eat Well). First time: a 3-step setup (health needs and allergies → medicines → store).
 * Then, top to bottom: what the recipes fit → this week's shopping list → recipes by meal (Favorites, Breakfast,
 * Lunch, Dinner, Snacks, Desserts; 4 new for each meal every week) → cook with what you have.
 * Every recipe is checked against her medicines and health needs; risky ones are left out.
 */
/** Typed in the search box, this gives back today's searches (asked for by Lee, Dec 9). */
const SEARCH_RESET_WORD = 'soccer'

/** Public-domain example photos, by recipe id (filled in the background; see recipePhotos.js). */
const PhotoCtx = createContext({})

/** A Meals category illustration made by AI (Lee, Dec 14: the emoji looked too generic); the emoji if it can’t load. */
function MealIcon({ meal }) {
  const [failed, setFailed] = useState(false)
  const src = mealIconSrc(meal.key)
  if (!src || failed) return meal.icon
  return <img src={src} alt="" width="56" height="56" decoding="async" data-testid={`meal-icon-${meal.key}`}
    className="block size-[min(3.25rem,13vw)] object-contain" onError={() => setFailed(true)} />
}

export default function EatWell({ settings, setSettings, readOnly, who, creds, toast, onDoctor, picks, myFollowerId, onPick, onDropPick, openId, onOpened, readings, onLog }) {
  const meds = medsOf(settings)
  const { rules } = medRules(meds)
  const diet = dietOf(settings)
  const store = settings.store || null
  const setupDone = settings.mealsSetup === 'done'
  const [editing, setEditing] = useState(false)

  if (!readOnly && (!setupDone || editing)) {
    return (
      <MealsSetup settings={settings} setSettings={setSettings} meds={meds} rules={rules} diet={diet} store={store} creds={creds}
        editing={editing} onDoctor={onDoctor} onDone={() => { setEditing(false); window.scrollTo(0, 0) }} />
    )
  }
  return (
    <MealsHome settings={settings} setSettings={setSettings} readOnly={readOnly} who={who} creds={creds} toast={toast}
      picks={picks} myFollowerId={myFollowerId} onPick={onPick} onDropPick={onDropPick} openId={openId} onOpened={onOpened}
      readings={readings} onLog={onLog}
      meds={meds} rules={rules} diet={readOnly && !settings.mealsShared ? { ...diet, plan: 'none', conditions: [], allergies: [], other: [], avoid: [] } : diet} store={store}
      onChange={() => { setEditing(true); window.scrollTo(0, 0) }} />
  )
}

// ------------------------------------------------------------------ setup ----
function MealsSetup({ settings, setSettings, meds, rules, diet, store, creds, editing, onDoctor, onDone }) {
  const first = editing ? 0 : !diet.answered ? 0 : !settings.mealsMedsChecked ? 1 : 2
  const [step, setStep] = useState(first)
  const h = useRef(null)
  useEffect(() => { h.current?.focus() }, [step])
  const next = () => setStep((n) => n + 1)
  const finish = () => { setSettings((s) => ({ ...s, mealsSetup: 'done' })); onDone() }

  return (
    <section aria-labelledby="setup-h">
      <p className="intro-ink m-0 text-lg font-bold text-ink-soft">{editing ? 'Change Meals settings' : 'Set up Meals'} · Step {step + 1} of 3</p>
      <div className="mb-4 mt-2 flex gap-2" aria-hidden="true">
        {STEPS.map((k, i) => <span key={k} className={`h-2 flex-1 rounded-full ${i <= step ? 'bg-brand' : 'bg-line'}`} />)}
      </div>

      {step === 0 && (
        <HealthStep h={h} diet={diet} creds={creds} onSave={(d) => { setSettings((s) => ({ ...s, diet: { ...d, answered: true } })); next() }} />
      )}
      {step === 1 && (
        <MedsStep h={h} meds={meds} rules={rules} onDoctor={onDoctor}
          onNext={() => { setSettings((s) => ({ ...s, mealsMedsChecked: true })); next() }} onBack={() => setStep(0)} />
      )}
      {step === 2 && (
        <StoreStep h={h} store={store} onBack={() => setStep(1)}
          onSave={(st) => { setSettings((s) => ({ ...s, store: st })); finish() }} onSkip={finish} />
      )}
    </section>
  )
}

function CheckRow({ label, checked, onChange, testid }) {
  return (
    <label data-testid={testid} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border-2 px-4 py-2 text-lg font-bold ${checked ? 'border-brand-ink bg-brand/10' : 'border-line bg-card'}`}>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 peer-focus-visible:outline peer-focus-visible:outline-4 peer-focus-visible:outline-brand ${checked ? 'border-brand-ink bg-brand text-on-brand' : 'border-line-strong bg-card'}`}>
        {checked && <CheckIcon size={20} />}
      </span>
      <span>{label}</span>
    </label>
  )
}

function HealthStep({ h, diet, creds, onSave }) {
  const [plan, setPlan] = useState(diet.plan || 'none')
  const [conditions, setConditions] = useState(diet.conditions)
  const [allergies, setAllergies] = useState(diet.allergies)
  const [other, setOther] = useState((diet.other || []).join(', '))
  const [avoid, setAvoid] = useState((diet.avoid || []).join(', '))
  const [notes, setNotes] = useState(diet.notes || '')
  const [age, setAge] = useState(diet.age ? String(diet.age) : '')
  const [sex, setSex] = useState(diet.sex || '')
  const [reading, setReading] = useState(null) // null | 'busy' | { done } | { error }
  const toggle = (list, set, key) => (on) => set(on ? [...list, key] : list.filter((k) => k !== key))
  const none = plan === 'none' && !conditions.length && !allergies.length && !otherAllergies(other).length && !otherAllergies(avoid).length
  const join = (cur, add) => [...new Set([...otherAllergies(cur), ...(add || [])])].join(', ')

  // AI reads what she typed and checks the boxes; she looks them over before Next.
  const fillIn = async () => {
    setReading('busy')
    try {
      const d = await readDiet({ creds, text: notes })
      if (d.plan && d.plan !== 'none') setPlan(d.plan)
      if (d.age) setAge(String(d.age))
      if (d.sex) setSex(d.sex)
      setConditions((c) => [...new Set([...c, ...(d.conditions || [])])])
      setAllergies((a) => [...new Set([...a, ...(d.allergies || [])])])
      setOther((o) => join(o, d.other))
      setAvoid((v) => join(v, d.avoid))
      setReading({ done: true })
    } catch (e) {
      setReading({ error: e?.message || 'That didn’t work. Check the boxes below instead.' })
    }
  }

  return (
    <>
      <h1 ref={h} id="setup-h" tabIndex={-1} className="intro-title m-0 text-2xl font-extrabold">Your health needs</h1>
      <p className="intro-sub m-0 mt-1 text-lg">So every recipe fits you, tell us in your own words, or check the boxes below.</p>

      <fieldset className="m-0 mt-5 rounded-3xl border-2 border-line bg-card p-5" data-testid="about-you">
        <legend className="sr-only">About you</legend>
        <p className="m-0 text-xl font-extrabold" aria-hidden="true">About you</p>
        <p className="m-0 mt-1 text-base text-ink-soft">Optional. Helps fit portions and recipes to you.</p>
        <label htmlFor="diet-age" className="mt-3 block text-lg font-bold">Age</label>
        <input id="diet-age" className={`${field} mt-1 !w-32`} inputMode="numeric" pattern="[0-9]*" maxLength={3} autoComplete="off"
          value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} />
        {age && !cleanAge(age) && <p className="m-0 mt-1 text-base font-bold text-due-ink" role="alert">Please enter an age from 18 to 110.</p>}
        <p className="m-0 mt-4 text-lg font-bold" id="diet-sex-l">Sex</p>
        <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-labelledby="diet-sex-l">
          {[['woman', 'Woman'], ['man', 'Man'], ['', 'Prefer not to say']].map(([k, l]) => (
            <label key={k || 'none'} className={`flex min-h-12 cursor-pointer items-center rounded-2xl border-2 px-4 text-lg font-bold ${sex === k ? 'border-brand-ink bg-brand/10' : 'border-line bg-card'}`}>
              <input type="radio" name="diet-sex" className="sr-only" checked={sex === k} onChange={() => setSex(k)} />
              {sex === k && <CheckIcon size={18} />}<span className={sex === k ? 'ml-2' : ''}>{l}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-5 rounded-3xl border-2 border-line bg-card p-5">
        <label htmlFor="diet-notes" className="block text-xl font-extrabold">Tell us in your own words</label>
        <textarea id="diet-notes" rows={4} className={`${field} mt-3 !h-auto py-3`} value={notes} maxLength={500}
          placeholder="For example: My doctor wants me on the Mediterranean diet. I have diabetes and don’t eat pork."
          onChange={(e) => { setNotes(e.target.value); setReading(null) }} />
        <button type="button" className={`${btnPrimary} mt-3`} onClick={fillIn}
          disabled={!notes.trim() || reading === 'busy' || !creds}>
          Fill in the list for me
        </button>
        {reading === 'busy' && <p className="m-0 mt-3 text-lg" role="status">Reading what you wrote…</p>}
        {reading?.done && <p className="m-0 mt-3 text-lg font-bold" role="status">Done. Look over the boxes below and fix anything that’s wrong.</p>}
        {reading?.error && <p className="m-0 mt-3 text-lg font-bold text-due-ink" role="alert">{reading.error}</p>}
      </div>

      <fieldset className="m-0 mt-5 border-0 p-0" data-testid="plan-choice">
        <legend className="mb-2 p-0 text-xl font-extrabold">Has your doctor recommended an eating plan?</legend>
        <div className="space-y-2">
          {PLANS.map((p) => {
            const on = plan === p.key
            return (
              <label key={p.key} data-testid={`plan-${p.key}`} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border-2 px-4 py-2 text-lg font-bold ${on ? 'border-brand-ink bg-brand/10' : 'border-line bg-card'}`}>
                <input type="radio" name="plan" className="peer sr-only" checked={on} onChange={() => setPlan(p.key)} />
                <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:outline peer-focus-visible:outline-4 peer-focus-visible:outline-brand ${on ? 'border-brand-ink bg-brand text-on-brand' : 'border-line-strong bg-card'}`}>
                  {on && <CheckIcon size={18} />}
                </span>
                <span>{p.label}</span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="m-0 mt-6 border-0 p-0">
        <legend className="mb-2 p-0 text-xl font-extrabold">Other health conditions</legend>
        <div className="space-y-2">
          {CONDITIONS.map((c) => (
            <CheckRow key={c.key} testid={`cond-${c.key}`} label={c.label} checked={conditions.includes(c.key)} onChange={toggle(conditions, setConditions, c.key)} />
          ))}
        </div>
      </fieldset>

      <fieldset className="m-0 mt-6 border-0 p-0">
        <legend className="mb-2 p-0 text-xl font-extrabold">Food allergies</legend>
        <div className="space-y-2">
          {ALLERGIES.map((a) => (
            <CheckRow key={a.key} testid={`allergy-${a.key}`} label={a.label} checked={allergies.includes(a.key)} onChange={toggle(allergies, setAllergies, a.key)} />
          ))}
        </div>
        <label htmlFor="other-allergies" className="mb-1 mt-4 block text-lg font-bold">Other allergies</label>
        <input id="other-allergies" className={field} value={other} maxLength={200} onChange={(e) => setOther(e.target.value)}
          placeholder="For example: strawberries, sesame" autoComplete="off" />
        <label htmlFor="avoid-foods" className="mb-1 mt-4 block text-lg font-bold">Foods you don’t eat</label>
        <input id="avoid-foods" className={field} value={avoid} maxLength={200} onChange={(e) => setAvoid(e.target.value)}
          placeholder="For example: pork, mushrooms" autoComplete="off" />
      </fieldset>

      <p className="m-0 mt-4 text-base text-ink-soft">
        Your answers stay on this device. When new recipes are made, they’re sent without your name so the recipes fit.
      </p>
      <div className="mt-5">
        <button type="button" className={btnPrimary}
          onClick={() => onSave({ plan, conditions, allergies, other: otherAllergies(other), avoid: otherAllergies(avoid), notes: notes.trim().slice(0, 500), age: cleanAge(age), sex: cleanSex(sex) })}>
          {none ? 'None of these. Next' : 'Next'}
        </button>
      </div>
    </>
  )
}

function MedsStep({ h, meds, rules, onDoctor, onNext, onBack }) {
  return (
    <>
      <h1 ref={h} id="setup-h" tabIndex={-1} className="intro-title m-0 text-2xl font-extrabold">Your medicines</h1>
      <p className="intro-sub m-0 mt-1 text-lg">Some foods don’t mix with some medicines. Every recipe is checked against the medicines saved in My medications on the Doctor tab.</p>
      {meds.length > 0 ? (
        <>
          <ul className="m-0 mt-4 space-y-1 pl-6 text-xl font-bold" data-testid="setup-meds">
            {meds.map((m) => <li key={m.id || m.name}>{m.name}{m.strength && <span className="font-normal text-ink-soft"> {m.strength}</span>}</li>)}
          </ul>
          {rules.length > 0 && (
            <ul className="m-0 mt-4 list-none space-y-2 p-0">
              {rules.map((r) => <li key={r.key} className="text-lg"><span className="font-extrabold">{r.med}:</span> {r.text}</li>)}
            </ul>
          )}
          <div className="mt-6 space-y-3">
            <button type="button" className={btnPrimary} onClick={onNext}>That’s all of them. Next</button>
            <button type="button" className={btnSecondary} onClick={onDoctor}>Add or change medicines</button>
          </div>
        </>
      ) : (
        <>
          <p className="m-0 mt-4 rounded-2xl border-4 border-due bg-due-bg p-4 text-lg font-bold text-due-ink" role="status">No medicines are saved yet.</p>
          <div className="mt-6 space-y-3">
            <button type="button" className={btnPrimary} onClick={onDoctor}>Add my medicines</button>
            <button type="button" className={btnSecondary} onClick={onNext}>I don’t take any. Next</button>
          </div>
        </>
      )}
      <button type="button" className={`${linkBtn} mt-3`} onClick={onBack}>Back</button>
    </>
  )
}

function StoreStep({ h, store, onSave, onSkip, onBack }) {
  const [zip, setZip] = useState('')
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [pick, setPick] = useState(store)
  const [typed, setTyped] = useState('')

  const search = async (where) => {
    setErr('')
    setBusy('Finding stores near you…')
    try {
      const found = await findStores(where)
      setList(found)
      if (!found.length) setErr('No grocery stores were found nearby. Try another ZIP code, or type your store’s name below.')
    } catch (e) {
      setErr(e?.message || 'That didn’t work. Try again.')
    } finally {
      setBusy('')
    }
  }
  const nearMe = () => {
    if (!navigator.geolocation) { setErr('This device can’t share its location. Type your ZIP code instead.'); return }
    setErr('')
    setBusy('Finding where you are…')
    navigator.geolocation.getCurrentPosition(
      (pos) => search({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (e) => { setBusy(''); setErr(e?.code === 1 ? 'Location is turned off for this app. Type your ZIP code instead.' : 'Couldn’t find where you are. Type your ZIP code instead.') },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
    )
  }
  const zipOk = /^\d{5}$/.test(zip.trim())

  return (
    <>
      <h1 ref={h} id="setup-h" tabIndex={-1} className="intro-title m-0 text-2xl font-extrabold">Your grocery store</h1>
      <p className="intro-sub m-0 mt-1 text-lg">Pick the store you shop at, and shopping lists will be made for it.</p>
      {store && <p className="m-0 mt-2 text-lg">Now: <span className="font-extrabold">{store.name}</span>{store.address && `, ${store.address}`}</p>}

      <div className="mt-5 space-y-3">
        <button type="button" className={btnPrimary} onClick={nearMe} disabled={!!busy}>Find stores near me</button>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (zipOk) search({ zip: zip.trim() }) }}>
          <label htmlFor="store-zip" className="sr-only">ZIP code</label>
          <input id="store-zip" className={`${field} min-w-0 flex-1`} inputMode="numeric" maxLength={5} placeholder="ZIP code"
            value={zip} onChange={(e) => setZip(e.target.value.replace(/\D/g, ''))} autoComplete="postal-code" />
          <button type="submit" className={`${btnSecondary} !w-auto px-5`} disabled={!zipOk || !!busy}>Find</button>
        </form>
      </div>

      {busy && <p className="m-0 mt-4 text-lg" role="status">{busy}</p>}
      {err && <p className="m-0 mt-4 text-lg font-bold text-due-ink" role="alert">{err}</p>}

      {list?.length > 0 && (
        <fieldset className="m-0 mt-5 border-0 p-0">
          <legend className="mb-2 p-0 text-xl font-extrabold">Stores near you</legend>
          <div className="space-y-2" data-testid="store-list">
            {list.map((st) => {
              const on = pick?.id === st.id
              return (
                <label key={st.id} className={`flex min-h-16 cursor-pointer items-center gap-4 rounded-2xl border-2 px-4 py-3 ${on ? 'border-brand-ink bg-brand/10' : 'border-line bg-card'}`}>
                  <input type="radio" name="store" className="peer sr-only" checked={on} onChange={() => setPick(st)} />
                  <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:outline peer-focus-visible:outline-4 peer-focus-visible:outline-brand ${on ? 'border-brand-ink bg-brand text-on-brand' : 'border-line-strong bg-card'}`}>
                    {on && <CheckIcon size={18} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xl font-extrabold">{st.name}</span>
                    <span className="block text-lg text-ink-soft">{[st.address, `${st.miles} mi`].filter(Boolean).join(' · ')}</span>
                  </span>
                </label>
              )
            })}
          </div>
          <p className="m-0 mt-2 text-sm text-ink-soft">{list.source === 'google' ? 'Store list powered by Google' : 'Store list © OpenStreetMap contributors'}</p>
        </fieldset>
      )}

      <form className="mt-6" onSubmit={(e) => { e.preventDefault(); const n = typed.trim().slice(0, 60); if (n) onSave({ id: `typed-${n.toLowerCase()}`, name: n, address: '' }) }}>
        <label htmlFor="store-name" className="mb-1 block text-lg font-bold">Or type your store’s name</label>
        <div className="flex gap-2">
          <input id="store-name" className={`${field} min-w-0 flex-1`} value={typed} maxLength={60}
            placeholder="For example: Schnucks" onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          <button type="submit" className={`${btnSecondary} !w-auto px-5`} disabled={!typed.trim()}>Use</button>
        </div>
      </form>

      <div className="mt-6 space-y-3">
        {pick && <button type="button" className={btnPrimary} onClick={() => onSave(pick)}>Use {pick.name}. Done</button>}
        <button type="button" className={btnSecondary} onClick={onSkip}>{store ? 'Keep my store. Done' : 'Skip for now'}</button>
      </div>
      <button type="button" className={`${linkBtn} mt-3`} onClick={onBack}>Back</button>
    </>
  )
}

/**
 * Paste a recipe link (Lee, Dec 15): on iPhone a recipe link always opens in Safari, which can't hand it to the
 * Home Screen app. The Safari page copies the link; this pastes it (the phone shows its own Paste button) and opens
 * the recipe with Save to my recipes. If the phone won't paste, she can paste into the box by hand.
 */
function PasteRecipe() {
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const box = useId()
  const openFrom = (t) => {
    const id = recipeIdIn(t)
    if (!id) { setErr('That isn’t a BP Diary recipe link. Copy the link from the message and try again.'); return false }
    setErr(''); setTyping(false); setText('')
    window.dispatchEvent(new CustomEvent(SHARED_EVENT, { detail: { id } }))
    return true
  }
  const paste = async () => {
    let t = ''
    try { t = await navigator.clipboard.readText() } catch { /* not allowed: type it in */ }
    if (t && openFrom(t)) return
    if (!t) setErr('')
    setTyping(true)
  }
  return (
    <div className="mb-3" data-testid="paste-recipe">
      <button type="button" onClick={paste} data-testid="paste-recipe-btn"
        className="flex min-h-11 w-full flex-col items-start gap-0.5 rounded-3xl bg-card px-5 py-3 text-left elev active:opacity-80">
        <span className="text-xl font-extrabold text-ink">Paste a recipe link</span>
        <span className="text-base text-ink-soft">Someone sent you a BP Diary recipe? Copy the link, then tap here to save it.</span>
      </button>
      {typing && (
        <form className="mt-2 flex flex-col gap-2 rounded-3xl bg-card p-4 elev" onSubmit={(e) => { e.preventDefault(); openFrom(text) }}>
          <label htmlFor={box} className="text-lg font-bold">Paste the link here</label>
          <input id={box} type="url" inputMode="url" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)}
            className={field} placeholder="https://…?recipe=…" data-testid="paste-recipe-input" />
          <button type="submit" className={btnSecondary} data-testid="paste-recipe-open">Open recipe</button>
        </form>
      )}
      {err && <p role="alert" className="m-0 mt-2 rounded-2xl bg-card px-4 py-2 text-lg" data-testid="paste-recipe-err">{err}</p>}
    </div>
  )
}

// ------------------------------------------------------------------- home ----
function MealsHome({ settings, setSettings, readOnly, who, creds, toast, meds, rules, diet, store, onChange, picks, myFollowerId, onPick, onDropPick, openId, onOpened, readings, onLog }) {
  const saved = recipesOf(settings).map(tidyRecipe)
  const week = weekOf()
  const [status, setStatus] = useState(null) // null | 'loading' | { error }
  const [open, setOpen] = useState(null)
  // "Cooking for" (Lee, Dec 17): one number for the household, kept on this device; every recipe's amounts follow it.
  const [cookFor, setCookForState] = useState(readCookFor)
  const setCookFor = (n) => { saveCookFor(n); setCookForState(n) }
  const [pantry, setPantry] = useState('')
  const [cook, setCook] = useState(null) // null | 'loading' | { error } | { recipes }
  const asked = useRef(false)
  // "Get 4 new": up to 2 times a week for each meal. Starred recipes (and ones on her list) stay.
  const MORE_PER_WEEK = 2
  const [more, setMore] = useState(null) // null | { meal, busy } | { meal, error }
  // "What are you in the mood for?": 2 searches a day; results show in their own fold until the
  // next search (starred ones stay in Favorites).
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(null) // null | 'busy' | { error }
  const today = dayKey()
  const searchLeft = searchesLeft(settings, today)
  const moreLeft = (meal) => MORE_PER_WEEK - (settings.recipeMore?.week === week ? settings.recipeMore.counts?.[meal] || 0 : 0)

  // Once a week: ask for 4 new recipes for each meal. They replace last week's; favorites and
  // recipes on her shopping list stay. A meal that didn't come through is asked again later.
  useEffect(() => {
    if (readOnly || !creds || asked.current) return
    if (settings.recipeWeek === week) return
    if (settings.recipeTry && Date.now() - settings.recipeTry < RETRY_MS) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    asked.current = true
    const got = settings.recipeGot?.week === week ? settings.recipeGot.meals || [] : []
    const missing = MEAL_KEYS.filter((m) => !got.includes(m))
    setStatus('loading')
    Promise.allSettled(missing.map((meal) => fetchWeeklyRecipes({ creds, meds, diet, have: haveFor(meal, saved, STARTER_RECIPES), meal }).then((list) => ({ meal, list }))))
      .then((results) => {
        const ok = results.filter((x) => x.status === 'fulfilled' && x.value.list.length).map((x) => x.value)
        const added = ok.flatMap(({ meal, list }) => list.map((r) => cleanRecipe({ ...r, meal }, { week, id: `w-${week}-${meal}-${r.id}`, basis: r.basis })))
        const done = [...new Set([...got, ...ok.map((x) => x.meal)])]
        const all = done.length === MEAL_KEYS.length
        setSettings((s) => {
          const keep = [...favRecipesOf(s), ...weekPlanOf(s)]
          return {
            ...s,
            favRecipes: favRecipesOf(s),
            recipes: added.length ? rotateRecipes(recipesOf(s), added, { week, keep }) : recipesOf(s),
            recipeGot: { week, meals: done },
            ...(all ? { recipeWeek: week, recipeTry: 0 } : { recipeTry: Date.now() }),
          }
        })
        if (ok.length) setStatus(null)
        else {
          const err = results.find((x) => x.status === 'rejected')?.reason
          setStatus({ error: err?.message || 'That didn’t work this time. Please try again later.' })
        }
      })
  }, [readOnly, creds, week]) // eslint-disable-line react-hooks/exhaustive-deps

  const getMore = async (meal) => {
    if (readOnly || !creds || moreLeft(meal) <= 0 || more?.busy) return
    setMore({ meal, busy: true })
    try {
      const swapped = swappedOf(settings, week)
      const shown = shelves.find((x) => x.key === meal)?.list || []
      const list = await fetchWeeklyRecipes({ creds, meds, diet, have: haveFor(meal, saved, STARTER_RECIPES, [...swapped, ...shown.map((r) => r.title)]), meal })
      if (!list.length) throw new Error('No new recipes came back. Please try again later.')
      const stamp = Date.now().toString(36)
      const added = list.map((r) => cleanRecipe({ ...r, meal }, { week, id: `w-${week}-${meal}-${stamp}-${r.id}`, basis: r.basis }))
      setSettings((s) => {
        const keep = new Set([...favRecipesOf(s), ...weekPlanOf(s), ...pickIds])
        const titles = new Set(added.map((r) => r.title.toLowerCase()))
        const rest = recipesOf(s).filter((r) => !(r.week === week && mealOf(r) === meal && !keep.has(r.id)) && !titles.has(r.title.toLowerCase()))
        // What was on the shelf and not kept doesn't come back this week (built-in ones included).
        const out = shown.filter((r) => !keep.has(r.id)).map((r) => r.title)
        const swappedNow = [...new Set([...swappedOf(s, week), ...out])].slice(0, 100)
        const counts = { ...(s.recipeMore?.week === week ? s.recipeMore.counts : {}) }
        counts[meal] = (counts[meal] || 0) + 1
        return { ...s, recipes: [...added, ...rest].slice(0, 80), recipeMore: { week, counts }, recipeSwapped: { week, titles: swappedNow } }
      })
      setMore(null)
      toast(`${list.length} new ${MEALS.find((m) => m.key === meal)?.label.toLowerCase() || 'recipes'} added`)
    } catch (e) {
      setMore({ meal, error: e?.message || 'That didn’t work. Please try again later.', detail: e?.detail || '' })
    }
  }

  const runSearch = async (e) => {
    e.preventDefault()
    const q = query.trim().slice(0, 80)
    // Lee's reset word: gives back today's searches. Not a search, so nothing is sent.
    if (!readOnly && q.toLowerCase() === SEARCH_RESET_WORD) {
      setSettings((s) => ({ ...s, recipeSearch: { ...(s.recipeSearch || {}), day: today, used: 0 } }))
      setQuery('')
      setSearching(null)
      toast?.(`Searches reset: ${SEARCHES_PER_DAY} left today.`)
      return
    }
    if (!q || readOnly || !creds || searchLeft <= 0 || searching === 'busy') return
    setSearching('busy')
    try {
      const list = await fetchWeeklyRecipes({ creds, meds, diet, have: haveFor('dinner', saved, STARTER_RECIPES), craving: q })
      const stamp = Date.now().toString(36)
      const added = list.map((r) => cleanRecipe(r, { id: `q-${stamp}-${r.id}`.slice(0, 60), basis: r.basis }))
      try { localStorage.setItem('bpdiary.fold.meals-search', '1') } catch { /* opens closed */ }
      setSettings((s) => {
        const keep = new Set([...favRecipesOf(s), ...weekPlanOf(s)])
        const used = (s.recipeSearch?.day === today ? s.recipeSearch.used || 0 : 0) + 1
        return {
          ...s,
          // The last search's recipes go, unless she starred them or put them on her list.
          recipes: [...added, ...recipesOf(s).filter((r) => !String(r.id).startsWith('q-') || keep.has(r.id))].slice(0, 80),
          recipeSearch: { day: today, used, query: q, ids: added.map((r) => r.id), at: Date.now() },
        }
      })
      setQuery('')
      setSearching(null)
    } catch (err) {
      setSearching({ error: err?.message || 'That didn’t work. Please try again.', detail: err?.detail || '' })
    }
  }

  // Checked on this phone too: recipes that clash with her medicines or health needs are left out.
  const flags = reviewFlagsOf(settings)
  const fits = (r) => !flags[r.id] && !recipeProblem(r, rules) && !dietProblem(r, diet)
  const all = [...saved, ...STARTER_RECIPES]
  // A shared recipe she just saved (Lee, Dec 15): open it once it's in her list.
  useEffect(() => {
    if (!openId) return
    const r = all.find((x) => x.id === openId)
    if (r) { setOpen(r); onOpened?.() }
  }, [openId, saved.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const hidden = all.filter((r) => !fits(r)).length
  const shared = readOnly && !!settings.mealsShared
  const weekIds = weekPlanOf(settings)
  const weekRecipes = weekIds.map((id) => all.find((r) => r.id === id)).filter((r) => r && fits(r))
  const favIds = favRecipesOf(settings)
  // Family members can star recipes for her; they show in her Favorites as "Suggested by …".
  const pickList = Array.isArray(picks) ? picks : []
  const pickIds = [...new Set(pickList.map((p) => p.recipe_id))]
  const suggestedBy = (r) => {
    const names = [...new Set(pickList.filter((p) => p.recipe_id === r.id).map((p) => (readOnly && p.follower_id === myFollowerId ? 'you' : p.name || 'a family member')))]
    return names.length ? `Suggested by ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}` : ''
  }
  const pickedRecipe = (id) => {
    const p = pickList.find((x) => x.recipe_id === id)
    if (!p?.recipe || typeof p.recipe !== 'object') return null
    const r = cleanRecipe(p.recipe, { id, ...(p.recipe.basis ? { basis: p.recipe.basis } : {}) })
    return r.title && r.ingredients.length ? r : null
  }
  const favList = [...favIds, ...pickIds.filter((id) => !favIds.includes(id))]
    .map((id) => all.find((r) => r.id === id) || pickedRecipe(id)).filter((r) => r && fits(r))
  const shelves = MEALS.map((m) => ({ ...m, list: mealShelf({ recipes: saved, starters: STARTER_RECIPES, meal: m.key, fits, week, skip: swappedOf(settings, week) }) }))
  const isFav = (r) => favIds.includes(r.id) || pickIds.includes(r.id)
  const starWord = readOnly ? `Add to ${who ? `${who}’s ` : ''}Favorites` : 'Add to Favorites'
  // A star keeps a recipe in Favorites (and keeps it when the week's recipes change).
  const toggleFav = readOnly
    ? (onPick ? async (r) => {
        const mine = pickList.some((p) => p.recipe_id === r.id && p.follower_id === myFollowerId)
        if (!mine && isFav(r)) { toast(`Already in ${who ? `${who}’s` : 'her'} Favorites`); return }
        const { fromKitchen, ...clean } = r // eslint-disable-line no-unused-vars
        try {
          await onPick(clean, !mine)
          toast(mine ? 'Took back your suggestion' : `Suggested to ${who || 'her'}. It’s in her Favorites.`)
        } catch {
          toast('Couldn’t send that. Please try again.')
        }
      } : null)
    : (r) => {
        const on = !isFav(r)
        setSettings((s) => {
          const favs = favRecipesOf(s).filter((x) => x !== r.id)
          const list = recipesOf(s)
          const kept = on && !r.starter && !list.some((x) => x.id === r.id)
            ? [cleanRecipe(r, { basis: r.basis, ...(r.week ? { week: r.week } : {}) }), ...list].slice(0, 80) : list
          return { ...s, recipes: kept, favRecipes: on ? [r.id, ...favs].slice(0, 40) : favs }
        })
        if (!on && pickIds.includes(r.id)) onDropPick?.(r.id)
        toast(on ? 'Added to Favorites' : 'Taken out of Favorites')
      }
  const plan = planOf(diet)
  const about = aboutLine(diet)
  const needsSummary = [
    about,
    plan.key !== 'none' ? plan.label.replace(/ \(.*\)/, '') : '',
    ...CONDITIONS.filter((c) => diet.conditions.includes(c.key)).map((c) => c.label.replace(/ \(.*\)| or .*/, '')),
    meds.length ? (meds.length === 1 ? '1 medicine checked' : `${meds.length} medicines checked`) : '',
  ].filter(Boolean).join(' · ') || 'Tap to see what recipes are checked against'
  const needs = [
    ...(about ? [{ key: 'about', label: readOnly ? 'About' : 'About you', note: `${about}.` }] : []),
    ...(plan.key !== 'none' ? [{ key: 'plan', label: `${plan.label.replace(/ \(.*\)/, '')} eating plan`, note: plan.note }] : []),
    ...CONDITIONS.filter((c) => diet.conditions.includes(c.key)),
    ...(diet.allergies.length || diet.other?.length
      ? [{ key: 'allergy', label: 'Allergies', note: `${[...ALLERGIES.filter((a) => diet.allergies.includes(a.key)).map((a) => a.label.replace(/ \(.*\)/, '')), ...(diet.other || [])].join(', ')}. Recipes with these are left out.` }]
      : []),
    ...(diet.avoid?.length ? [{ key: 'avoid', label: 'You don’t eat', note: `${diet.avoid.join(', ')}.` }] : []),
  ]

  const findMeals = async () => {
    const items = pantryItems(pantry)
    if (!items.length) return
    setCook('loading')
    try {
      const found = await fetchWeeklyRecipes({ creds, meds, diet, pantry: items })
      const ok = found.map((r) => tidyRecipe(cleanRecipe(r, { id: `k-${Date.now()}-${r.id}`, fromKitchen: true, basis: r.basis }))).filter(fits)
      setCook(ok.length ? { recipes: ok } : { error: 'No safe meals came back for those foods. Try adding a few more items.' })
    } catch (e) {
      setCook({ error: e?.message || 'That didn’t work this time. Please try again later.' })
    }
  }
  const remove = (r) => {
    if (!window.confirm(`Remove “${r.title}” from your recipes?`)) return
    setSettings((s) => ({ ...s, recipes: recipesOf(s).filter((x) => x.id !== r.id), favRecipes: favRecipesOf(s).filter((x) => x !== r.id) }))
    setOpen(null)
    toast('Recipe removed')
  }
  const jumpToHealth = () => {
    // Open the first Your health card if it is closed, then glide down so Your health sits under the header
    const b = document.querySelector('[data-testid="fold-meals-needs"] button[aria-expanded="false"]')
    if (b) b.click()
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => document.getElementById('meals-health')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }))
  }

  return (
    <PhotoCtx.Provider value={photosOf(settings)}>
    <section aria-labelledby="eat-h">
      <h1 id="eat-h" tabIndex={-1} className="sr-only">Meals</h1>{/* no visible page title (Lee, Dec 10) */}
      {/* Tap the intro to jump down to Your health, with its first card opened (Lee, Dec 11; same as Doctor) */}
      <button type="button" onClick={jumpToHealth} className="intro-sub intro-tap m-0 mt-1 block w-full text-lg">
        {plan.key === 'mediterranean' ? 'Mediterranean-style meals, as your doctor recommended, kept low in sodium.' : 'Heart-healthy meals that are low in sodium.'}
        <span className="mt-1 block font-bold">Tap for insights<ChevronIcon size={20} className="ml-1 inline-block rotate-90 align-[-0.2em]" /></span>
      </button>

      {/* Find a recipe: what most people come here to do */}
      {!readOnly && creds && (
        <form onSubmit={runSearch} role="search" className="mb-2 mt-4" data-testid="meal-search">
          <label htmlFor="meal-search-q" className="sr-only">What are you in the mood for?</label>
          <div className="relative">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" />
            </svg>
            <input id="meal-search-q" type="search" enterKeyHint="search" autoComplete="off" maxLength={80}
              className={`${field} !pl-12`} placeholder="What are you in the mood for?"
              value={query} onChange={(e) => setQuery(e.target.value)} disabled={searching === 'busy'} />
          </div>
          {(searchLeft > 0 || query.trim().toLowerCase() === SEARCH_RESET_WORD) && (
            <button type="submit" className={`${btnPrimary} mt-2`} disabled={!query.trim() || searching === 'busy'}>
              {searching === 'busy' ? 'Finding recipes…' : searchLeft <= 0 ? 'Reset searches' : 'Find recipes'}
            </button>
          )}
          <p className="m-0 mt-2 text-base text-ink-soft">
            {searchLeft > 0
              ? `${searchLeft === 1 ? '1 search' : `${searchLeft} searches`} left today. Every recipe is checked against your health needs and medicines.`
              : `You’ve used today’s ${SEARCHES_PER_DAY} searches. You can search again tomorrow.`}
          </p>
          {searching === 'busy' && <p className="m-0 mt-2 text-lg font-bold" role="status">Finding recipes… this can take up to a minute.</p>}
          {searching?.error && <p className="m-0 mt-2 text-lg font-bold text-due-ink" role="alert">{searching.error}</p>}
          {searching?.detail && <p className="m-0 mt-1 text-sm text-ink-soft" data-testid="error-detail">Details: {searching.detail}</p>}
        </form>
      )}
      {status === 'loading' && <p className="m-0 mb-3 text-lg" role="status">Getting this week’s new recipes…</p>}
      {status?.error && <p className="m-0 mb-3 text-lg text-ink-soft" role="status">{status.error}</p>}

      {/* Cheat meal guidance from her doctor visit (Lee, Dec 22): for her and for family */}
      <CheatMeals readings={readings} readOnly={readOnly} who={who} onLog={onLog} />

      {/* This week: what to cook and what to buy */}
      {(!readOnly || (shared && weekRecipes.length > 0)) && (
        <>
          <h2 className="m-0 mb-2 mt-6 px-1 text-lg font-extrabold text-ink-soft">This week</h2>
          <Fold id="meals-week" headingId="meals-week-h" icon="🛒" level={3} defaultOpen={weekRecipes.length > 0} className="mb-3" bodyClass="px-5 pb-5"
            title={readOnly ? `${who ? `${who}’s` : 'Their'} shopping list this week` : 'This week’s shopping list'}
            summary={weekRecipes.length ? `${weekRecipes.length === 1 ? '1 meal' : `${weekRecipes.length} meals`} · tap to open the list` : 'Pick meals from the recipes below'}>
            <div data-testid="week-list" className="pt-3">
          {weekRecipes.length === 0 ? (
            <p className="m-0 mt-1 text-lg">Pick meals for the week: open a recipe and tap <b>Add to this week’s list</b>. Everything goes on one shopping list.</p>
          ) : (
            <>
              <p className="m-0 mt-1 text-lg">
                {weekRecipes.length === 1 ? '1 meal' : `${weekRecipes.length} meals`}: {weekRecipes.map((r) => r.title).join(', ')}.
              </p>
              <button type="button" className={`${btnPrimary} mt-3`} onClick={() => setOpen(combineRecipes(weekRecipes.map((r) => scaleRecipe(r, cookFor))))}>
                Open the shopping list
              </button>
              {!readOnly && <button type="button" className={`${linkBtn} mt-1`} onClick={() => {
                if (!window.confirm('Start a new list? This takes all meals off this week’s list.')) return
                setSettings((s) => ({ ...s, weekPlan: [] }))
              }}>
                Start a new list
              </button>}
            </>
          )}
            </div>
          </Fold>
        </>
      )}

      {/* Recipes: favorites first, then by meal, then cooking from what's in the kitchen */}
      <h2 className="m-0 mb-2 mt-6 px-1 text-lg font-extrabold text-ink-soft">{readOnly ? (shared && who ? `${who}’s recipes` : 'Recipes') : 'My recipes'}</h2>
      {!readOnly && <PasteRecipe />}
      <div data-testid="meal-folds">
        {!readOnly && settings.recipeSearch?.query && (() => {
          const rs = settings.recipeSearch
          const list = (rs.ids || []).map((id) => all.find((r) => r.id === id)).filter((r) => r && fits(r))
          return (
            <Fold key={rs.at || rs.query} id="meals-search" headingId="meals-search-h" level={3} className="mb-3" bodyClass="px-3 pb-4"
              icon="🔍" title={`“${rs.query}”`} summary={list.length ? (list.length === 1 ? '1 recipe that fits your needs' : `${list.length} recipes that fit your needs`) : 'Nothing fit your needs'}>
              {list.length
                ? <RecipeList list={list} onOpen={setOpen} isFav={isFav} onStar={toggleFav} suggestedBy={suggestedBy} starWord={starWord} />
                : <p className="m-0 text-lg" data-testid="search-none">Nothing for “{rs.query}” fits your health needs. Try a different food.</p>}
              <p className="m-0 mt-3 text-base text-ink-soft">Tap ☆ to keep one. These are replaced by your next search.</p>
            </Fold>
          )
        })()}
        <Fold id="meals-fav" headingId="meals-fav-h" level={3} className="mb-3" bodyClass="px-3 pb-4" icon={<MealIcon meal={{ key: 'fav', icon: '⭐' }} />} title="Favorites"
          summary={favList.length ? `${favList.length} saved` : 'None yet'}>
          {favList.length
            ? <RecipeList list={favList} onOpen={setOpen} isFav={isFav} onStar={toggleFav} suggestedBy={suggestedBy} starWord={starWord} />
            : <p className="m-0 text-lg">{readOnly ? (onPick ? `None yet. Tap ☆ on a recipe to suggest it to ${who || 'her'}.` : 'No favorites yet.') : 'Tap ☆ next to any recipe to keep it here. Favorites stay when the week’s recipes change. Family can suggest recipes here too.'}</p>}
        </Fold>
        {shelves.map((m) => {
          const fresh = m.list.filter((r) => r.week === week).length
          return (
            <Fold key={m.key} id={`meals-${m.key}`} headingId={`meals-${m.key}-h`} level={3} className="mb-3" bodyClass="px-3 pb-4" icon={<MealIcon meal={m} />} title={m.label}
              summary={`${m.list.length === 1 ? '1 recipe' : `${m.list.length} recipes`}${fresh ? ` · ${fresh} new this week` : ''}`}>
              {m.list.length
                ? <RecipeList list={m.list} onOpen={setOpen} isFav={isFav} onStar={toggleFav} newWeek={week} suggestedBy={suggestedBy} starWord={starWord} />
                : <p className="m-0 text-lg">None fit your needs right now. New ones come next week.</p>}
              {!readOnly && creds && (() => {
                const left = moreLeft(m.key)
                const busy = more?.meal === m.key && more.busy
                return (
                  <div className="mt-4 rounded-2xl border-2 border-line p-4" data-testid={`more-${m.key}`}>
                    {left > 0 ? (
                      <>
                        <p className="m-0 text-lg">Don’t like these? Tap ☆ on any you want to keep first. The rest are swapped out.</p>
                        <button type="button" className={`${btnSecondary} mt-3`} disabled={busy || !!more?.busy} onClick={() => getMore(m.key)}>
                          {busy ? 'Getting new recipes…' : `Get ${PER_MEAL} new ${m.label.toLowerCase()}`}
                        </button>
                        <p className="m-0 mt-2 text-base text-ink-soft">{left === 1 ? '1 more time' : `${left} more times`} this week.</p>
                      </>
                    ) : (
                      <p className="m-0 text-lg">You’ve asked for new {m.label.toLowerCase()} twice this week. More come next week.</p>
                    )}
                    {more?.meal === m.key && more.error && <p className="m-0 mt-2 text-lg font-bold text-due-ink" role="alert">{more.error}</p>}
                    {more?.meal === m.key && more.detail && <p className="m-0 mt-1 text-sm text-ink-soft">Details: {more.detail}</p>}
                  </div>
                )
              })()}
            </Fold>
          )
        })}
      </div>
      {!readOnly && (
        <Fold id="meals-cook" headingId="meals-cook-h" icon="🧺" level={3} className="mb-3" bodyClass="px-5 pb-5"
          title="Cook with what you have" summary="Type what’s in your kitchen and get meals that fit">
          <div className="pt-3">
          <label htmlFor="pantry" className="mt-1 block text-lg">Type the foods in your kitchen, separated by commas.</label>
          <textarea id="pantry" rows={3} className={`${field} mt-3 !h-auto py-3`} value={pantry} maxLength={600}
            placeholder="For example: chicken, brown rice, frozen peas, carrots" onChange={(e) => setPantry(e.target.value)} />
          <button type="button" className={`${btnPrimary} mt-3`} onClick={findMeals}
            disabled={!pantryItems(pantry).length || cook === 'loading' || !creds}>
            Find meals I can make
          </button>
          {cook === 'loading' && <p className="m-0 mt-3 text-lg" role="status">Finding meals from your kitchen… This takes a few seconds.</p>}
          {cook?.error && <p className="m-0 mt-3 text-lg font-bold text-due-ink" role="alert">{cook.error}</p>}
          {cook?.recipes && (
            <div className="mt-4">
              <RecipeList list={cook.recipes} onOpen={setOpen} badge="From your kitchen" isFav={isFav} onStar={toggleFav} suggestedBy={suggestedBy} />
            </div>
          )}
          </div>
        </Fold>
      )}
      <p className="m-0 mt-1 px-1 text-base text-ink-soft" data-testid="estimates-note">
        Sodium and carbs are estimates. At the store, look for “no salt added,” “unsalted” or “low sodium” on the label.
      </p>
      {!readOnly && <p className="m-0 mt-2 px-1 text-base text-ink-soft">{PER_MEAL} new recipes for each meal every week, made for your health needs. Tap ☆ to keep one in Favorites.</p>}

      {/* Your health, and where to get help */}
      <h2 id="meals-health" className="m-0 mb-2 mt-6 scroll-mt-[calc(1rem+env(safe-area-inset-top))] px-1 text-lg font-extrabold text-ink-soft">Your health</h2>
      <Fold id="meals-needs" headingId="meals-needs-h" icon="💚" level={3} className="mb-3"
        title={!readOnly ? 'Recipes here fit your needs' : shared ? `Recipes here fit ${who ? `${who}’s` : 'their'} needs` : `Checked against ${who ? `${who}’s` : 'their'} medicines`}
        summary={needsSummary}>
        <div className="pt-3">
      <div data-testid="med-check">
        <p className="m-0 mb-3 text-lg">The American Heart Association suggests less than 1,500 mg of sodium a day for most adults with high blood pressure.</p>
        <ul className="m-0 list-none space-y-2 p-0 text-lg">
          {needs.map((n) => <li key={n.key}><span className="font-extrabold">{n.label}:</span> {n.note}</li>)}
          {meds.length === 0
            ? <li>No medicines saved yet{readOnly ? '.' : '. Add them on the Doctor tab and recipes get checked against them.'}</li>
            : rules.length === 0
              ? <li>{meds.length === 1 ? '1 medicine' : `${meds.length} medicines`} checked. Nothing here is known to be a problem with {readOnly ? 'them' : 'yours'}.</li>
              : rules.map((r) => <li key={r.key}><span className="font-extrabold">{r.med}:</span> {r.text}</li>)}
          {Object.keys(flags).length > 0 && (
            <li data-testid="med-review"><span className="font-extrabold">After {readOnly ? 'the' : 'your'} last medicine change:</span>{' '}
              {Object.keys(flags).length === 1 ? '1 recipe was' : `${Object.keys(flags).length} recipes were`} taken out.{' '}
              {[...new Set(Object.values(flags))].slice(0, 2).join(' ')}
            </li>
          )}
          {(!readOnly || (shared && store)) && <li><span className="font-extrabold">Store:</span> {store ? `${store.name}${store.address ? `, ${store.address}` : ''}` : 'None picked yet.'}</li>}
        </ul>
        {hidden > 0 && <p className="m-0 mt-3 text-lg font-bold">{hidden === 1 ? '1 recipe was' : `${hidden} recipes were`} left out because of this.</p>}
        {!readOnly && <button type="button" className={`${btnSecondary} mt-4`} onClick={onChange}>Change my health needs, medicines or store</button>}
      </div>
        </div>
      </Fold>
        <Fold id="meals-dietitian" headingId="meals-dietitian-h" level={3} className="mb-3" icon="🩺"
          title="Need help with nutrition?" summary="A dietitian can help. Tap to see how.">
          <p className="m-0 text-lg" data-testid="dietitian-note">
            New to nutrition labels? Ask your doctor to refer you to a registered dietitian. With Medicare, Part B covers these visits for diabetes or kidney disease when your doctor refers you.
          </p>
          <a href="https://www.medicare.gov/coverage/medical-nutrition-therapy-services" target="_blank" rel="noopener noreferrer"
            className="mt-3 inline-flex min-h-12 items-center text-lg font-bold text-brand-ink underline underline-offset-4">Medicare’s page about it ↗</a>
        </Fold>
      <p className="m-0 mt-2 px-1 text-base text-ink-soft" data-testid="doctor-note">Always follow your doctor’s or dietitian’s advice about food.</p>

      {open && (
        <RecipeSheet recipe={open} store={readOnly && !shared ? null : store} note={recipeNote(open, rules)} toast={toast} onClose={() => setOpen(null)}
          cookFor={cookFor} onCookFor={setCookFor}
          creds={readOnly ? null : creds} itemState={settings.itemState || {}}
          onHave={(ing, have) => setSettings((s) => ({ ...s, itemState: { ...(s.itemState || {}), [itemKey(ing.item)]: have } }))}
          inWeek={weekIds.includes(open.id)}
          basis={open.id === 'week' ? null : basisLines(open, { diet, meds, rules, readOnly: readOnly && !shared, who })}
          onWeek={readOnly || open.fromKitchen || open.id === 'week' ? null : (on) => {
            setSettings((s) => ({ ...s, weekPlan: on ? [...weekPlanOf(s).filter((x) => x !== open.id), open.id] : weekPlanOf(s).filter((x) => x !== open.id) }))
            toast(on ? 'Added to this week’s list' : 'Taken off this week’s list')
          }}
          fav={isFav(open)} onFav={toggleFav && open.id !== 'week' ? () => toggleFav(open) : null} suggested={suggestedBy(open)}
          onRemove={!readOnly && !open.starter && !open.fromKitchen && open.id !== 'week' && !weekIds.includes(open.id) ? () => remove(open) : null} />
      )}
    </section>
    </PhotoCtx.Provider>
  )
}

/** Recipes in an opened category, as a sideways carousel of big photo cards (Lee, Dec 12, from his video; every look).
 *  The next card peeks in from the right so it's clear there are more, and a line above says how many and to swipe.
 *  Cards snap into place; each card still opens the recipe, and ☆ keeps it. */
function RecipeList({ list, onOpen, badge, isFav, onStar, newWeek, suggestedBy, starWord = 'Add to Favorites' }) {
  const photos = useContext(PhotoCtx)
  const [at, setAt] = useState(0)
  if (!list.length) return null
  const many = list.length > 1
  const onScroll = (e) => {
    const el = e.currentTarget, first = el.firstElementChild
    if (first) setAt(Math.min(list.length - 1, Math.round(el.scrollLeft / (first.offsetWidth + 12))))
  }
  return (
    <div data-testid="recipe-carousel">
      {many && (
        <p className="m-0 mb-2 flex items-center justify-between gap-2 whitespace-nowrap px-1 text-[min(1rem,4.4vw)] font-semibold text-ink-soft">
          <span>{at + 1} of {list.length}</span>
          <span aria-hidden="true">Swipe for more →</span>
        </p>
      )}
      <ul className={`recipe-rail m-0 flex list-none gap-3 p-0 ${many ? '-mx-3 snap-x snap-mandatory overflow-x-auto scroll-px-3 px-3 pb-2' : ''}`}
        onScroll={many ? onScroll : undefined} aria-label={`${list.length} recipes`}>
        {list.map((r) => {
          const fav = !!isFav?.(r)
          const tag = badge || (newWeek && r.week === newWeek ? 'New this week' : '')
          return (
            <li key={r.id} className={`flex flex-col overflow-hidden rounded-3xl border border-line bg-card elev ${many ? 'w-[84%] max-w-[22rem] shrink-0 snap-start' : 'w-full'}`}>
              <button type="button" onClick={() => onOpen(r)}
                className="flex w-full flex-1 flex-col text-left transition active:scale-[.98]">
                {/* Big photo across the top, text below, so big text never gets squeezed. */}
                {photos[r.id]?.src ? (
                  <img src={photos[r.id].src} alt="" loading="lazy" decoding="async" data-testid="recipe-thumb"
                    className="block aspect-[4/3] w-full bg-line object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} />
                ) : <span className="flex aspect-[4/3] w-full items-center justify-center bg-sunk text-5xl" aria-hidden="true">🍽️</span>}
                <span className="flex w-full flex-1 flex-col p-4">
                  {tag && <span className="mb-1 block text-base font-extrabold text-brand-ink">{tag}</span>}
                  <span className="block text-xl font-extrabold leading-snug [overflow-wrap:anywhere]">{r.title}</span>
                  <span className="mt-1 block text-lg text-ink-soft">
                    About {r.sodiumMg} mg sodium{r.carbsG != null && ` · ${r.carbsG} g carbs`} · {r.minutes} min
                  </span>
                  {!onStar && fav && <span className="mt-1 block text-lg font-bold text-star">★ Favorite</span>}
                  {suggestedBy?.(r) && <span className="mt-1 block text-lg font-bold text-sage-ink" data-testid="suggested-by">💜 {suggestedBy(r)}</span>}
                  {/* As in the video: a clear "View recipe" button on every card */}
                  <span className="mt-auto pt-3">
                    <span className="inline-flex min-h-12 items-center gap-1.5 rounded-xl border-2 border-brand-ink px-4 text-lg font-bold text-brand-ink">
                      View recipe <ChevronIcon size={20} />
                    </span>
                  </span>
                </span>
              </button>
              {onStar && (
                <button type="button" onClick={() => onStar(r)} aria-pressed={fav}
                  aria-label={fav ? `Take ${r.title} out of Favorites` : `Add ${r.title} to Favorites`}
                  className={`flex min-h-12 w-full items-center gap-2 border-0 border-t-2 border-solid px-4 text-left text-lg font-bold ${fav ? 'border-[#f3d08a] bg-[#fff4d6] text-[#8a3d05]' : 'border-line text-ink-soft'}`}>
                  <span aria-hidden="true" className={`text-2xl ${fav ? 'text-star' : ''}`}>{fav ? '★' : '☆'}</span>
                  {fav ? 'Favorite' : starWord}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function RecipeSheet({ recipe: saved, store, note, toast, onClose, fav, onFav, suggested, onRemove, creds, itemState, onHave, inWeek, onWeek, basis, cookFor = null, onCookFor }) {
  const isWeek = saved.id === 'week'
  // The recipe as shown: amounts, steps and cost for the number she is cooking for. `saved` is the recipe as written
  // (shared links send that one). The week's list arrives already changed.
  const r = isWeek ? saved : scaleRecipe(saved, cookFor)
  const people = r.servings
  const photo = useContext(PhotoCtx)[r.id]
  const shopId = useId()
  const cookId = useId()
  const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const [live, setLive] = useState(null) // { source: 'kroger', prices } when the store shares prices
  useEffect(() => {
    let on = true
    if (store?.kroger && creds) fetchPrices({ creds, store, items: r.ingredients.map((i) => i.item) }).then((d) => { if (on) setLive(d) })
    return () => { on = false }
  }, [r.id, store?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const realPrices = live?.source === 'kroger'
  const { buy, total, unpriced } = costOf(r, itemState, live)

  /* Print (Lee, Dec 14): a big-print PDF of this recipe. On a phone it goes to the share sheet, which has Print
     (Home Screen apps can't print directly); on a computer it opens in the PDF viewer. */
  const [printing, setPrinting] = useState(false)
  const [printReady, setPrintReady] = useState(null) // the phone wanted a fresh tap: show "Print now"
  const sendPdf = async (file) => {
    try {
      await deliverPdf(file, { title: r.title, openOnComputer: true })
      setPrintReady(null)
    } catch (e) {
      if (e?.name === 'NotAllowedError') setPrintReady(file)
      else toast('Sorry, the recipe couldn’t be printed. Please try again.')
    }
  }
  const [noPic, setNoPic] = useState(false)
  const printBtn = (
    <button type="button" onClick={() => printRecipe()} disabled={printing} data-testid="recipe-print"
      className={`-ml-1 inline-flex min-h-11 min-w-0 items-center gap-2 whitespace-nowrap rounded-full px-1 text-lg font-bold max-[360px]:text-[5.6vw] text-sage-ink underline-offset-4 active:opacity-70 ${printing ? 'animate-pulse' : ''}`}>
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-ink shadow-sm ring-1 ring-line-strong/60">
        <PrintIcon size={20} className="size-[55%]" />
      </span>
      {printing ? 'Making the page…' : 'Print recipe'}
    </button>
  )
  /* Share (Lee, Dec 14): a link that opens this recipe on the BP Diary site (picture and all), so the person can
     look around the app. Only the dish is shared, never a name. */
  const shareRecipe = async () => {
    setPrinting(true)
    try {
      const how = await shareRecipeLink(saved, photo)
      if (how === 'copied') toast('Link copied. Paste it in a message.')
    } catch {
      toast('Sorry, the recipe couldn’t be shared. Please try again.')
    } finally {
      setPrinting(false)
    }
  }
  const shareBtn = (
    <button type="button" onClick={() => shareRecipe()} disabled={printing} aria-label="Share this recipe" title="Share this recipe"
      data-testid="recipe-share" className="-mr-2 ml-auto flex size-12 shrink-0 items-center justify-center text-ink active:opacity-60">
      <ShareIcon size={28} />
    </button>
  )
  const printRecipe = async () => {
    setPrinting(true)
    try {
      if (isTouchPhone()) toast('In the menu that opens, choose Print.')
      await sendPdf(await makeRecipePdf(r, photo))
    } catch {
      toast('Sorry, the recipe couldn’t be printed. Please try again.')
    } finally {
      setPrinting(false)
    }
  }

  const shareList = async () => {
    const text = shoppingText(r, store, itemState, live)
    try {
      if (navigator.share) {
        await navigator.share({ title: isWeek ? r.title : `Shopping list: ${r.title}`, text })
        return
      }
    } catch (e) {
      if (e?.name === 'AbortError') return
    }
    try {
      await navigator.clipboard.writeText(text)
      toast('Shopping list copied')
    } catch {
      toast('Couldn’t share the list')
    }
  }

  return (
    <Sheet title={r.title} onClose={onClose} labelId="recipe-sheet-h">
      {!isWeek && photo?.src && (
        <figure className="m-0 mb-3" data-testid="recipe-photo">
          <div className="relative">
            <img src={photo.src} alt={photo.ai ? `${r.title}, as pictured by AI` : `A dish like ${r.title}`} decoding="async" className="aspect-[4/3] w-full rounded-2xl bg-line object-cover"
              onError={(e) => { e.currentTarget.closest('figure').style.display = 'none'; setNoPic(true) }} />
            {/* A white AI sparkle in the corner (Lee, Dec 14); tap it for what it means */}
            {photo.ai && (
              <button type="button" onClick={() => toast('Picture made by AI to show this dish. Yours may look a little different.')}
                aria-label="Picture made by AI" title="Picture made by AI" data-testid="ai-sparkle"
                className="absolute bottom-1 right-1 flex size-[min(3.25rem,13vw)] items-center justify-center text-white [filter:drop-shadow(0_1px_1.5px_rgb(0_0_0/.7))_drop-shadow(0_0_8px_rgb(0_0_0/.45))]">
                <SparkleIcon size={40} className="size-[92%]" />
              </button>
            )}
          </div>
          {/* Under the picture: Print recipe (Lee, Dec 14: in place of the "made by AI" note). Example photos keep their credit. */}
          <figcaption className="mt-2">
            <div className="flex items-center gap-3">{printBtn}{shareBtn}</div>
            {!photo.ai && <span className="mt-1 block text-sm text-ink-soft">Example photo, not this exact recipe. Public domain{photo.page ? <> (<a href={photo.page} target="_blank" rel="noopener noreferrer" className="underline">source</a>)</> : ''}.</span>}
          </figcaption>
        </figure>
      )}
      {/* No picture yet (or it didn't load): Print at the top right, above the description */}
      {!isWeek && (!photo?.src || noPic) && <div className="mb-2 flex items-center gap-3">{printBtn}{shareBtn}</div>}
      {r.summary && <p className="m-0 text-lg">{r.summary}</p>}
      {!isWeek && <p className="m-0 mt-2 text-lg font-bold">
        About {r.sodiumMg} mg sodium{r.carbsG != null && ` · ${r.carbsG} g carbs`} per serving · Serves {r.servings} · {r.minutes} min
      </p>}
      {note && (
        <p className="m-0 mt-3 rounded-2xl border-4 border-due bg-due-bg p-4 text-lg font-bold text-due-ink" role="note">{note}</p>
      )}
      {!isWeek && onCookFor && (
        <div className="mt-3 rounded-2xl border-2 border-line bg-card p-3" data-testid="cook-for">
          {/* The words on their own line: beside the buttons they broke into letters at big text (325 px) */}
          <div>
            <span id="cook-for-h" className="block text-lg font-extrabold">Cooking for</span>
            <span role="group" aria-labelledby="cook-for-h" className="mt-1 flex items-center justify-between gap-2">
              <button type="button" aria-label="Cook for one fewer" disabled={people <= COOK_MIN} onClick={() => onCookFor(people - 1)} data-testid="cook-less"
                className="flex size-12 items-center justify-center rounded-full border-2 border-line-strong bg-card text-3xl font-bold leading-none text-ink active:opacity-70 disabled:opacity-40">−</button>
              <span aria-live="polite" data-testid="cook-n" className="min-w-0 flex-1 whitespace-nowrap text-center text-[min(1.5rem,6.4vw)] font-extrabold tabular-nums">{people === 1 ? '1 person' : `${people} people`}</span>
              <button type="button" aria-label="Cook for one more" disabled={people >= COOK_MAX} onClick={() => onCookFor(people + 1)} data-testid="cook-more"
                className="flex size-12 items-center justify-center rounded-full border-2 border-line-strong bg-card text-3xl font-bold leading-none text-ink active:opacity-70 disabled:opacity-40">+</button>
            </span>
          </div>
          {r.scaledFrom ? (
            <p className="m-0 mt-2 text-base text-ink-soft" data-testid="cook-note">
              Amounts changed from the recipe’s {r.scaledFrom === 1 ? '1 serving' : `${r.scaledFrom} servings`}. {people > r.scaledFrom ? 'It may need a bigger pan and a few more minutes.' : 'It may cook a little faster, so check it early.'} Nutrition is per serving and stays the same.
            </p>
          ) : (
            <p className="m-0 mt-2 text-base text-ink-soft">Tap − or + and the amounts change to match. Every recipe will use your number.</p>
          )}
          {cookFor != null && (
            <button type="button" onClick={() => onCookFor(null)} data-testid="cook-reset" className="mt-1 min-h-11 text-left text-base font-bold text-brand-ink underline underline-offset-4">
              Use each recipe’s own amounts
            </button>
          )}
        </div>
      )}
      {isWeek && cookFor != null && (
        <p className="m-0 mt-2 text-lg font-bold" data-testid="cook-week">Amounts are for cooking for {cookFor === 1 ? '1 person' : `${cookFor} people`}. Change it on any recipe.</p>
      )}
      {!isWeek && <NutritionFacts r={r} />}

      {!isWeek && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button type="button" className={btnSecondary} onClick={() => jump(shopId)}>Shopping list</button>
          <button type="button" className={btnPrimary} onClick={() => jump(cookId)}>How to cook it</button>
        </div>
      )}

      <h3 id={shopId} className="m-0 mt-5 scroll-mt-4 text-xl font-extrabold">Shopping list</h3>
      <p className="m-0 mb-1 text-lg text-ink-soft">
        {store ? `For ${store.name}. ` : ''}Tap anything you already have and it comes off the list.
      </p>
      {!realPrices && (
        <p className="m-0 mt-2 rounded-2xl border-2 border-line bg-card p-3 text-lg font-bold" data-testid="price-note">
          {store ? `Prices are typical U.S. prices, not ${store.name}’s own.` : 'Prices are typical U.S. supermarket prices.'}
        </p>
      )}
      {groupedList(r).map((g) => (
        <div key={g.key} className="mt-3">
          <h4 className="m-0 text-lg font-extrabold text-brand-ink">{g.label}</h4>
          <ul className="m-0 mt-1 list-none space-y-2 p-0">
            {g.items.map((i, n) => {
              const have = hasItem(i, itemState)
              const lp = live?.prices?.[i.item]
              const pr = priceOf(i, live)
              return (
                <li key={n}>
                  <button type="button" aria-pressed={have} data-testid="shop-item" onClick={() => onHave(i, !have)}
                    className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left text-lg ${have ? 'border-line bg-transparent text-ink-soft' : 'border-line bg-card'}`}>
                    <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 ${have ? 'border-line-strong bg-line text-ink' : 'border-line-strong bg-card'}`}>
                      {have && <CheckIcon size={18} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block ${have ? 'line-through' : 'font-bold'}`}>{i.item}</span>
                      <span className="block text-base text-ink-soft">
                        {(have ? ['I have it', i.amount] : [i.amount, lp?.aisle, lp?.sale ? 'On sale' : '']).filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {pr > 0 && (
                      <span className={`shrink-0 text-right tabular-nums ${have ? 'line-through' : 'font-extrabold'}`}>
                        {!(realPrices && lp) && <span className="block text-sm font-bold text-ink-soft">about</span>}
                        {money(pr)}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      <div className="mt-4 rounded-2xl border-2 border-brand-ink bg-brand/10 p-4" data-testid="shop-total" role="status">
        <p className="m-0 text-xl font-extrabold">
          {buy.length === 0 ? 'You already have everything.' : total === 0 ? `${buy.length === 1 ? '1 item' : `${buy.length} items`} to buy` : `${realPrices ? 'Total' : 'About'} ${money(total)} for ${buy.length === 1 ? '1 item' : `${buy.length} items`}`}
        </p>
        <p className="m-0 mt-1 text-base text-ink-soft">
          {realPrices
            ? `Prices from ${live.storeName || store.name}. Sale prices included.`
            : store?.kroger
              ? `Estimated prices. Live ${store.name} prices aren’t turned on yet.`
              : store
                ? `Estimated prices. ${store.name} doesn’t share its prices with apps.`
              : 'Estimated prices from typical U.S. supermarkets.'}
          {unpriced > 0 && buy.length > 0 ? ` ${unpriced === 1 ? '1 item has' : `${unpriced} items have`} no price.` : ''}
        </p>
      </div>

      {!isWeek && (
        <>
      <h3 id={cookId} className="m-0 mb-2 mt-6 scroll-mt-4 text-xl font-extrabold">How to cook it</h3>
      <ol className="m-0 space-y-2 pl-6 text-lg">
        {r.steps.map((s, n) => <li key={n}>{s}</li>)}
      </ol>
        </>
      )}

      {basis && (
        <div className="mt-6 rounded-2xl border-2 border-line bg-card p-4" data-testid="recipe-basis">
          <h3 className="m-0 text-xl font-extrabold">How this recipe was picked</h3>
          <ul className="m-0 mt-2 list-none space-y-1 p-0 text-lg">
            {basis.map(([k, v]) => <li key={k}><span className="font-extrabold">{k}:</span> {v}</li>)}
          </ul>
        </div>
      )}

      <div className="mt-6 space-y-3">
        {onWeek && (
          <button type="button" className={inWeek ? btnSecondary : btnPrimary} aria-pressed={inWeek} onClick={() => onWeek(!inWeek)}>
            {inWeek ? '✓ On this week’s list. Tap to take it off' : 'Add to this week’s list'}
          </button>
        )}
        {suggested && <p className="m-0 text-lg font-bold text-sage-ink">💜 {suggested}</p>}
        {onFav && (
          <button type="button" className={btnSecondary} aria-pressed={!!fav} onClick={onFav}>
            {fav ? '★ In Favorites. Tap to take it out' : '☆ Add to Favorites'}
          </button>
        )}
        <button type="button" className={onWeek && !inWeek ? btnSecondary : btnPrimary} onClick={shareList}>
          <ShareIcon size={22} /> Share shopping list
        </button>
        {printReady && (
          <button type="button" className={btnPrimary} onClick={() => sendPdf(printReady)}>🖨️ Print now</button>
        )}
        <button type="button" className={btnSecondary} onClick={onClose}>Done</button>
        {onRemove && <button type="button" onClick={onRemove} className={linkBtn}>Remove this recipe</button>}
      </div>
    </Sheet>
  )
}

/** A Nutrition Facts label (per serving, estimated), laid out like the one on food packages. */
function NutritionFacts({ r }) {
  if (!hasFacts(r)) {
    return <p className="m-0 mt-3 text-base text-ink-soft" data-testid="nutrition-none">Nutrition Facts for this recipe are being worked out. Check back in a minute.</p>
  }
  return (
    <Fold id="nutrition" headingId="nutrition-h" level={3} className="mt-4" bodyClass="px-3 pb-3"
      title="Nutrition Facts" summary={`Fat, sugar, fiber, protein and more, per serving`}>
    <section aria-label="Nutrition Facts per serving" className="rounded-xl border-[3px] border-ink bg-card p-3 text-ink" data-testid="nutrition-facts">
      <p className="m-0 border-0 border-b-[6px] border-solid border-ink pb-1 text-base">Estimated per serving · Serves {r.servings}</p>
      <dl className="m-0">
        {factRows(r).filter((x) => !x.hide).map((x) => (
          <div key={x.key} className={`flex items-baseline justify-between gap-3 border-0 border-b border-solid border-ink/40 py-1 ${x.indent === 2 ? 'pl-8' : x.indent ? 'pl-5' : ''}`}>
            <dt className={`text-lg ${x.indent ? '' : 'font-extrabold'}`}>{x.label}</dt>
            {x.value !== null || x.key === 'added' ? <dd className="m-0 text-lg tabular-nums">{x.value ?? ''}</dd> : <dd className="m-0 text-lg text-ink-soft">—</dd>}
          </div>
        ))}
      </dl>
      <p className="m-0 mt-2 text-base text-ink-soft">Estimates from typical ingredients, not lab-tested. Package labels may differ.</p>
    </section>
    </Fold>
  )
}

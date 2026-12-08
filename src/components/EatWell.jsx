import { useEffect, useRef, useState } from 'react'
import { medsOf } from '../lib/meds.js'
import {
  ALLERGIES, CONDITIONS, PLANS, STARTER_RECIPES, planOf, cleanRecipe, dietOf, dietProblem, fetchWeeklyRecipes, findStores, groupedList, readDiet,
  combineRecipes, costOf, fetchPrices, weekPlanOf, hasItem, itemKey, medRules, money, otherAllergies, pantryItems, priceOf, recipeNote, recipeProblem, recipesOf, shoppingText, weekOf,
} from '../lib/recipes.js'
import { CheckIcon, ChevronIcon, ShareIcon } from './Icons.jsx'
import Sheet from './Sheet.jsx'
import { btnPrimary, btnSecondary, field } from './ui.js'

const RETRY_MS = 6 * 3600000 // after a failed weekly request, wait before asking again
const STEPS = ['health', 'meds', 'store']
const linkBtn = 'min-h-12 w-full text-lg font-bold text-brand underline underline-offset-4'

/**
 * Meals tab (Eat Well). First time: a 3-step setup (health needs and allergies → medicines → store).
 * Then, top to bottom: what the recipes fit → new this week → cook with what you have → my recipes.
 * Every recipe is checked against her medicines and health needs; risky ones are left out.
 */
export default function EatWell({ settings, setSettings, readOnly, who, creds, toast, onDoctor }) {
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
      meds={meds} rules={rules} diet={readOnly ? { ...diet, conditions: [], allergies: [], other: [] } : diet} store={store}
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
      <p className="m-0 text-lg font-bold text-ink-soft">{editing ? 'Change Meals settings' : 'Set up Meals'} · Step {step + 1} of 3</p>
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
    <label data-testid={testid} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border-2 px-4 py-2 text-lg font-bold ${checked ? 'border-brand bg-brand/10' : 'border-line bg-card'}`}>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 peer-focus-visible:outline peer-focus-visible:outline-4 peer-focus-visible:outline-brand ${checked ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-card'}`}>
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
      <h1 ref={h} id="setup-h" tabIndex={-1} className="m-0 text-2xl font-extrabold">Your health needs</h1>
      <p className="m-0 mt-1 text-lg">So every recipe fits you, tell us in your own words, or check the boxes below.</p>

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
              <label key={p.key} data-testid={`plan-${p.key}`} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border-2 px-4 py-2 text-lg font-bold ${on ? 'border-brand bg-brand/10' : 'border-line bg-card'}`}>
                <input type="radio" name="plan" className="peer sr-only" checked={on} onChange={() => setPlan(p.key)} />
                <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:outline peer-focus-visible:outline-4 peer-focus-visible:outline-brand ${on ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-card'}`}>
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
        Your answers stay on this phone. When new recipes are made, they’re sent without your name so the recipes fit.
      </p>
      <div className="mt-5">
        <button type="button" className={btnPrimary}
          onClick={() => onSave({ plan, conditions, allergies, other: otherAllergies(other), avoid: otherAllergies(avoid), notes: notes.trim().slice(0, 500) })}>
          {none ? 'None of these. Next' : 'Next'}
        </button>
      </div>
    </>
  )
}

function MedsStep({ h, meds, rules, onDoctor, onNext, onBack }) {
  return (
    <>
      <h1 ref={h} id="setup-h" tabIndex={-1} className="m-0 text-2xl font-extrabold">Your medicines</h1>
      <p className="m-0 mt-1 text-lg">Some foods don’t mix with some medicines. Every recipe is checked against the medicines saved in My medications on the Doctor tab.</p>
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
    if (!navigator.geolocation) { setErr('This phone can’t share its location. Type your ZIP code instead.'); return }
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
      <h1 ref={h} id="setup-h" tabIndex={-1} className="m-0 text-2xl font-extrabold">Your grocery store</h1>
      <p className="m-0 mt-1 text-lg">Pick the store you shop at, and shopping lists will be made for it.</p>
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
                <label key={st.id} className={`flex min-h-16 cursor-pointer items-center gap-4 rounded-2xl border-2 px-4 py-3 ${on ? 'border-brand bg-brand/10' : 'border-line bg-card'}`}>
                  <input type="radio" name="store" className="peer sr-only" checked={on} onChange={() => setPick(st)} />
                  <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:outline peer-focus-visible:outline-4 peer-focus-visible:outline-brand ${on ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-card'}`}>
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

// ------------------------------------------------------------------- home ----
function MealsHome({ settings, setSettings, readOnly, who, creds, toast, meds, rules, diet, store, onChange }) {
  const saved = recipesOf(settings)
  const week = weekOf()
  const [status, setStatus] = useState(null) // null | 'loading' | { error }
  const [open, setOpen] = useState(null)
  const [pantry, setPantry] = useState('')
  const [cook, setCook] = useState(null) // null | 'loading' | { error } | { recipes }
  const asked = useRef(false)

  // Once a week: ask for 3 new recipes and add them to her list.
  useEffect(() => {
    if (readOnly || !creds || asked.current) return
    if (settings.recipeWeek === week) return
    if (settings.recipeTry && Date.now() - settings.recipeTry < RETRY_MS) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    asked.current = true
    setStatus('loading')
    fetchWeeklyRecipes({ creds, meds, diet, have: [...saved, ...STARTER_RECIPES].map((r) => r.title) })
      .then((fresh) => {
        const added = fresh.map((r) => cleanRecipe(r, { week, id: `w-${week}-${r.id}` }))
        setSettings((s) => {
          const old = recipesOf(s)
          const titles = new Set(old.map((r) => r.title.toLowerCase()))
          const next = [...added.filter((r) => !titles.has(r.title.toLowerCase())), ...old].slice(0, 60)
          return { ...s, recipes: next, recipeWeek: week, recipeTry: 0 }
        })
        setStatus(null)
      })
      .catch((err) => {
        setSettings((s) => ({ ...s, recipeTry: Date.now() }))
        setStatus({ error: err?.message || 'That didn’t work this time. Please try again later.' })
      })
  }, [readOnly, creds, week]) // eslint-disable-line react-hooks/exhaustive-deps

  // Checked on this phone too: recipes that clash with her medicines or health needs are left out.
  const fits = (r) => !recipeProblem(r, rules) && !dietProblem(r, diet)
  const all = [...saved, ...STARTER_RECIPES]
  const hidden = all.filter((r) => !fits(r)).length
  const weekIds = weekPlanOf(settings)
  const weekRecipes = weekIds.map((id) => all.find((r) => r.id === id)).filter((r) => r && fits(r))
  const thisWeek = saved.filter((r) => r.week === week && fits(r))
  const rest = [...saved.filter((r) => r.week !== week), ...STARTER_RECIPES].filter(fits)
  const plan = planOf(diet)
  const needs = [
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
      const ok = found.map((r) => cleanRecipe(r, { id: `k-${Date.now()}-${r.id}`, fromKitchen: true })).filter(fits)
      setCook(ok.length ? { recipes: ok } : { error: 'No safe meals came back for those foods. Try adding a few more items.' })
    } catch (e) {
      setCook({ error: e?.message || 'That didn’t work this time. Please try again later.' })
    }
  }
  const saveRecipe = (r) => {
    setSettings((s) => ({ ...s, recipes: [cleanRecipe(r, { id: `s-${Date.now()}` }), ...recipesOf(s)].slice(0, 60) }))
    setCook((c) => (c?.recipes ? { recipes: c.recipes.filter((x) => x.id !== r.id) } : c))
    setOpen(null)
    toast('Saved to My recipes')
  }
  const remove = (r) => {
    if (!window.confirm(`Remove “${r.title}” from your recipes?`)) return
    setSettings((s) => ({ ...s, recipes: recipesOf(s).filter((x) => x.id !== r.id) }))
    setOpen(null)
    toast('Recipe removed')
  }

  return (
    <section aria-labelledby="eat-h">
      <h1 id="eat-h" tabIndex={-1} className="m-0 text-2xl font-extrabold">Meals</h1>
      <p className="m-0 mt-1 text-lg">
        {plan.key === 'mediterranean' ? 'Mediterranean-style meals, as your doctor recommended, kept low in sodium.' : 'Heart-healthy meals that are low in sodium.'} The American Heart Association suggests less than 1,500 mg of sodium a day for most adults with high blood pressure.
      </p>

      {/* 1. What every recipe here fits */}
      <div data-testid="med-check" className="mt-4 rounded-3xl border-2 border-line bg-card p-5">
        <h2 className="m-0 text-xl font-extrabold">{readOnly ? `Checked against ${who ? `${who}’s` : 'their'} medicines` : 'Recipes here fit your needs'}</h2>
        <ul className="m-0 mt-2 list-none space-y-2 p-0 text-lg">
          {needs.map((n) => <li key={n.key}><span className="font-extrabold">{n.label}:</span> {n.note}</li>)}
          {meds.length === 0
            ? <li>No medicines saved yet{readOnly ? '.' : '. Add them on the Doctor tab and recipes get checked against them.'}</li>
            : rules.length === 0
              ? <li>{meds.length === 1 ? '1 medicine' : `${meds.length} medicines`} checked. Nothing here is known to be a problem with {readOnly ? 'them' : 'yours'}.</li>
              : rules.map((r) => <li key={r.key}><span className="font-extrabold">{r.med}:</span> {r.text}</li>)}
          {!readOnly && <li><span className="font-extrabold">Store:</span> {store ? `${store.name}${store.address ? `, ${store.address}` : ''}` : 'None picked yet.'}</li>}
        </ul>
        {hidden > 0 && <p className="m-0 mt-3 text-lg font-bold">{hidden === 1 ? '1 recipe was' : `${hidden} recipes were`} left out because of this.</p>}
        {!readOnly && <button type="button" className={`${btnSecondary} mt-4`} onClick={onChange}>Change my health needs, medicines or store</button>}
        <p className="m-0 mt-3 text-base text-ink-soft">Always follow your doctor’s or dietitian’s advice about food.</p>
      </div>

      {/* Shop: this week's meals in one list */}
      {!readOnly && (
        <div className="mt-6 rounded-3xl border-2 border-brand bg-brand/10 p-5" data-testid="week-list">
          <h2 className="m-0 text-xl font-extrabold">This week’s shopping list</h2>
          {weekRecipes.length === 0 ? (
            <p className="m-0 mt-1 text-lg">Pick meals for the week: open a recipe and tap <b>Add to this week’s list</b>. Everything goes on one shopping list.</p>
          ) : (
            <>
              <p className="m-0 mt-1 text-lg">
                {weekRecipes.length === 1 ? '1 meal' : `${weekRecipes.length} meals`}: {weekRecipes.map((r) => r.title).join(', ')}.
              </p>
              <button type="button" className={`${btnPrimary} mt-3`} onClick={() => setOpen(combineRecipes(weekRecipes))}>
                Open the shopping list
              </button>
              <button type="button" className={`${linkBtn} mt-1`} onClick={() => {
                if (!window.confirm('Start a new list? This takes all meals off this week’s list.')) return
                setSettings((s) => ({ ...s, weekPlan: [] }))
              }}>
                Start a new list
              </button>
            </>
          )}
        </div>
      )}

      {/* 2. Plan: this week's new recipes */}
      {(status || thisWeek.length > 0) && (
        <>
          <h2 className="m-0 mb-2 mt-7 text-xl font-extrabold">New this week</h2>
          {status === 'loading' && <p className="m-0 text-lg" role="status">Getting this week’s new recipes…</p>}
          {status?.error && <p className="m-0 text-lg text-ink-soft" role="status">{status.error}</p>}
          <RecipeList list={thisWeek} onOpen={setOpen} badge="New" />
        </>
      )}

      {/* 3. Cook: from what's in the kitchen */}
      {!readOnly && (
        <div className="mt-7 rounded-3xl border-2 border-line bg-card p-5">
          <h2 className="m-0 text-xl font-extrabold">Cook with what you have</h2>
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
              <RecipeList list={cook.recipes} onOpen={setOpen} badge="From your kitchen" />
            </div>
          )}
        </div>
      )}

      {/* 4. Everything saved */}
      <h2 className="m-0 mb-2 mt-7 text-xl font-extrabold">{readOnly ? 'Recipes' : 'My recipes'}</h2>
      {!readOnly && <p className="m-0 mb-3 text-base text-ink-soft">New recipes are added here every week.</p>}
      <RecipeList list={rest} onOpen={setOpen} />

      <p className="m-0 mt-5 text-base text-ink-soft">
        Sodium and carbs are estimates. At the store, look for “no salt added,” “unsalted” or “low sodium” on the label.
      </p>

      {open && (
        <RecipeSheet recipe={open} store={readOnly ? null : store} note={recipeNote(open, rules)} toast={toast} onClose={() => setOpen(null)}
          creds={readOnly ? null : creds} itemState={settings.itemState || {}}
          onHave={(ing, have) => setSettings((s) => ({ ...s, itemState: { ...(s.itemState || {}), [itemKey(ing.item)]: have } }))}
          inWeek={weekIds.includes(open.id)}
          onWeek={readOnly || open.fromKitchen || open.id === 'week' ? null : (on) => {
            setSettings((s) => ({ ...s, weekPlan: on ? [...weekPlanOf(s).filter((x) => x !== open.id), open.id] : weekPlanOf(s).filter((x) => x !== open.id) }))
            toast(on ? 'Added to this week’s list' : 'Taken off this week’s list')
          }}
          onSave={open.fromKitchen && !readOnly ? () => saveRecipe(open) : null}
          onRemove={!readOnly && !open.starter && !open.fromKitchen && open.id !== 'week' ? () => remove(open) : null} />
      )}
    </section>
  )
}

function RecipeList({ list, onOpen, badge }) {
  if (!list.length) return null
  return (
    <ul className="m-0 list-none space-y-3 p-0">
      {list.map((r) => (
        <li key={r.id}>
          <button type="button" onClick={() => onOpen(r)}
            className="flex w-full items-center gap-3 rounded-3xl border border-line bg-card p-4 text-left elev transition active:scale-[.98]">
            <span className="min-w-0 flex-1">
              {badge && <span className="mb-1 block text-base font-extrabold text-brand">{badge}</span>}
              <span className="block text-xl font-extrabold [overflow-wrap:anywhere]">{r.title}</span>
              <span className="mt-1 block text-lg text-ink-soft">
                About {r.sodiumMg} mg sodium{r.carbsG != null && ` · ${r.carbsG} g carbs`} · {r.minutes} min
              </span>
            </span>
            <ChevronIcon size={24} />
          </button>
        </li>
      ))}
    </ul>
  )
}

function RecipeSheet({ recipe: r, store, note, toast, onClose, onSave, onRemove, creds, itemState, onHave, inWeek, onWeek }) {
  const isWeek = r.id === 'week'
  const [live, setLive] = useState(null) // { source: 'kroger', prices } when the store shares prices
  useEffect(() => {
    let on = true
    if (store?.kroger && creds) fetchPrices({ creds, store, items: r.ingredients.map((i) => i.item) }).then((d) => { if (on) setLive(d) })
    return () => { on = false }
  }, [r.id, store?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const realPrices = live?.source === 'kroger'
  const { buy, total, unpriced } = costOf(r, itemState, live)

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
      {r.summary && <p className="m-0 text-lg">{r.summary}</p>}
      {!isWeek && <p className="m-0 mt-2 text-lg font-bold">
        About {r.sodiumMg} mg sodium{r.carbsG != null && ` · ${r.carbsG} g carbs`} per serving · Serves {r.servings} · {r.minutes} min
      </p>}
      {note && (
        <p className="m-0 mt-3 rounded-2xl border-4 border-due bg-due-bg p-4 text-lg font-bold text-due-ink" role="note">{note}</p>
      )}

      <h3 className="m-0 mt-5 text-xl font-extrabold">Shopping list</h3>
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
          <h4 className="m-0 text-lg font-extrabold text-brand">{g.label}</h4>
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
                        {have ? 'I have it' : [i.amount, lp?.aisle, lp?.sale ? 'On sale' : ''].filter(Boolean).join(' · ')}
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
      <div className="mt-4 rounded-2xl border-2 border-brand bg-brand/10 p-4" data-testid="shop-total" role="status">
        <p className="m-0 text-xl font-extrabold">
          {buy.length === 0 ? 'You already have everything.' : `${realPrices ? 'Total' : 'About'} ${money(total)} for ${buy.length === 1 ? '1 item' : `${buy.length} items`}`}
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
      <h3 className="m-0 mb-2 mt-6 text-xl font-extrabold">Steps</h3>
      <ol className="m-0 space-y-2 pl-6 text-lg">
        {r.steps.map((s, n) => <li key={n}>{s}</li>)}
      </ol>
        </>
      )}

      <div className="mt-6 space-y-3">
        {onWeek && (
          <button type="button" className={inWeek ? btnSecondary : btnPrimary} aria-pressed={inWeek} onClick={() => onWeek(!inWeek)}>
            {inWeek ? '✓ On this week’s list. Tap to take it off' : 'Add to this week’s list'}
          </button>
        )}
        {onSave && <button type="button" className={btnPrimary} onClick={onSave}>Save to My recipes</button>}
        <button type="button" className={onSave || (onWeek && !inWeek) ? btnSecondary : btnPrimary} onClick={shareList}>
          <ShareIcon size={22} /> Share shopping list
        </button>
        <button type="button" className={btnSecondary} onClick={onClose}>Done</button>
        {onRemove && <button type="button" onClick={onRemove} className={linkBtn}>Remove this recipe</button>}
      </div>
    </Sheet>
  )
}

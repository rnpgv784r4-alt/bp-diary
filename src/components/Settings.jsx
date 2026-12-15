import { useRef, useState } from 'react'
import { APP_VERSION } from '../lib/version.js'
import { UNLOCK_EVENT } from '../lib/credits.js'
import { VERSES, TRANSLATION, nkjvLink } from '../data/verses.js'
import { downloadBackup, mergeReadings, readBackupFile } from '../lib/backup.js'
import { fmtClock } from '../lib/dates.js'
import { mergeSettings } from '../lib/storage.js'
import { btnPrimary, btnSecondary, card, field } from './ui.js'
import { isShared, passage, sharePassage, toggleShared } from '../lib/verseShare.js'
import Appearance from './Appearance.jsx'

const textCls =
  'min-h-14 w-full rounded-2xl border-2 border-field-line bg-field px-4 text-xl font-semibold text-ink focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20'
const numCls = `${textCls} text-center font-extrabold`

export default function Settings({ settings, setSettings, readings, setReadings, favorites, setFavorites, toast, onReminders, theme, familySlot, topSlot, musicSlot, notifySlot, setupSlot, onDoctors, familyOn }) {
  const [typedRef, setTypedRef] = useState('')
  const sendFamily = (v) => {
    const on = !isShared(settings, v.ref)
    setSettings((s) => ({ ...s, sharedVerses: toggleShared(s, v) }))
    toast(on ? 'Sent to your family' : 'Taken back from your family')
  }
  const [form, setForm] = useState({
    name: settings.name,
    targetSys: String(settings.target?.sys ?? 120),
    targetDia: String(settings.target?.dia ?? 80),
  })
  const fileRef = useRef(null)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  function save(e) {
    e.preventDefault()
    const ts = Number(form.targetSys)
    const td = Number(form.targetDia)
    const target = {
      sys: ts >= 90 && ts <= 180 ? Math.round(ts) : 120,
      dia: td >= 50 && td <= 110 ? Math.round(td) : 80,
    }
    setSettings((s) => ({ ...s, name: form.name.trim(), target }))
    setForm((f) => ({ ...f, targetSys: String(target.sys), targetDia: String(target.dia) }))
    toast('Saved')
  }

  async function restore(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const b = await readBackupFile(file)
      if (!window.confirm(`Restore ${b.readings.length} readings from this backup? Readings already on this device are kept.`)) return
      setReadings((cur) => mergeReadings(cur, b.readings))
      if (b.settings) setSettings((s) => mergeSettings({ ...b.settings, ...pick(s) }))
      setFavorites((f) => [...new Set([...f, ...b.favorites])])
      toast('Backup restored')
    } catch (err) {
      toast(/backup|large/i.test(err?.message || '') ? err.message : 'That file couldn’t be read.')
    }
  }
  // Keep anything already filled in on this phone; fill gaps from the backup.
  const pick = (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v !== '' && v != null))

  const favVerses = VERSES.filter((v) => favorites.includes(v.ref))
  const r = settings.reminders

  return (
    <section aria-labelledby="me-h">
      <h1 id="me-h" tabIndex={-1} className="sr-only">Me</h1>{/* no visible page title (Lee, Dec 10) */}
      {setupSlot}{/* "Finish setting up" when interview questions were skipped (Lee, Dec 14) */}
      {topSlot}

      {notifySlot}{/* her notifications, above Appearance (Lee, Dec 13) */}
      {theme && <Appearance theme={theme} />}
      {musicSlot}

      <form onSubmit={save} className={`${card} mb-5 space-y-4`}>
        <div>
          <label htmlFor="s-name" className="mb-1 block text-lg font-extrabold">What should we call you?</label>
          <input id="s-name" className={textCls} autoComplete="given-name" value={form.name} onChange={set('name')} />
        </div>
        <p className="m-0 rounded-2xl bg-sunk p-3 text-lg">
          Your doctors and their phone numbers are on the <b>Doctor</b> tab.
          {onDoctors && <> <button type="button" onClick={onDoctors} className="font-bold text-brand-ink underline underline-offset-4">Open my doctors</button></>}
        </p>
        <fieldset>
          <legend className="text-lg font-extrabold">My target blood pressure</legend>
          <span className="mb-2 block text-base text-ink-soft">Usually under 120/80. Only change this if your doctor gave you a different goal.</span>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <input aria-label="Target top number" inputMode="numeric" className={numCls} value={form.targetSys}
              onChange={(e) => setForm((f) => ({ ...f, targetSys: e.target.value.replace(/\D/g, '').slice(0, 3) }))} />
            <span className="text-3xl text-ink-soft" aria-hidden="true">/</span>
            <input aria-label="Target bottom number" inputMode="numeric" className={numCls} value={form.targetDia}
              onChange={(e) => setForm((f) => ({ ...f, targetDia: e.target.value.replace(/\D/g, '').slice(0, 3) }))} />
          </div>
        </fieldset>
        <button type="submit" className={btnPrimary}>Save</button>
      </form>

      <div className={`${card} mb-5`}>
        <fieldset className="m-0 border-0 p-0" data-testid="rest-plan">
          <legend className="mb-2 block p-0 text-lg font-extrabold">Before each reading</legend>
          {[
            { id: 'doctor', title: 'Rest 2 minutes, one reading', note: 'The simple way. One reading each time.' },
            { id: 'aha', title: 'AHA way: rest 5 minutes, two readings', note: 'Wait 1 minute and take another. The two are averaged. Recommended by the American Heart Association. You can always skip the second.' },
          ].map((p) => (
            <label key={p.id} className="mb-2 flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border-2 border-line p-3 has-[:checked]:border-brand-ink">
              <input type="radio" name="rest-plan" className="size-7 shrink-0 accent-brand" checked={settings.restPlan === p.id}
                onChange={() => { setSettings((s) => ({ ...s, restPlan: p.id })); toast(p.id === 'aha' ? 'AHA way: 5 minutes, two readings' : '2 minutes, one reading') }} />
              <span>
                <span className="block text-lg font-extrabold">{p.title}</span>
                <span className="block text-base text-ink-soft">{p.note}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </div>

      {familySlot}

      <div className={`${card} mb-5`}>
        <h2 className="mb-1 text-lg font-extrabold">⏰ Reminders</h2>
        <p className="text-base">
          {r.configured ? `Morning ${fmtClock(r.morning)} · Evening ${fmtClock(r.evening)}` : 'Not set up yet.'}
        </p>
        <button type="button" className={btnSecondary} onClick={onReminders}>Set Reminder Times &amp; Calendar Alarms</button>
      </div>

      <div className={`${card} mb-5`}>
        <h2 className="mb-2 text-lg font-extrabold">♥ My favorite verses</h2>
        {!favVerses.length && <p className="m-0 text-base text-ink-soft">Tap ♡ Save Favorite on an Evening Blessing to keep it here.</p>}
        {favVerses.map((v) => (
          <figure key={v.ref} className="mx-0 mb-3 mt-0 rounded-2xl border-2 border-line bg-sunk p-4">
            <blockquote className="m-0 font-serif text-lg">&ldquo;{v.text}&rdquo;</blockquote>
            <figcaption className="mt-2">
              <span className="block font-bold">{v.ref} <span className="font-normal text-ink-soft">({TRANSLATION})</span></span>
              <span className="mt-2 flex gap-2">
                <a href={nkjvLink(v.ref)} target="_blank" rel="noopener noreferrer"
                  className="flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-line-strong bg-card px-3 text-base font-bold text-brand-ink">Read in NKJV ↗</a>
                <button type="button" aria-label={`Remove ${v.ref} from favorites`}
                  onClick={() => setFavorites((f) => f.filter((x) => x !== v.ref))}
                  className="flex size-12 items-center justify-center rounded-xl border-2 border-heart/50 bg-card text-xl text-heart">♥</button>
              </span>
              <span className="mt-2 flex gap-2">
                <button type="button" onClick={() => sharePassage(v, toast, settings.name)}
                  className="flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-brand-ink bg-brand px-3 text-base font-bold text-on-brand">Share or copy</button>
                {familyOn && (
                  <button type="button" onClick={() => sendFamily(v)} aria-pressed={isShared(settings, v.ref)}
                    className="flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-brand-ink bg-card px-3 text-base font-bold text-brand-ink">
                    {isShared(settings, v.ref) ? '✓ Sent to family' : 'Send to family'}
                  </button>
                )}
              </span>
            </figcaption>
          </figure>
        ))}
        <form className="mt-4 border-0 border-t-2 border-solid border-line pt-4" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="any-passage" className="mb-1 block text-lg font-extrabold">Share another passage you love</label>
          <input id="any-passage" className={field} value={typedRef} maxLength={40} autoComplete="off"
            placeholder="Like Psalm 91" onChange={(e) => setTypedRef(e.target.value)} />
          <span className="mt-2 flex gap-2">
            <button type="button" disabled={!typedRef.trim()} onClick={() => sharePassage(passage(typedRef), toast, settings.name)}
              className="flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-brand-ink bg-brand px-3 text-base font-bold text-on-brand disabled:opacity-50">Share or copy</button>
            {familyOn && (
              <button type="button" disabled={!typedRef.trim()} onClick={() => { sendFamily(passage(typedRef)); setTypedRef('') }}
                className="flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-brand-ink bg-card px-3 text-base font-bold text-brand-ink disabled:opacity-50">Send to family</button>
            )}
          </span>
        </form>
      </div>

      <div className={`${card} mb-5`}>
        <h2 className="mb-1 text-lg font-extrabold">💾 Backup / Restore Data</h2>
        <p className="text-base">
          Your readings are stored only on this device. Save a backup file now and then, and keep it in Files,
          iCloud Drive, Google Drive or email it to yourself. You can restore it on a new device.
        </p>
        <div className="space-y-3">
          <button type="button" className={btnPrimary} onClick={() => { downloadBackup({ readings, settings, favorites }); toast('Backup saved') }}>
            ⬇️ Save Backup File
          </button>
          <button type="button" className={btnSecondary} onClick={() => fileRef.current?.click()}>⬆️ Restore from Backup</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={restore} />
        </div>
        <p className="mb-0 mt-3 text-base text-ink-soft">{readings.length} readings saved on this device.</p>
      </div>
      <VersionLine />
    </section>
  )
}

/**
 * "App version N" at the bottom of Me, on her device and on family devices (Lee, Dec 14: it was missing on his
 * family Me tab). Tap it 5 times to type the private AI credits key. Nothing happens for anyone else.
 */
export function VersionLine() {
  const taps = useRef({ n: 0, t: 0 })
  const tap = () => {
    const now = Date.now()
    taps.current = now - taps.current.t < 1500 ? { n: taps.current.n + 1, t: now } : { n: 1, t: now }
    if (taps.current.n >= 5) { taps.current = { n: 0, t: 0 }; window.dispatchEvent(new Event(UNLOCK_EVENT)); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  }
  return <p className="mb-0 select-none text-center text-base text-ink-soft" data-testid="app-version" onClick={tap}>App version {APP_VERSION}</p>
}

import { useEffect, useRef, useState } from 'react'
import { STEPS } from '../lib/onboard.js'
import { blankDoctor, doctorsOf, DOCTOR_TYPES, withDoctors } from '../lib/doctors.js'
import { blankMed, medsOf } from '../lib/meds.js'
import { fetchFamily, fmtCode, isCodeShape } from '../lib/sync.js'
import { turnOnFollowerNotices } from '../lib/push.js'
import { writeJSON } from '../lib/storage.js'
import OverviewVideo, { WatchButton } from './OverviewVideo.jsx'
import { btnPrimary, btnSecondary, field } from './ui.js'

/* ---------- pieces every question uses ---------- */
const Why = ({ children }) => (
  <div className="rounded-2xl bg-ok-bg p-4 text-ok-ink">
    <p className="m-0 text-base font-extrabold">Why we ask</p>
    <p className="m-0 mt-1 text-lg leading-snug">{children}</p>
  </div>
)
/** "Find it later": a picture of the real screen with an orange ring around the spot (Lee, Dec 14). */
const Where = ({ img, path, note, onZoom }) => (
  <div className="flex items-start gap-3.5 rounded-2xl border-2 border-line bg-card p-3">
    {img && (
      <button type="button" onClick={() => onZoom(img)} aria-label="Show a bigger picture of where this is" className="shrink-0 p-0">
        <img src={`./guide/ref-${img}.jpg`} alt="" className="h-48 w-[5.5rem] rounded-xl border border-line object-cover object-top" />
      </button>
    )}
    <div>
      <p className="m-0 text-base font-extrabold text-brand-ink">Find it later</p>
      <p className="m-0 mt-1 text-lg font-bold leading-snug">{path}</p>
      {note && <p className="m-0 mt-1 text-base text-ink-soft">{note}</p>}
    </div>
  </div>
)
const Choice = ({ on, title, sub, onClick }) => (
  <button type="button" aria-pressed={on} onClick={onClick}
    className={`flex w-full items-center gap-3.5 rounded-2xl bg-card p-4 text-left ${on ? 'border-[3px] border-brand' : 'border-2 border-line'}`}>
    <span className={`flex size-7 shrink-0 items-center justify-center rounded-full border-[2.5px] ${on ? 'border-brand' : 'border-field-line'}`}>
      {on && <span className="size-3.5 rounded-full bg-brand" />}
    </span>
    <span><span className="block text-lg font-extrabold leading-snug">{title}</span>{sub && <span className="block text-base text-ink-soft">{sub}</span>}</span>
  </button>
)
const Err = ({ children }) => children ? <p role="alert" className="m-0 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{children}</p> : null
const SkipLink = ({ onClick }) => (
  <button type="button" onClick={onClick} className="block min-h-12 w-full text-lg font-semibold text-ink-soft underline underline-offset-4">Skip for now</button>
)
const fmtTime = (t) => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}` }

/**
 * First-open interview (Lee, Dec 14). One question per screen, each saying why it's asked and where it lives later.
 * Every screen has Skip for now; skipped questions are offered again by "Finish setting up" on Me.
 *  steps: the questions to ask (default all, or only the skipped ones from Me); welcome: show "Who will use this phone?".
 */
export default function Setup({ settings, setSettings, fam, theme, alertsKey, steps = STEPS, welcome = true, onFollowed, onDone, toast }) {
  const [at, setAt] = useState(welcome ? 'welcome' : steps[0])
  const [role, setRole] = useState('own')
  const [skipped, setSkipped] = useState(() => new Set(settings.setupSkipped || []))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [video, setVideo] = useState(null) // { which, at }
  const [zoom, setZoom] = useState(null)
  const top = useRef(null)
  useEffect(() => { top.current?.scrollTo?.(0, 0); setErr('') }, [at])

  // local copies of the answers, saved when she taps Next
  const [name, setName] = useState(settings.name || '')
  const [sys, setSys] = useState(String(settings.target?.sys ?? 120))
  const [dia, setDia] = useState(String(settings.target?.dia ?? 80))
  const [am, setAm] = useState(settings.reminders?.morning || '08:00')
  const [pm, setPm] = useState(settings.reminders?.evening || '20:00')
  const [docs, setDocs] = useState(() => { const d = doctorsOf(settings); return d.length ? d : [blankDoctor()] })
  const [medName, setMedName] = useState('')
  const [medStrength, setMedStrength] = useState('')
  const [notify, setNotify] = useState(null) // true | false | message
  const [code, setCode] = useState('')

  const list = role === 'own' ? steps : ['fname', 'fcode']
  const idx = list.indexOf(at)
  const next = () => (idx >= 0 && idx < list.length - 1 ? list[idx + 1] : 'done')
  const advance = (id) => { setSkipped((s) => { const n = new Set(s); n.delete(id); return n }); setAt(next()) }
  const skip = () => {
    if (at === 'welcome') { setAt(role === 'own' ? steps[0] : 'fname'); return }
    if (STEPS.includes(at)) setSkipped((s) => new Set(s).add(at))
    setAt(at === 'done' ? at : next())
    if (at === 'done') finish()
  }
  const finish = () => {
    setSettings((s) => ({ ...s, setupDone: true, setupSkipped: [...skipped].filter((k) => STEPS.includes(k)) }))
    onDone()
  }

  const save = {
    name() {
      const clean = name.trim().replace(/\s+/g, ' ').slice(0, 30)
      if (!clean) return 'Please type your name, so your reports and family know it’s you.'
      setSettings((s) => ({ ...s, name: clean }))
    },
    fname() { return save.name() },
    goal() {
      const a = Math.round(Number(sys)), b = Math.round(Number(dia))
      if (!(a >= 90 && a <= 180 && b >= 50 && b <= 110)) return 'Use numbers like 130 and 80: the top between 90 and 180, the bottom between 50 and 110.'
      setSettings((s) => ({ ...s, target: { sys: a, dia: b } }))
    },
    rest() { /* saved on tap */ },
    reminders() { setSettings((s) => ({ ...s, reminders: { ...s.reminders, morning: am || '08:00', evening: pm || '20:00' } })) },
    doctors() {
      const keep = docs.map((d) => ({ ...d, name: d.name.trim().slice(0, 60), phone: d.phone.trim().slice(0, 30) })).filter((d) => d.name || d.phone)
      setSettings((s) => withDoctors(s, keep))
    },
    meds() { if (medName.trim()) return addMed() },
    family() {}, notify() {}, look() {},
  }
  const onNext = async () => {
    const e = save[at]?.()
    if (e) { setErr(e); return }
    advance(at)
  }
  function addMed() {
    const n = medName.trim()
    if (!n) return 'Type the medicine’s name first.'
    setSettings((s) => ({ ...s, meds: [...medsOf(s), { ...blankMed(), name: n.slice(0, 80), strength: medStrength.trim().slice(0, 40) }] }))
    setMedName(''); setMedStrength(''); toast?.(`${n} added`)
  }
  async function turnOnSharing() {
    if (fam.sharing) return
    if (!fam.available) { setErr('Family sharing isn’t available right now. You can turn it on later on the Me tab.'); return }
    setBusy(true); setErr('')
    try { await fam.enable(); toast?.('Family sharing is on') } catch (e) {
      setErr(e?.kind === 'offline' ? 'You’re offline. Connect to the internet and try again, or skip for now.' : 'That didn’t work. Try again, or skip for now.')
    } finally { setBusy(false) }
  }
  async function turnOnNotify() {
    if (!fam.sharing || !fam.sync?.code || !fam.sync?.ownerKey) return
    setBusy(true); setErr('')
    try { await turnOnFollowerNotices(fam.sync.code, fam.sync.ownerKey); writeJSON(alertsKey, true); setNotify(true) } catch (e) { setErr(e?.message || 'That didn’t work. You can turn notifications on later on the Me tab.') } finally { setBusy(false) }
  }
  async function follow() {
    if (!isCodeShape(code)) { setErr('Family codes have 12 letters and numbers, like K7QM-2XPA-9FWD.'); return }
    setBusy(true); setErr('')
    try {
      const f = await fetchFamily(code)
      setSettings((s) => ({ ...s, setupDone: true, setupSkipped: [] }))
      try { sessionStorage.setItem('bpdiary.setup.notify', '1') } catch { /* private mode */ }
      onFollowed({ code: fmtCode(code), ...f })
    } catch (e) {
      setErr(e.kind === 'offline' ? 'You’re offline. Connect to the internet and try again.' : e.kind === 'invalid' ? e.message : 'Something went wrong. Please try again in a minute.')
    } finally { setBusy(false) }
  }

  const progress = idx >= 0 && (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-base font-semibold text-ink-soft">Question {idx + 1} of {list.length}</p>
      <div className="h-2 rounded-full bg-line"><div className="h-2 rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.round((idx + 1) / list.length * 100)}%` }} /></div>
    </div>
  )
  const nextBtn = (label = 'Next', onClick = onNext) => (
    <div className="mt-auto space-y-1 pt-2">
      <button type="button" className={btnPrimary} disabled={busy} onClick={onClick}>{busy ? 'One moment…' : label}</button>
      <SkipLink onClick={skip} />
    </div>
  )
  const H = ({ children }) => <h1 id="setup-h" tabIndex={-1} className="m-0 text-[1.75rem] font-extrabold leading-tight">{children}</h1>
  const meds = medsOf(settings)

  let body
  if (at === 'welcome') body = (<>
    <p className="m-0 text-base font-bold text-sage-ink">New device · about 3 minutes</p>
    <H>Welcome to My BP Diary</H>
    <p className="m-0 text-lg text-ink-soft">A few short questions, one at a time. You can skip any of them and change every answer later.</p>
    <WatchButton onClick={() => setVideo({ which: null })}>Watch a 6-minute overview first</WatchButton>
    <p className="m-0 mt-1 text-xl font-extrabold">Who will use this device?</p>
    <Choice on={role === 'own'} title="I’m checking my own blood pressure" sub="This device keeps your readings." onClick={() => setRole('own')} />
    {onFollowed && <Choice on={role === 'follow'} title="I’m following a family member" sub="See their readings and get notified." onClick={() => setRole('follow')} />}
    <Where img="who" onZoom={setZoom} path={<>Tap your name at the top, then <b>Who’s checking?</b></>} note="Switch between your diary and family you follow there." />
    <p className="m-0 text-center text-base text-ink-soft">🔒 Your name and readings stay private on this device unless you turn on family sharing.</p>
    {nextBtn('Let’s begin', () => setAt(role === 'own' ? steps[0] : 'fname'))}
  </>)
  else if (at === 'name' || at === 'fname') body = (<>
    {progress}<H>{at === 'name' ? 'What should we call you?' : 'What’s your name?'}</H>
    <label className="flex flex-col gap-1.5 text-lg font-extrabold">Your first name
      <input className={field} value={name} onChange={(e) => { setName(e.target.value); setErr('') }} autoComplete="given-name" autoCapitalize="words" maxLength={30} />
    </label>
    <Err>{err}</Err>
    <Why>{at === 'name' ? 'We use it on your doctor’s report, and so your family knows whose readings they’re looking at.' : 'The person you follow sees who is following them, and your name shows next to any heart you send.'}</Why>
    <Where img="name" onZoom={setZoom} path={<><b>Me</b> tab, then <b>What should we call you?</b></>} note="Change your name here anytime." />
    {nextBtn()}
  </>)
  else if (at === 'fcode') body = (<>
    {progress}<H>Type the family code</H>
    <label className="flex flex-col gap-1.5 text-lg font-extrabold">Family code
      <input className={`${field} text-center text-2xl font-extrabold uppercase tracking-wider`} value={code} placeholder="XXXX-XXXX-XXXX"
        onChange={(e) => { setCode(fmtCode(e.target.value).slice(0, 14)); setErr('') }} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} />
    </label>
    <Err>{err}</Err>
    <p className="m-0 text-lg text-ink-soft">No code yet? Ask them to open <b>Me</b>, then <b>Family sharing</b>, and tap <b>Share the code</b>.</p>
    <Why>The code links this device to their diary. You can see their readings, doctors and medicines, but not change them.</Why>
    <Where img="who" onZoom={setZoom} path={<>Tap the name at the top, then <b>Who’s checking?</b></>} note="Follow more family, or switch back to your own diary there." />
    <div className="mt-auto space-y-1 pt-2">
      <button type="button" className={btnPrimary} disabled={busy} onClick={follow}>{busy ? 'Checking…' : 'Follow'}</button>
      <SkipLink onClick={() => { setSettings((s) => ({ ...s, setupDone: true })); onDone() }} />
    </div>
  </>)
  else if (at === 'goal') body = (<>
    {progress}<H>What blood pressure goal did your doctor give you?</H>
    <div className="flex items-end gap-3">
      <label className="flex flex-1 flex-col gap-1.5 text-lg font-extrabold">Top number<input className={`${field} text-center`} inputMode="numeric" value={sys} onChange={(e) => setSys(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
      <span className="pb-3 text-3xl text-ink-soft">/</span>
      <label className="flex flex-1 flex-col gap-1.5 text-lg font-extrabold">Bottom number<input className={`${field} text-center`} inputMode="numeric" value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
    </div>
    <p className="m-0 text-lg text-ink-soft">Usually under 120/80. Not sure? Keep it and ask at your next visit.</p>
    <Err>{err}</Err>
    <Why>Every reading and your Sunday weekly report are compared with this goal.</Why>
    <Where img="target" onZoom={setZoom} path={<><b>Me</b> tab, then <b>My target blood pressure</b></>} note="Only change it if your doctor gives you a different goal." />
    {nextBtn()}
  </>)
  else if (at === 'rest') body = (<>
    {progress}<H>How do you like to take a reading?</H>
    <Choice on={settings.restPlan !== 'aha'} title="Rest 2 minutes, one reading" sub="The simple way. One reading each time." onClick={() => setSettings((s) => ({ ...s, restPlan: 'doctor', secondReading: false }))} />
    <Choice on={settings.restPlan === 'aha'} title="AHA way: rest 5 minutes, two readings" sub="Wait 1 minute and take another. The two are averaged." onClick={() => setSettings((s) => ({ ...s, restPlan: 'aha', secondReading: true }))} />
    <Why>Sitting quietly first gives a truer number. The app times the rest for you.</Why>
    <Where img="rest" onZoom={setZoom} path={<><b>Me</b> tab, then <b>Before each reading</b></>} note="Ask your doctor which way they prefer." />
    {nextBtn()}
  </>)
  else if (at === 'reminders') body = (<>
    {progress}<H>When should we remind you?</H>
    <div className="flex gap-3">
      <label className="flex flex-1 flex-col gap-1.5 text-lg font-extrabold">Morning<input type="time" className={field} value={am} onChange={(e) => setAm(e.target.value)} /></label>
      <label className="flex flex-1 flex-col gap-1.5 text-lg font-extrabold">Evening<input type="time" className={field} value={pm} onChange={(e) => setPm(e.target.value)} /></label>
    </div>
    <Why>Checking at the same times every day makes it easier to see how you’re really doing.</Why>
    <Where img="reminders" onZoom={setZoom} path={<><b>Me</b> tab, then <b>Reminders</b></>} note="Tap Set Reminder Times & Calendar Alarms there to add alarms to your device’s calendar." />
    {nextBtn()}
  </>)
  else if (at === 'doctors') body = (<>
    {progress}<H>Who are your doctors?</H>
    {docs.map((d, i) => (
      <div key={d.id} className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-card p-3">
        <select aria-label="Kind of doctor" className={field} value={d.type} onChange={(e) => setDocs((l) => l.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}>
          {DOCTOR_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <input aria-label="Doctor’s name" placeholder="Name" className={field} value={d.name} onChange={(e) => setDocs((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
        <input aria-label="Phone number" placeholder="Phone number" inputMode="tel" className={field} value={d.phone} onChange={(e) => setDocs((l) => l.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} />
      </div>
    ))}
    <button type="button" className={btnSecondary} onClick={() => setDocs((l) => [...l, blankDoctor('cardiologist')])}>+ Add a doctor</button>
    <Why>Their numbers become big tap-to-call buttons, and their names go on your doctor’s report.</Why>
    <Where img="doctors" onZoom={setZoom} path={<><b>Doctor</b> tab, then <b>My doctors</b></>} note="Add, change or remove doctors there." />
    {nextBtn()}
  </>)
  else if (at === 'meds') body = (<>
    {progress}<H>What medicines do you take?</H>
    {meds.length > 0 && <ul className="m-0 list-none space-y-1 p-0">{meds.map((m) => <li key={m.id} className="rounded-xl bg-card px-3 py-2 text-lg font-bold">{m.name} <span className="font-semibold text-ink-soft">{m.strength}</span></li>)}</ul>}
    <div className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-card p-3">
      <input aria-label="Medicine name" placeholder="Medicine name, e.g. Lisinopril" className={field} value={medName} onChange={(e) => { setMedName(e.target.value); setErr('') }} />
      <input aria-label="Strength" placeholder="Strength, e.g. 10 mg" className={field} value={medStrength} onChange={(e) => setMedStrength(e.target.value)} />
      <button type="button" className={btnSecondary} onClick={() => { const e = addMed(); if (e) setErr(e) }}>+ Add this medicine</button>
    </div>
    <Err>{err}</Err>
    <p className="m-0 rounded-2xl bg-sunk p-4 text-lg">Or <b>scan a pill bottle</b> right after setup: <b>Doctor</b> tab, then <b>My medications</b>, then <b>Take picture of pill bottle</b>. You can cover your name before anything is sent.</p>
    <WatchButton onClick={() => setVideo({ which: 'own', at: 147.2 })}>Watch how scanning works</WatchButton>
    <Why>Your medicine list goes on your doctor’s report, so they can see what you take next to your numbers.</Why>
    <Where img="meds" onZoom={setZoom} path={<><b>Doctor</b> tab, then <b>My medications</b></>} note="Tap a medicine there to add directions, pharmacy and refills." />
    {nextBtn()}
  </>)
  else if (at === 'family') body = (<>
    {progress}<H>Would you like family to follow your readings?</H>
    <Choice on={!!fam.sharing} title="Yes, turn on family sharing" sub="You get a code to send them." onClick={turnOnSharing} />
    {fam.sharing && fam.sync?.code && <p className="m-0 rounded-2xl bg-due-bg p-4 text-lg text-due-ink">Your family code: <b className="tracking-wider">{fmtCode(fam.sync.code)}</b>. Send it from <b>Me</b>, <b>Family sharing</b>, <b>Share the code</b>.</p>}
    <Err>{err}</Err>
    <Why>Family see your readings, get a notification when you save one, and can send a heart to cheer you on. They can’t change anything.</Why>
    <Where img="family" onZoom={setZoom} path={<><b>Me</b> tab, then <b>Family sharing</b></>} note="Tap it to open it. Share the code from there anytime." />
    {nextBtn(busy ? 'Turning on…' : 'Next')}
  </>)
  else if (at === 'notify') body = (<>
    {progress}<H>Can we send notifications to this device?</H>
    {fam.sharing ? <p className="m-0 text-lg text-ink-soft">Your device will ask next. Tap <b>Allow</b>.</p>
      : <p className="m-0 rounded-2xl bg-sunk p-4 text-lg">These notifications come with family sharing, which is off. You can turn both on later on the <b>Me</b> tab.</p>}
    {notify === true && <p role="status" className="m-0 rounded-2xl bg-ok-bg p-4 text-lg font-bold text-ok-ink">✓ Notifications are on for this device.</p>}
    <Err>{err}</Err>
    <Why>So you hear when someone starts following you, and get your weekly report every Sunday morning.</Why>
    <Where img={null} onZoom={setZoom} path={<><b>Me</b> tab, then <b>Notifications</b></>} note="This card shows on Me once family sharing is on." />
    {fam.sharing && notify !== true ? nextBtn('Turn on notifications', turnOnNotify) : nextBtn()}
  </>)
  else if (at === 'look') body = (<>
    {progress}<H>How should the app look?</H>
    <div className="flex gap-2">
      {[['light', 'Day'], ['dark', 'Night'], ['system', 'Automatic']].map(([k, t]) => (
        <button key={k} type="button" aria-pressed={theme.pref === k} onClick={() => theme.setPref(k)}
          className={`min-h-14 flex-1 rounded-2xl bg-card px-1 text-lg font-extrabold ${theme.pref === k ? 'border-[3px] border-brand' : 'border-2 border-line'}`}>{t}</button>
      ))}
    </div>
    <p className="m-0 text-lg text-ink-soft">The app already uses big words. Still too small? On iPhone: Settings, then Display &amp; Brightness, then Display Zoom, then Larger Text.</p>
    <Why>Automatic turns dark at night so the screen is easy on your eyes.</Why>
    <Where img="appearance" onZoom={setZoom} path={<><b>Me</b> tab, then <b>Appearance</b></>} note="Choose your look, right under it, changes the pictures." />
    {nextBtn('Finish')}
  </>)
  else body = (<>
    <p className="m-0 text-base font-bold text-sage-ink">Setup done</p>
    <H>You’re all set{settings.name ? `, ${settings.name}` : ''}</H>
    <p className="m-0 text-lg text-ink-soft">Here’s where everything you told us lives.</p>
    <ul className="m-0 list-none p-0">
      {[['name', 'Name and goal', `${settings.name || 'No name yet'} · goal ${settings.target?.sys}/${settings.target?.dia} · Me tab`],
        ['rest', 'How you rest', `${settings.restPlan === 'aha' ? 'AHA way, 5 minutes' : '2 minutes, one reading'} · Me tab`],
        ['reminders', 'Reminders', `${fmtTime(settings.reminders?.morning)} and ${fmtTime(settings.reminders?.evening)} · Me tab`],
        ['doctors', 'Doctors and medicines', `${doctorsOf(settings).length} doctor${doctorsOf(settings).length === 1 ? '' : 's'}, ${meds.length} medicine${meds.length === 1 ? '' : 's'} · Doctor tab`],
        ['family', 'Family sharing', `${fam.sharing ? 'On' : 'Off'} · Me tab`]].map(([img, t, s]) => (
        <li key={img} className="flex items-center gap-3 border-b border-line py-2.5">
          <img src={`./guide/ref-${img}.jpg`} alt="" className="h-16 w-10 shrink-0 rounded-lg border border-line object-cover object-top" />
          <span><span className="block text-lg font-bold">{t}</span><span className="block text-base text-ink-soft">{s}</span></span>
        </li>
      ))}
    </ul>
    {skipped.size > 0 && <p className="m-0 rounded-2xl bg-sunk p-4 text-lg">You skipped {skipped.size === 1 ? '1 question' : `${skipped.size} questions`}. <b>Finish setting up</b> on the <b>Me</b> tab brings {skipped.size === 1 ? 'it' : 'them'} back.</p>}
    <Where img="begin" onZoom={setZoom} path={<>Your main button is on <b>Today</b></>} note="It always shows the next reading to take, morning or evening." />
    <div className="mt-auto space-y-1 pt-2">
      <button type="button" className={btnPrimary} onClick={finish}>Take my first reading</button>
      <button type="button" onClick={() => setVideo({ which: null })} className="block min-h-12 w-full text-lg font-semibold text-sage-ink underline underline-offset-4">Watch the overview</button>
      <SkipLink onClick={finish} />
    </div>
  </>)

  return (
    <div ref={top} role="dialog" aria-modal="true" aria-labelledby="setup-h" data-testid="setup"
      className="fixed inset-0 z-[60] overflow-y-auto bg-paper pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <main key={at} className="mx-auto flex min-h-full max-w-xl flex-col gap-4 px-5 py-6 animate-reveal motion-reduce:animate-none">{body}</main>
      {video && <OverviewVideo which={video.which} at={video.at || 0} onClose={() => setVideo(null)} />}
      {zoom && (
        <button type="button" onClick={() => setZoom(null)} aria-label="Close the bigger picture"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 p-6">
          <img src={`./guide/ref-${zoom}.jpg`} alt="Where this is in the app, with an orange ring around it" className="max-h-full max-w-full rounded-2xl" />
        </button>
      )}
    </div>
  )
}

/** On a new family phone, right after following: the notifications question, then done (Dec 14). */
export function FollowerSetup({ name, children, onDone }) {
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="fsetup-h" data-testid="follower-setup"
      className="fixed inset-0 z-[60] overflow-y-auto bg-paper pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <main className="mx-auto flex min-h-full max-w-xl flex-col gap-4 px-5 py-6 animate-reveal motion-reduce:animate-none">
        <p className="m-0 text-base font-bold text-sage-ink">Last question</p>
        <h1 id="fsetup-h" className="m-0 text-[1.75rem] font-extrabold leading-tight">Get notified when {name || 'they'} logs a reading?</h1>
        <Why>So your device buzzes as soon as {name || 'they'} saves a reading, and you get the weekly report every Sunday morning.</Why>
        {children}
        <div className="flex items-start gap-3.5 rounded-2xl border-2 border-line bg-card p-3">
          <div>
            <p className="m-0 text-base font-extrabold text-brand-ink">Find it later</p>
            <p className="m-0 mt-1 text-lg font-bold"><b>Me</b> tab, then <b>Notifications</b></p>
            <p className="m-0 mt-1 text-base text-ink-soft">Not working later? Tap Send a test to this device, then Reset notifications on this device.</p>
          </div>
        </div>
        <div className="mt-auto space-y-1 pt-2">
          <button type="button" className={btnPrimary} onClick={onDone}>Done</button>
          <SkipLink onClick={onDone} />
        </div>
      </main>
    </div>
  )
}

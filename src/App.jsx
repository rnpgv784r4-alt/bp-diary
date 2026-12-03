import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CrisisActions from './components/CrisisActions.jsx'
import DoctorReport from './components/DoctorReport.jsx'
import EveningBlessing from './components/EveningBlessing.jsx'
import FeedbackCard from './components/FeedbackCard.jsx'
import Footer from './components/Footer.jsx'
import Header from './components/Header.jsx'
import HistoryList from './components/HistoryList.jsx'
import InstallPrompt from './components/InstallPrompt.jsx'
import Welcome from './components/Welcome.jsx'
import ReadingForm from './components/ReadingForm.jsx'
import Reminders from './components/Reminders.jsx'
import Settings from './components/Settings.jsx'
import TodayHero from './components/TodayHero.jsx'
import { DoctorIcon, HistoryIcon, MeIcon, PlusIcon, TodayIcon } from './components/Icons.jsx'
import Toast from './components/Toast.jsx'
import TodayChecklist from './components/TodayChecklist.jsx'
import { btnCall, btnPrimary, btnSecondary } from './components/ui.js'
import { verseForDay } from './data/verses.js'
import { categorize } from './lib/bpCategories.js'
import { dayKey } from './lib/dates.js'
import { dueSessions, notifSupported, showReminder, syncStateToSW } from './lib/reminders.js'
import { shareApp } from './lib/share.js'
import { mergeSettings, readJSON, useStoredState, writeJSON } from './lib/storage.js'
import { useTheme } from './lib/theme.js'
import { CURRENT_PROFILE_KEY, DEFAULT_PROFILE, PROFILES_KEY, deleteProfileData, keysFor, loadProfiles, newProfileId, profileName } from './lib/profiles.js'
import ProfileSheet from './components/ProfileSheet.jsx'
import FamilySharing from './components/FamilySharing.jsx'
import Appearance from './components/Appearance.jsx'
import SyncBadge from './components/SyncBadge.jsx'
import { normCode, useFamilySync } from './lib/sync.js'
import { syncAvailable } from './lib/supabase.js'
import { bestStreak, currentStreak, dayComplete, latestFor } from './lib/streak.js'

const TABS = [
  { id: 'today', label: 'Today', Icon: TodayIcon },
  { id: 'history', label: 'History', Icon: HistoryIcon },
  { id: 'doctor', label: 'Doctor', Icon: DoctorIcon },
  { id: 'me', label: 'Me', Icon: MeIcon },
]

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

/** One person's diary. Remounted (fresh state) whenever the family member changes. */
function Diary({ profile, theme, onProfiles, onStopFollowing }) {
  const profileId = profile.id
  const readOnly = profile.kind === 'follow' // following a family member: view only
  const KEYS = useMemo(() => keysFor(profileId), [profileId])
  const [readings, setReadings] = useStoredState(KEYS.readings, [])
  const [settings, setSettingsRaw] = useStoredState(KEYS.settings, (stored) => mergeSettings(stored))
  const [favorites, setFavorites] = useStoredState(KEYS.favorites, [])
  const setSettings = useCallback((fn) => setSettingsRaw((s) => mergeSettings(typeof fn === 'function' ? fn(s) : fn)), [setSettingsRaw])

  // Family sync: uploads from Mom's phone, view-only downloads on family phones
  const fam = useFamilySync({ kind: readOnly ? 'follow' : 'own', keys: KEYS, readings, setReadings, name: settings.name, setSettings })

  const [tab, setTab] = useState('today')
  const [screen, setScreen] = useState(null) // { type: 'log' | 'result' | 'reminders' | 'blessing', ... }
  const [toastMsg, setToastMsg] = useState('')
  const [now, setNow] = useState(() => new Date())
  const toastTimer = useRef(null)

  const toast = useCallback((msg) => {
    setToastMsg(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMsg(''), 2800)
  }, [])

  // Keep the screen fresh (greeting, ringing clock, new day) and check reminders every minute.
  useEffect(() => {
    const tick = () => setNow(new Date())
    const id = setInterval(tick, 60000)
    const onVis = () => !document.hidden && tick()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  const today = dayKey(now)
  const latest = { morning: latestFor(readings, today, 'morning'), evening: latestFor(readings, today, 'evening') }
  const streak = currentStreak(readings)
  const due = dueSessions(readings, settings.reminders, now)

  useEffect(() => {
    if (readOnly) return // reminders belong to the person whose phone this is
    syncStateToSW(readings, settings.reminders)
    const r = settings.reminders
    if (!r.enabled || !notifSupported() || Notification.permission !== 'granted') return
    const notified = readJSON(KEYS.notified, {})
    let changed = false
    for (const s of due) {
      if (notified[s] !== today) {
        showReminder(s)
        notified[s] = today
        changed = true
      }
    }
    if (changed) writeJSON(KEYS.notified, notified)
  }, [now, readings, settings.reminders, today, due.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from a reminder notification? Go straight to logging that reading.
  useEffect(() => {
    const s = new URLSearchParams(location.search).get('log')
    if ((s === 'morning' || s === 'evening') && !readOnly) {
      history.replaceState(null, '', location.pathname)
      setScreen({ type: 'log', session: s })
    }
  }, [])

  // Move focus to each new screen's heading (helps screen readers) and scroll to top.
  useEffect(() => {
    window.scrollTo(0, 0)
    const t = setTimeout(() => document.querySelector('h1[tabindex="-1"]')?.focus({ preventScroll: true }), 50)
    return () => clearTimeout(t)
  }, [tab, screen?.type])

  const defaultSession = () => {
    if (latest.morning && !latest.evening) return 'evening'
    if (!latest.morning && latest.evening) return 'morning'
    return new Date().getHours() < 15 ? 'morning' : 'evening'
  }

  function saveReading({ session, sys, dia, pulse, tags }) {
    const t = new Date()
    const reading = { id: newId(), ts: t.toISOString(), date: dayKey(t), session, sys, dia, pulse, tags }
    const next = [...readings, reading]
    setReadings(next)
    setScreen({ type: 'result', reading, dayDone: dayComplete(next, reading.date) })
  }

  function deleteReading(r) {
    if (!window.confirm(`Delete the reading ${r.sys}/${r.dia}?`)) return
    fam.noteDelete(r) // so the deletion reaches family phones too
    setReadings((list) => list.filter((x) => x.id !== r.id))
    toast('Reading deleted')
  }

  async function onShare() {
    const res = await shareApp()
    if (res === 'copied') toast('Link Copied!')
    else if (res === 'failed') toast('Sorry, sharing isn’t available here.')
  }

  const goHome = () => {
    setScreen(null)
    setTab('today')
  }

  const verse = useMemo(() => verseForDay(today), [today])
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'

  /* ---------- Screens ---------- */
  let content
  if (screen?.type === 'log') {
    content = <ReadingForm key={screen.session + (screen.n || '')} initialSession={screen.session || defaultSession()}
      lastReading={readings[readings.length - 1]}
      onSave={saveReading} onCancel={() => setScreen(null)} />
  } else if (screen?.type === 'result') {
    const r = screen.reading
    const cat = categorize(r.sys, r.dia)
    const phone = settings.doctorPhone?.replace(/[^\d+]/g, '')
    const blessing = r.session === 'evening' && cat !== 'crisis'
    content = (
      <section aria-labelledby="res-h">
        <h1 id="res-h" tabIndex={-1} className="mb-4 text-2xl font-extrabold">
          {settings.name ? `Thank you, ${settings.name}! Saved ✓` : 'Reading Saved ✓'}
        </h1>
        <FeedbackCard reading={r} target={settings.target} />
        <div className="space-y-3">
          {cat === 'crisis' && (
            <CrisisActions settings={settings} onRetest={() => setScreen({ type: 'log', session: r.session, n: Date.now() })} />
          )}
          {blessing ? (
            <button type="button" className={btnPrimary} onClick={() => setScreen({ type: 'blessing', dayDone: screen.dayDone })}>
              🌙 Unlock Tonight&rsquo;s Blessing
            </button>
          ) : (
            <button type="button" className={cat === 'crisis' ? btnSecondary : btnPrimary} onClick={goHome}>Done</button>
          )}
          {(cat === 'stage2' || cat === 'low') && (
            <>
              {cat === 'stage2' && (
                <button type="button" className={btnSecondary} onClick={() => { setScreen(null); setTab('doctor') }}>
                  🩺 Share my log with my doctor
                </button>
              )}
              {phone && <a href={`tel:${phone}`} className={btnCall}>📞 Call {settings.doctorName || 'my doctor'}</a>}
            </>
          )}
        </div>
      </section>
    )
  } else if (screen?.type === 'reminders') {
    content = <Reminders settings={settings} setSettings={setSettings} toast={toast} onClose={() => setScreen(null)} />
  } else if (tab === 'history') {
    content = <HistoryList readings={readings} target={settings.target} onDelete={readOnly ? null : deleteReading} />
  } else if (tab === 'doctor') {
    content = <DoctorReport readings={readings} settings={settings} toast={toast} />
  } else if (tab === 'me' && readOnly) {
    content = (
      <section aria-labelledby="me-h">
        <h1 id="me-h" tabIndex={-1} className="mb-4 text-2xl font-extrabold">{settings.name || 'Family member'}</h1>
        <FamilySharing fam={fam} name={settings.name} toast={toast} onStopFollowing={onStopFollowing} />
        <Appearance theme={theme} />
      </section>
    )
  } else if (tab === 'me') {
    content = (
      <Settings settings={settings} setSettings={setSettings} readings={readings} setReadings={setReadings}
        favorites={favorites} setFavorites={setFavorites} toast={toast} theme={theme} onReminders={() => setScreen({ type: 'reminders' })}
        familySlot={<FamilySharing fam={fam} name={settings.name} toast={toast} />} />
    )
  } else {
    content = (
      <>
        {readOnly && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-card p-3 elev">
            <span className="rounded-full bg-sunk px-3 py-1 text-base font-bold">👀 View only</span>
            <SyncBadge status={fam.status} />
          </div>
        )}
        {!readOnly && fam.sharing && <SyncBadge status={fam.status} pending={fam.pending} className="mb-3" />}
        <TodayHero greeting={greeting} name={settings.name} now={now} readings={readings} streak={streak}
          best={bestStreak(readings)} favorites={favorites.length} doneToday={(latest.morning ? 1 : 0) + (latest.evening ? 1 : 0)} readOnly={readOnly}
          verseUnlocked={!!latest.evening && categorize(latest.evening.sys, latest.evening.dia) !== 'crisis'}
          onOpenVerse={() => setScreen({ type: 'blessing', dayDone: !!(latest.morning && latest.evening) })} />
        <InstallPrompt />
        <TodayChecklist latest={latest} due={due} reminders={settings.reminders} readOnly={readOnly}
          onLog={(session) => setScreen({ type: 'log', session })} />
        {!readOnly && (
          <button type="button" className={btnSecondary} onClick={() => setScreen({ type: 'log' })}>
            <PlusIcon size={22} /> Log another reading
          </button>
        )}
      </>
    )
  }

  const clockLabel = due.length
    ? `Reminders. Your ${due.join(' and ')} reading is due.`
    : settings.reminders.configured ? 'Reminders' : 'Set up reminders'

  return (
    <>
      <div className="min-h-dvh print:hidden">
        <Header
          name={settings.name}
          onProfiles={onProfiles}
          dark={theme.dark}
          onToggleTheme={theme.toggle}
          showClock={!readOnly}
          clockRinging={!settings.reminders.configured || due.length > 0}
          clockOn={settings.reminders.enabled || settings.reminders.calendarAdded}
          clockLabel={clockLabel}
          onReminders={() => setScreen({ type: 'reminders' })}
          onShare={onShare}
        />
        <main className="mx-auto max-w-xl px-4 pb-[calc(130px+env(safe-area-inset-bottom))] pt-5">
          {content}
          <Footer />
        </main>

        {!screen && (
          <nav aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(10px+env(safe-area-inset-bottom))] pt-2 print:hidden">
            <div className="mx-auto grid max-w-xl grid-cols-4 gap-1 rounded-[28px] border border-line bg-card/95 p-1.5 elev backdrop-blur-lg">
              {TABS.map(({ id, label, Icon }) => {
                const on = tab === id
                return (
                  <button key={id} type="button" onClick={() => setTab(id)} aria-current={on ? 'page' : undefined}
                    className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-[22px] text-base font-bold
                      transition duration-200 ease-out active:scale-95 ${
                      on ? 'bg-sunk text-ink' : 'text-ink-soft'
                    }`}>
                    <Icon size={26} stroke={on ? 2.5 : 2} className={on ? 'text-accent' : ''} />
                    <span className={on ? 'font-extrabold' : ''}>{label}</span>
                    <span aria-hidden="true" className={`absolute bottom-1 h-1 rounded-full bg-accent transition-all duration-300 ${
                      on ? 'w-8 opacity-100 shadow-[0_0_12px_2px_var(--c-accent)]' : 'w-0 opacity-0'
                    }`} />
                  </button>
                )
              })}
            </div>
          </nav>
        )}
      </div>

      {screen?.type === 'blessing' && (
        <EveningBlessing
          verse={verse}
          streak={streak}
          dayDone={screen.dayDone}
          name={settings.name}
          isFavorite={favorites.includes(verse.ref)}
          onToggleFavorite={() =>
            setFavorites((f) => (f.includes(verse.ref) ? f.filter((x) => x !== verse.ref) : [...f, verse.ref]))
          }
          onClose={goHome}
        />
      )}

      {!settings.name && !readOnly && (
        <Welcome
          onDone={(name) => {
            setSettings((s) => ({ ...s, name }))
            toast(`Nice to meet you, ${name}!`)
          }}
        />
      )}

      <Toast message={toastMsg} />
    </>
  )
}

/** Theme + family profiles live above each person's diary. */
export default function App() {
  const theme = useTheme()
  const [profiles, setProfiles] = useStoredState(PROFILES_KEY, loadProfiles)
  const [currentId, setCurrentId] = useStoredState(CURRENT_PROFILE_KEY, DEFAULT_PROFILE)
  const [sheetOpen, setSheetOpen] = useState(false)
  const activeId = profiles.some((p) => p.id === currentId) ? currentId : profiles[0].id

  // Names come from each person's own settings, so they're always current.
  const named = sheetOpen ? profiles.map((p) => ({ ...p, name: profileName(p.id) })) : profiles

  const switchTo = (id) => {
    setCurrentId(id)
    setSheetOpen(false)
  }
  const add = () => {
    const id = newProfileId()
    setProfiles((list) => [...list, { id }])
    switchTo(id) // the welcome screen then asks for their name
  }
  const remove = (p, { switchAway = false } = {}) => {
    const who = profileName(p.id) || 'this person'
    const msg = p.kind === 'follow'
      ? `Stop following ${who}? Their readings will be removed from this phone (they keep them on theirs).`
      : `Remove ${who} and all of their readings from this phone? This can't be undone.`
    if (!window.confirm(msg)) return
    deleteProfileData(p.id)
    const rest = profiles.filter((x) => x.id !== p.id)
    setProfiles(rest.length ? rest : loadProfiles(null))
    if (switchAway) setCurrentId((rest[0] || { id: DEFAULT_PROFILE }).id)
  }

  /** A family code was checked: save their diary as a view-only profile and open it. */
  const follow = ({ code, name, readings }) => {
    const existing = profiles.find((p) => p.kind === 'follow' && normCode(readJSON(keysFor(p.id).sync, {})?.code || '') === normCode(code))
    const id = existing?.id || newProfileId()
    const keys = keysFor(id)
    writeJSON(keys.sync, { code, follow: true, lastSync: Date.now() })
    writeJSON(keys.readings, readings)
    writeJSON(keys.settings, mergeSettings({ name: name || 'Family member' }))
    if (!existing) setProfiles((list) => [...list, { id, kind: 'follow' }])
    switchTo(id)
  }
  const activeProfile = profiles.find((p) => p.id === activeId) || { id: activeId }

  return (
    <>
      <Diary key={activeId} profile={activeProfile} theme={theme} onProfiles={() => setSheetOpen(true)}
        onStopFollowing={() => remove(activeProfile, { switchAway: true })} />
      {sheetOpen && (
        <ProfileSheet profiles={named} currentId={activeId} onSwitch={switchTo} onAdd={add} onRemove={(p) => remove(p)}
          onClose={() => setSheetOpen(false)} canFollow={syncAvailable} onFollowed={follow} />
      )}
    </>
  )
}

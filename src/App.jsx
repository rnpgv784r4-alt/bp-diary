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
import StreakBadge from './components/StreakBadge.jsx'
import Toast from './components/Toast.jsx'
import TodayChecklist from './components/TodayChecklist.jsx'
import { btnCall, btnPrimary, btnSecondary } from './components/ui.js'
import { verseForDay } from './data/verses.js'
import { categorize } from './lib/bpCategories.js'
import { dayKey, fmtLongDate } from './lib/dates.js'
import { dueSessions, notifSupported, showReminder, syncStateToSW } from './lib/reminders.js'
import { shareApp } from './lib/share.js'
import { KEYS, mergeSettings, readJSON, useStoredState, writeJSON } from './lib/storage.js'
import { bestStreak, currentStreak, dayComplete, latestFor } from './lib/streak.js'

const TABS = [
  { id: 'today', label: 'Today', icon: '☀️' },
  { id: 'history', label: 'History', icon: '📋' },
  { id: 'doctor', label: 'Doctor', icon: '🩺' },
  { id: 'me', label: 'Me', icon: '👤' },
]

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

export default function App() {
  const [readings, setReadings] = useStoredState(KEYS.readings, [])
  const [settings, setSettingsRaw] = useStoredState(KEYS.settings, (stored) => mergeSettings(stored))
  const [favorites, setFavorites] = useStoredState(KEYS.favorites, [])
  const setSettings = useCallback((fn) => setSettingsRaw((s) => mergeSettings(typeof fn === 'function' ? fn(s) : fn)), [setSettingsRaw])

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
    if (s === 'morning' || s === 'evening') {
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
    content = <HistoryList readings={readings} target={settings.target} onDelete={deleteReading} />
  } else if (tab === 'doctor') {
    content = <DoctorReport readings={readings} settings={settings} toast={toast} />
  } else if (tab === 'me') {
    content = (
      <Settings settings={settings} setSettings={setSettings} readings={readings} setReadings={setReadings}
        favorites={favorites} setFavorites={setFavorites} toast={toast} onReminders={() => setScreen({ type: 'reminders' })} />
    )
  } else {
    content = (
      <section aria-labelledby="home-h">
        <h1 id="home-h" tabIndex={-1} className="mb-0 text-3xl font-extrabold">
          {greeting}{settings.name ? `, ${settings.name}` : ''}
        </h1>
        <p className="mb-4 text-lg text-ink-soft">{fmtLongDate(now)}</p>
        <InstallPrompt />
        <StreakBadge streak={streak} best={bestStreak(readings)} todayDone={!!(latest.morning && latest.evening)} />
        <TodayChecklist latest={latest} onLog={(session) => setScreen({ type: 'log', session })} />
        <button type="button" className={`${btnSecondary} mt-2`} onClick={() => setScreen({ type: 'log' })}>➕ Log a Reading</button>
      </section>
    )
  }

  const clockLabel = due.length
    ? `Reminders. Your ${due.join(' and ')} reading is due.`
    : settings.reminders.configured ? 'Reminders' : 'Set up reminders'

  return (
    <>
      <div className="min-h-dvh print:hidden">
        <Header
          clockRinging={!settings.reminders.configured || due.length > 0}
          clockOn={settings.reminders.enabled || settings.reminders.calendarAdded}
          clockLabel={clockLabel}
          onReminders={() => setScreen({ type: 'reminders' })}
          onShare={onShare}
        />
        <main className="mx-auto max-w-xl px-4 pb-[calc(120px+env(safe-area-inset-bottom))] pt-4">
          {content}
          <Footer />
        </main>

        {!screen && (
          <nav aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
            <div className="mx-auto grid max-w-xl grid-cols-4">
              {TABS.map((t) => (
                <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-base font-bold ${
                    tab === t.id ? 'text-brand' : 'text-ink-soft'
                  }`}>
                  <span className={`text-2xl ${tab === t.id ? '' : 'opacity-70 grayscale'}`} aria-hidden="true">{t.icon}</span>
                  <span className={tab === t.id ? 'border-b-[3px] border-brand' : ''}>{t.label}</span>
                </button>
              ))}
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

      {!settings.name && (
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

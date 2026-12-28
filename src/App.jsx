import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CrisisActions from './components/CrisisActions.jsx'
import RescueMed, { RecheckCard, RecheckResult, activeRecheck } from './components/RescueMed.jsx'
import { medLevel, rescueMedsFor } from './lib/meds.js'
import SecondReading, { dismissSecond } from './components/SecondReading.jsx'
import { checkOf } from './lib/checks.js'
import DoctorReport from './components/DoctorReport.jsx'
import EveningBlessing from './components/EveningBlessing.jsx'
import FeedbackCard from './components/FeedbackCard.jsx'
import Header from './components/Header.jsx'
import { MusicCard, useMusic } from './components/Music.jsx'
import HistoryView from './components/HistoryView.jsx'
import TodayView from './components/TodayView.jsx'
import WeeklyReport from './components/WeeklyReport.jsx'
import FamilyAlerts from './components/FamilyAlerts.jsx'
import Fold, { openFold } from './components/Fold.jsx'
import OwnerAlerts from './components/OwnerAlerts.jsx'
import FishingScene from './components/FishingScene.jsx'
import WinterScene from './components/WinterScene.jsx'
import AboutTracker from './components/AboutTracker.jsx'
import AppearanceSheet from './components/AppearanceSheet.jsx'
import ShareSheet from './components/ShareSheet.jsx'
import ReadingDetails from './components/ReadingDetails.jsx'
import Setup, { FollowerSetup } from './components/Setup.jsx'
import HomeScreenGate from './components/HomeScreenGate.jsx'
import { needsHomeScreen, STEP_LABELS } from './lib/onboard.js'
import ReadingForm from './components/ReadingForm.jsx'
import RestFirst from './components/RestFirst.jsx'
import { noticeFollowed, repairFamilyNotifications, repairFollowerNotices, turnOffFamilyNotifications } from './lib/push.js'
import Reminders from './components/Reminders.jsx'
import Settings, { VersionLine } from './components/Settings.jsx'
import { BowlIcon, CalendarIcon, ChartIcon, ChevronIcon, ClockIcon, DoctorIcon, ForkKnifeIcon, HomeIcon, HomeSolidIcon, MeIcon } from './components/Icons.jsx'
import EatWell from './components/EatWell.jsx'
import { mealsShareOf } from './lib/recipes.js'
import { isShared, sharePassage, sharedOf, toggleShared } from './lib/verseShare.js'
import Toast from './components/Toast.jsx'
import Scenery from './components/Scenery.jsx'
import { SCENES, sceneForMode, useScene } from './lib/scene.js'
import { btnCall, btnPrimary, btnSecondary } from './components/ui.js'
import { verseForDay } from './data/verses.js'
import { categorize } from './lib/bpCategories.js'
import { dayKey } from './lib/dates.js'
import { dueSessions, notifSupported, showReminder, syncStateToSW } from './lib/reminders.js'
import { shareApp } from './lib/share.js'
import { mergeSettings, readJSON, useStoredState, writeJSON } from './lib/storage.js'
import { LOOK_TOP, useTheme } from './lib/theme.js'
import { CURRENT_PROFILE_KEY, DEFAULT_PROFILE, PROFILES_KEY, deleteProfileData, keysFor, loadProfiles, newFollowerId, newProfileId, profileName } from './lib/profiles.js'
import WhoIsCheckingModal from './components/WhoIsCheckingModal.jsx'
import FamilySharing from './components/FamilySharing.jsx'
import Appearance from './components/Appearance.jsx'
import SyncBadge from './components/SyncBadge.jsx'
import { fmtCode, normCode, unregisterFollower, useFamilySync } from './lib/sync.js'
import ShareCodeSheet from './components/ShareCodeSheet.jsx'
import FollowersCard from './components/FollowersCard.jsx'
import MyDoctors from './components/MyDoctors.jsx'
import CuffCard from './components/CuffCard.jsx'
import { doctorsOf } from './lib/doctors.js'
import { medsOf } from './lib/meds.js'
import MyMeds from './components/MyMeds.jsx'
import { sendFamilyInvite } from './lib/share.js'
import { syncAvailable } from './lib/supabase.js'
import AiCredits from './components/AiCredits.jsx'
import { readCreditsKey, readPending } from './lib/credits.js'
import SharedRecipe from './components/SharedRecipe.jsx'
import { SHARED_EVENT, addSharedRecipe, sharedRecipeId, stashIncoming, takeIncoming } from './lib/sharedRecipe.js'
import { isStandaloneApp } from './lib/share.js'
import { useMedReview } from './lib/medReview.js'
import { useFactsBackfill } from './lib/factsBackfill.js'
import { usePhotoBackfill } from './lib/recipePhotos.js'
import { bestStreak, currentStreak, dayComplete, latestFor } from './lib/streak.js'

const TABS = [
  { id: 'today', label: 'Today', Icon: HomeIcon },
  { id: 'history', label: 'History', Icon: ChartIcon },
  { id: 'doctor', label: 'Doctor', Icon: DoctorIcon },
  { id: 'eat', label: 'Meals', Icon: BowlIcon },
  { id: 'me', label: 'Me', Icon: MeIcon },
]

const SLATE_SUB = { history: 'Your blood pressure trends', doctor: 'Your report, doctors and medicines', eat: 'Healthy eating for blood pressure', me: 'Your profile and settings' }

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

/** One person's diary. Remounted (fresh state) whenever the family member changes. */
function Diary({ profile, theme, onProfiles, onStopFollowing, onFollowed }) {
  const music = useMusic(!!theme.winter) // Winter lake has its own song
  const profileId = profile.id
  const readOnly = profile.kind === 'follow' // following a family member: view only
  const KEYS = useMemo(() => keysFor(profileId), [profileId])
  const [readings, setReadings] = useStoredState(KEYS.readings, [])
  const [settings, setSettingsRaw] = useStoredState(KEYS.settings, (stored) => mergeSettings(stored))
  const [favorites, setFavorites] = useStoredState(KEYS.favorites, [])
  // "Take only when high" medicine: after "I took it", the recheck waiting on Today (her phone only, Dec 11)
  const [rescue, setRescue] = useStoredState(`${KEYS.settings}.rescue`, null)
  const setSettings = useCallback((fn) => setSettingsRaw((s) => mergeSettings(typeof fn === 'function' ? fn(s) : fn)), [setSettingsRaw])
  // First-open interview (Lee, Dec 14): a new diary (no name yet) gets the questions once; "Finish setting up" on Me
  // reopens only the skipped ones. Decided once when the diary opens, so answering the name doesn't close it.
  const [setupOpen, setSetupOpen] = useState(() => (!readOnly && !settings.name && settings.setupDone !== true ? { welcome: true } : null))
  // Right after following from the interview: the family phone's notifications question (once)
  const [followerSetup, setFollowerSetup] = useState(() => { try { return readOnly && sessionStorage.getItem('bpdiary.setup.notify') === '1' } catch { return false } })
  const endFollowerSetup = () => { try { sessionStorage.removeItem('bpdiary.setup.notify') } catch { /* ignore */ } setFollowerSetup(false) }

  // Family sync: uploads from Mom's phone, view-only downloads on family phones
  const fam = useFamilySync({ kind: readOnly ? 'follow' : 'own', keys: KEYS, readings, setReadings, name: settings.name, setSettings,
    doctors: readOnly ? null : doctorsOf(settings),
    meds: readOnly ? null : medsOf(settings),
    meals: readOnly ? null : mealsShareOf(settings),
    verses: readOnly ? null : sharedOf(settings),
    onImported: (added) => {
      const r = added[added.length - 1]
      toast(added.length === 1 ? `Cuff reading added: ${r.sys}/${r.dia}` : `${added.length} cuff readings added`)
      if (!screen) setTab('today') // the second-reading steps and the average are on Today (never interrupts the form)
      if (settings.secondReading === false) fam.releaseAlerts(added.map((x) => x.id)) // no wait when it's turned off
    } })

  const [tab, setTab] = useState('today')
  // A shared recipe she chose to save (Lee, Dec 15): add it to her Favorites and open it on Meals.
  const [mealsOpenId, setMealsOpenId] = useState(null)
  useEffect(() => {
    const inc = takeIncoming()
    if (!inc || readOnly) return
    const res = addSharedRecipe(settings, inc.id, inc.recipe)
    setSettings(res.settings)
    setTab('eat')
    setMealsOpenId(res.id)
    toast(res.already ? 'It’s in your Favorites on Meals' : 'Saved in your Favorites on Meals')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // The tab bar's real height (it grows with large text and includes its own home-indicator padding), so the end of
  // every page can scroll clear of it with room to spare, instead of guessing a fixed size (Dec 13)
  const [navH, setNavH] = useState(null)
  const navObs = useRef(null)
  const navRef = useCallback((el) => {
    navObs.current?.disconnect()
    navObs.current = null
    if (!el) return
    const measure = () => setNavH(Math.ceil(el.getBoundingClientRect().height))
    measure()
    if (typeof ResizeObserver === 'function') { navObs.current = new ResizeObserver(measure); navObs.current.observe(el) }
  }, [])
  // iPhone bug (Lee, Dec 12: "the tabs get stuck like this every once in a while"): after the keyboard closes, iOS
  // sometimes keeps the shorter screen, so the tab bar sits where the keyboard's top edge was. Nudging the scroll
  // position makes the phone measure the full screen again. Runs after typing, after the app comes back, and on tab changes.
  useEffect(() => {
    let t
    const unstick = () => { clearTimeout(t); t = setTimeout(() => { const y = window.scrollY; window.scrollTo(window.scrollX, y + 1); window.scrollTo(window.scrollX, y) }, 120) }
    const onFocusOut = (e) => { if (e.target?.matches?.('input, textarea, select, [contenteditable]')) unstick() }
    const vv = window.visualViewport
    const onVV = () => { if (vv && vv.height >= window.innerHeight - 2) unstick() } // keyboard has gone
    document.addEventListener('focusout', onFocusOut)
    vv?.addEventListener('resize', onVV)
    window.addEventListener('orientationchange', unstick)
    window.addEventListener('pageshow', unstick)
    const onVis = () => { if (!document.hidden) unstick() }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearTimeout(t); document.removeEventListener('focusout', onFocusOut); vv?.removeEventListener('resize', onVV)
      window.removeEventListener('orientationchange', unstick); window.removeEventListener('pageshow', unstick); document.removeEventListener('visibilitychange', onVis)
    }
  }, [])
  const [docJump, setDocJump] = useState(0) // > 0: open Doctor at the PDF buttons (from Today's Share menu)
  const skyKey = useScene() // the watercolor painting for this time of day
  const pinnedScene = typeof location !== 'undefined' && new URLSearchParams(location.search).has('scene')
  const sceneKey = pinnedScene ? skyKey : sceneForMode(skyKey, theme.pref) // Day/Night picked by hand shows a matching painting
  // The phone's status bar takes the colour of the sky at the top of the painting, so the sky reaches the top edge (Lee, Dec 11)
  useEffect(() => {
    // Rose and Slate have no painting: the status bar takes the plain page color
    const top = theme.simple ? LOOK_TOP[theme.pick][theme.dark ? 'dark' : 'light'] : SCENES[sceneKey]?.top || (theme.dark ? '#131e28' : '#f7f3eb')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', top)
    // Newer iPhones paint the status bar from the page's own background instead, so give the page that colour too
    // (the app's screens cover it everywhere else, so nothing else changes)
    document.documentElement.style.backgroundColor = top
    document.body.style.backgroundColor = top
    try { if (!theme.simple) localStorage.setItem('bpdiary.topColor', top) } catch { /* private mode */ } // for theme-init.js next launch
  }, [sceneKey, theme.dark, theme.simple, theme.look, theme.pick])
  const [screen, setScreen] = useState(null) // { type: 'log' | 'result' | 'reminders' | 'blessing', ... }
  const [toastMsg, setToastMsg] = useState('')
  const [now, setNow] = useState(() => new Date())
  const [sheet, setSheet] = useState(null) // { type: 'appearance' | 'share' | 'reading', reading? }
  const toastTimer = useRef(null)
  // Sky paintings and Fishing trip: hold the Today tab while on Today and the words fade away so the painting shows on its
  // own; let go and they fade back (Lee, Dec 12). A quick tap does nothing: the fade starts after a short hold.
  const peekTimer = useRef(null)
  const peekEnd = useCallback(() => {
    clearTimeout(peekTimer.current)
    document.documentElement.classList.remove('peek')
    window.removeEventListener('pointerup', peekEnd); window.removeEventListener('pointercancel', peekEnd); window.removeEventListener('blur', peekEnd)
  }, [])
  const peekStart = useCallback(() => {
    clearTimeout(peekTimer.current)
    peekTimer.current = setTimeout(() => document.documentElement.classList.add('peek'), 180)
    window.addEventListener('pointerup', peekEnd); window.addEventListener('pointercancel', peekEnd); window.addEventListener('blur', peekEnd)
  }, [peekEnd])
  useEffect(() => peekEnd, [peekEnd])

  const toast = useCallback((msg) => {
    setToastMsg(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMsg(''), 2800)
  }, [])

  // Medicine added, changed or removed → her recipes are reviewed again and she's told when it's done.
  useMedReview({ settings, setSettings, creds: fam.scanCreds, readOnly, notify: (msg) => {
    toast(msg)
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        navigator.serviceWorker?.ready.then((r) => r.showNotification('BP Diary: Meals updated', { body: msg, tag: 'meals-review', icon: './icons/icon-192.png' })).catch(() => {})
      }
    } catch { /* the toast is enough */ }
  } })
  // Older recipes get their Nutrition Facts filled in, in the background.
  useFactsBackfill({ settings, setSettings, creds: fam.scanCreds, readOnly })
  usePhotoBackfill({ settings, setSettings, readOnly, creds: readOnly ? (fam.sync?.code ? { code: fam.sync.code } : null) : fam.scanCreds })

  // Once, after the two-readings update: tell family phones that alerts now come as one update
  // with the average. Tried again on later visits until the server confirms it went out.
  const announcing = useRef(false)
  useEffect(() => {
    if (readOnly || !fam.sharing || settings.secondReading === false || settings.twoReadingsAnnounced || announcing.current) return
    announcing.current = true
    fam.announceTwoReadings().then((ok) => {
      if (ok) setSettings((s) => ({ ...s, twoReadingsAnnounced: true }))
      else announcing.current = false
    })
  }, [readOnly, fam.sharing, settings.secondReading, settings.twoReadingsAnnounced]) // eslint-disable-line react-hooks/exhaustive-deps

  // If the phone refuses to save (storage full or blocked), say so clearly.
  useEffect(() => {
    const warn = () => toast('Couldn’t save on this device. Storage may be full. Please make a backup under Me.')
    window.addEventListener('bpdiary:save-failed', warn)
    return () => window.removeEventListener('bpdiary:save-failed', warn)
  }, [toast])

  // Invite + code, sent as two messages. Must run straight from the tap.
  const inviteFamily = () => {
    if (!fam.sync?.code) return
    sendFamilyInvite({ code: fmtCode(fam.sync.code), name: settings.name, toast })
      .then((r) => r === 'needs-tap' && setSheet({ type: 'sharecode' }))
  }

  // "Share family code" from the Who's checking? panel.
  useEffect(() => {
    const onShare = () => {
      if (readOnly) return
      if (fam.sharing && fam.sync?.code) {
        inviteFamily()
        return
      }
      setScreen(null)
      setTab('me')
      toast('Turn on family sharing first to get your code.')
      setTimeout(() => document.getElementById('family-sharing')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
    }
    window.addEventListener('bpdiary:share-code', onShare)
    return () => window.removeEventListener('bpdiary:share-code', onShare)
  }, [readOnly, fam.sharing, fam.sync, settings.name, toast])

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

  // Keep notifications working: on open and whenever the app comes back on screen (at most every 10 minutes),
  // re-register this phone's notification address, or turn the switch off if the phone has none (Dec 13)
  useEffect(() => {
    const code = fam.sync?.code
    if (!code) return undefined
    const flag = readOnly ? `${KEYS.sync}.alerts` : `${KEYS.sync}.ownerAlerts`
    let last = 0
    const run = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 10 * 60 * 1000 || !readJSON(flag, false)) return
      last = Date.now()
      const job = readOnly ? repairFamilyNotifications(code) : fam.sync.ownerKey ? repairFollowerNotices(code, fam.sync.ownerKey) : null
      job?.then((r) => { if (r === 'off') { writeJSON(flag, false); writeJSON(`${flag}.stopped`, true) } }) // .stopped: the closed card still says so
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [fam.sync?.code, fam.sync?.ownerKey, readOnly]) // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from the evening "thank you" notification? Show her verse. Cuff readings may still be
  // coming in, so wait a few seconds for tonight's reading before opening it.
  const [verseAsked, setVerseAsked] = useState(() => new URLSearchParams(location.search).get('verse') === '1')
  useEffect(() => {
    if (!verseAsked) return undefined
    history.replaceState(null, '', location.pathname)
    if (readOnly) { setVerseAsked(false); return undefined }
    const open = () => {
      setVerseAsked(false)
      // Never over a very high reading: Today shows what to do instead.
      if (latest.evening && categorize(latest.evening.sys, latest.evening.dia) === 'crisis') return
      setScreen({ type: 'blessing', dayDone: !!(latest.morning && latest.evening) })
    }
    if (latest.evening) { open(); return undefined }
    const t = setTimeout(open, 4000)
    return () => clearTimeout(t)
  }, [verseAsked, latest.evening]) // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from the morning AI credits notification (Lee, Dec 14)? Open Me with the AI credits card open.
  // Also when a top-up he approved is waiting for "Did it go through?" (Lee, Dec 15), in case the phone closed the app
  // while he was on the Billing page.
  useEffect(() => {
    const fromNotice = new URLSearchParams(location.search).get('credits') === 'open'
    if (!fromNotice && !(readCreditsKey() && readPending())) return
    if (fromNotice) history.replaceState(null, '', location.pathname)
    try { localStorage.setItem('bpdiary.fold.me-credits', '1') } catch { /* private mode */ }
    setTab('me')
  }, [])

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
    // A second reading a few minutes after the first belongs to the same morning or evening check.
    const last = readings.reduce((a, r) => (!a || r.ts > a.ts ? r : a), null)
    if (last && Date.now() - Date.parse(last.ts) < 10 * 60 * 1000) return last.session
    // After 3 PM it's always the evening reading, so a night reading is never filed as "Morning" (Lee, Dec 11).
    if (new Date().getHours() >= 15) return 'evening'
    return latest.morning && !latest.evening ? 'evening' : 'morning'
  }

  function saveReading({ session, sys, dia, pulse, tags }) {
    const old = screen?.edit
    if (old) {
      // Editing keeps the reading's id and time, so History, sync and the PDF all see one reading.
      const updated = { ...old, session, sys, dia, pulse, tags, editedAt: new Date().toISOString() }
      setReadings((list) => list.map((x) => (x.id === old.id ? updated : x)))
      fam.noteChange(updated.id, 'edit')
      toast('Reading updated')
      const rescueMed = rescueMedsFor(settings, sys)[0] || null
      if (categorize(sys, dia) === 'crisis' || rescueMed) {
        // Changed to a very high reading: show the same steps as a new one (911 if symptoms, re-test, doctor),
        // and the "take when high" medicine if this reaches its level.
        const next = readings.map((x) => (x.id === old.id ? updated : x))
        setScreen({ type: 'result', reading: updated, dayDone: dayComplete(next, updated.date), check: null, offerSecond: false, rescueMed })
        return
      }
      goHome()
      return
    }
    const t = new Date()
    const reading = { id: newId(), ts: t.toISOString(), date: dayKey(t), session, sys, dia, pulse, tags }
    const next = [...readings, reading]
    setReadings(next)
    const check = checkOf(next, reading)
    const isSecond = check && check.readings.length > 1
    const crisis = categorize(sys, dia) === 'crisis'
    // After "I took it": the next reading is the recheck. Otherwise, does this reach a "take when high" medicine?
    const pending = activeRecheck(rescue)
    const recheck = pending && reading.ts > pending.tookAt ? pending : null
    if (recheck) setRescue(null)
    const rescueMed = recheck ? null : (rescueMedsFor(settings, sys)[0] || null)
    // Family alerts: the first reading waits up to 5 minutes on the server for the second one, then
    // family get one alert with the average. With the second reading turned off, no wait.
    fam.noteChange(reading.id, 'new', isSecond
      ? { avg: { n: check.readings.length, sys: check.sys, dia: check.dia }, prev: check.readings.slice(0, -1).map((x) => x.id).slice(-4) }
      : settings.secondReading === false ? { hold: false } : undefined)
    setScreen({
      type: 'result', reading, dayDone: dayComplete(next, reading.date),
      check: isSecond ? check : null,
      offerSecond: settings.secondReading !== false && !isSecond && !crisis && !rescueMed && !recheck,
      rescueMed, recheck,
    })
  }

  function deleteReading(r) {
    if (!window.confirm(`Delete the reading ${r.sys}/${r.dia}?`)) return
    fam.noteDelete(r) // so the deletion reaches family phones too
    setReadings((list) => list.filter((x) => x.id !== r.id))
    setSheet(null)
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
    content = <ReadingForm key={screen.session + (screen.n || '') + (screen.edit?.id || '')} initialSession={screen.session || defaultSession()}
      lastReading={screen.edit ? null : readings[readings.length - 1]} editing={screen.edit}
      initialTags={screen.rested ? [screen.rested === 2 ? 'rested2' : 'rested'] : undefined}
      onSave={saveReading} onCancel={() => setScreen(null)} />
  } else if (screen?.type === 'rest') {
    // Guided reading: rest first (2 minutes, or 5 the AHA way), then the form with "Rested" ticked.
    const mins = settings.restPlan === 'aha' ? 5 : 2
    content = <RestFirst session={screen.session} minutes={mins} onCancel={() => setScreen(null)}
      onReady={() => setScreen({ type: 'log', session: screen.session, rested: mins })} />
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
        {screen.check && (
          <p className="mb-4 rounded-2xl bg-sunk p-4 text-xl">
            Average of your {screen.check.readings.length} readings: <b className="tabular-nums">{screen.check.sys}/{screen.check.dia}</b>
          </p>
        )}
        {screen.recheck && (
          <RecheckResult reading={r} rescue={screen.recheck} settings={settings}
            med={medsOf(settings).find((m) => m.id === screen.recheck.medId)} />
        )}
        {screen.rescueMed && (
          <RescueMed reading={r} med={screen.rescueMed} settings={settings}
            onTook={(med, at) => {
              const lv = medLevel(med)
              setRescue({
                readingId: r.id, medId: med.id, medName: med.name, sys: r.sys, level: lv?.level, strict: !!lv?.strict, tookAt: at,
                recheckAt: med.recheckMin ? new Date(Date.parse(at) + med.recheckMin * 60000).toISOString() : null,
              })
              fam.medTaken?.({ readingId: r.id, med: [med.name, med.strength].filter(Boolean).join(' '), at })   // tell family (Dec 16)
            }} />
        )}
        <FeedbackCard reading={r} target={settings.target} familyTold={!!fam.sharing} />
        <div className="space-y-3">
          {screen.offerSecond && (
            <SecondReading
              onLog={() => setScreen({ type: 'log', session: r.session, n: Date.now() })}
              familyNote={fam.sharing}
              onSkip={() => { dismissSecond(r.id); fam.releaseAlerts([r.id]); setScreen({ ...screen, offerSecond: false }) }} />
          )}
          {cat === 'crisis' && (
            <CrisisActions settings={settings} onRetest={() => setScreen({ type: 'log', session: r.session, n: Date.now() })} />
          )}
          {blessing ? (
            <button type="button" className={btnPrimary} onClick={() => setScreen({ type: 'blessing', dayDone: screen.dayDone })}>
              🌙 Unlock Tonight&rsquo;s Blessing
            </button>
          ) : (
            <button type="button" className={cat === 'crisis' || screen.rescueMed ? btnSecondary : btnPrimary} onClick={goHome}>Done</button>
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
  } else if (screen?.type === 'about') {
    content = <AboutTracker settings={settings} onClose={() => setScreen(null)} />
  } else if (tab === 'history') {
    content = <HistoryView readings={readings} now={now} onOpenReading={(r) => setSheet({ type: 'reading', reading: r })}
      reactions={fam.reactions} myReactions={fam.myReactions} target={settings.target} />
  } else if (tab === 'eat') {
    content = <EatWell settings={settings} setSettings={setSettings} readOnly={readOnly} who={settings.name} creds={fam.scanCreds} toast={toast}
      picks={fam.picks} myFollowerId={fam.myFollowerId} onPick={fam.following ? fam.pickRecipe : null} onDropPick={fam.sharing ? fam.dropPick : null}
      onDoctor={() => { setTab('doctor'); window.scrollTo(0, 0) }} openId={mealsOpenId} onOpened={() => setMealsOpenId(null)}
      readings={readings} onLog={() => setScreen({ type: 'log' })} />
  } else if (tab === 'doctor') {
    content = <DoctorReport readings={readings} settings={settings} toast={toast} jumpOnOpen={docJump} onJumped={() => setDocJump(0)}
      doctorsSlot={<>
        <MyDoctors settings={settings} setSettings={setSettings} toast={toast} readOnly={readOnly} who={settings.name} />
        <MyMeds settings={settings} setSettings={setSettings} toast={toast} readOnly={readOnly} who={settings.name} scanCreds={fam.scanCreds} />
        {/* Last week's report stays here all week; on Sunday it is also at the top of Today (Lee, Dec 13) */}
        <WeeklyReport readings={readings} now={now} name={settings.name} exercise={settings.exercise} self={!readOnly} target={settings.target} compact />
      </>} />
  } else if (tab === 'me' && readOnly) {
    content = (
      <section aria-labelledby="me-h">
        <h1 id="me-h" tabIndex={-1} className="sr-only">{settings.name || 'Family member'}</h1>
        <FamilySharing fam={fam} name={settings.name} toast={toast} onStopFollowing={onStopFollowing} />
        {/* Notifications on Me too, above Appearance (Lee, Dec 13); also on Today under "More for today" */}
        {fam.sync?.code && <div className="mb-3"><FamilyAlerts code={fam.sync.code} storageKey={`${KEYS.sync}.alerts`} name={settings.name} toast={toast} folded /></div>}
        <Appearance theme={theme} />
        <MusicCard music={music} />
        <div className="mt-3"><VersionLine /></div>
      </section>
    )
  } else if (tab === 'me') {
    content = (
      <Settings settings={settings} setSettings={setSettings} readings={readings} setReadings={setReadings}
        favorites={favorites} setFavorites={setFavorites} toast={toast} theme={theme} onReminders={() => setScreen({ type: 'reminders' })}
        familyOn={!readOnly && !!fam.sharing}
        onDoctors={() => { setTab('doctor'); window.scrollTo(0, 0) }}
        setupSlot={settings.setupSkipped?.length ? (
          // Skipped interview questions come back from here (Lee, Dec 14)
          <button type="button" data-testid="finish-setup" onClick={() => setSetupOpen({ welcome: false, steps: settings.setupSkipped })}
            className="mb-3 flex w-full items-center gap-4 rounded-3xl bg-due-bg p-5 text-left text-due-ink elev">
            <span className="min-w-0 flex-1"><span className="block text-xl font-extrabold">Finish setting up</span>
              <span className="block text-base">{settings.setupSkipped.length === 1 ? '1 question' : `${settings.setupSkipped.length} questions`} left: {settings.setupSkipped.map((k) => STEP_LABELS[k]?.toLowerCase()).filter(Boolean).join(', ')}</span></span>
            <span aria-hidden="true" className="text-2xl">›</span>
          </button>
        ) : null}
        topSlot={fam.sharing ? <FollowersCard followers={fam.followers} onInvite={inviteFamily} /> : null}
        musicSlot={<MusicCard music={music} />}
        notifySlot={fam.sharing && fam.sync?.code && fam.sync?.ownerKey ? <OwnerAlerts fam={fam} alertsKey={`${KEYS.sync}.ownerAlerts`} toast={toast} /> : null}
        familySlot={<div id="family-sharing"><FamilySharing fam={fam} name={settings.name} toast={toast} alertsKey={`${KEYS.sync}.ownerAlerts`}
          onShareCode={inviteFamily} />
          <CuffCard fam={fam} readings={readings} toast={toast}
            onFamilySharing={() => { openFold('me-family'); setTimeout(() => document.getElementById('family-sharing')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50) }} /></div>} />
    )
  } else {
    content = (
      // Switching Day ↔ Night redraws Today, so the new painting shows first and the cards fade in again (Lee, Dec 12)
      <TodayView key={theme.dark ? 'night' : 'day'} name={settings.name} now={now} readings={readings} latestToday={latest} settings={settings}
        dark={theme.dark} readOnly={readOnly} fam={fam} streak={streak} simple={theme.simple} look={theme.look} setSettings={setSettings}
        onTab={(t) => { setTab(t); window.scrollTo(0, 0) }}
        verseUnlocked={!!latest.evening && categorize(latest.evening.sys, latest.evening.dia) !== 'crisis'}
        onLog={(s, rested) => setScreen({ type: 'log', session: s, rested })}
        onBegin={(s) => setScreen({ type: 'rest', session: s })}
        onRestPlan={(restPlan) => { setSettings((s) => ({ ...s, restPlan })); toast(restPlan === 'aha' ? 'AHA way: 5 minutes, two readings' : '2 minutes, one reading') }}
        onEdit={(r) => setScreen({ type: 'log', session: r.session, edit: r })}
        alertsKey={`${KEYS.sync}.alerts`} toast={toast}
        onReminders={() => setScreen({ type: 'reminders' })}
        onShare={() => setSheet({ type: 'share' })}
        onAbout={() => setScreen({ type: 'about' })}
        onOpenVerse={() => setScreen({ type: 'blessing', dayDone: !!(latest.morning && latest.evening) })}
        onOpenReading={(r) => setSheet({ type: 'reading', reading: r })}
        rescueSlot={!readOnly && activeRecheck(rescue) && (
          <RecheckCard rescue={rescue} onLog={() => setScreen({ type: 'log', session: defaultSession() })} onDismiss={() => setRescue(null)} />
        )} />
    )
  }

  // "About this tracker" at the top of Me, as a card that opens and closes (Lee, Dec 14; it was a link at the bottom).
  // The link in Today's "More for today" still opens it as its own page.
  if (!screen && tab === 'me') {
    content = (
      <>
        <Fold id="me-about" headingId="me-about-h" title="About this tracker" className="mb-3" bodyClass="px-5 pb-5 max-[400px]:px-2 max-[400px]:pb-3"
          summary="Overview video, emergency steps, what the labels mean, privacy">
          <AboutTracker settings={settings} inline />
        </Fold>
        {/* Only on a device with the private AI credits key (Lee, Dec 14); nothing shows otherwise */}
        <AiCredits toast={toast} />
        {content}
      </>
    )
  }

  return (
    <>
      {/* Rose / Slate (simple styles): no painting, no scene colors; the colors come from html[data-look] */}
      <div className={`scene-root relative min-h-dvh bg-paper print:hidden ${theme.simple ? 'look-simple' : `scene-${sceneKey} ${SCENES[sceneKey].dark ? 'scene-dark' : ''}`}`}>
        {!theme.simple && <Scenery scene={sceneKey} tall={tab === 'today' && !screen} />}
        {theme.look === 'fishing' && (theme.winter ? <WinterScene night={theme.dark} /> : <FishingScene night={theme.dark} />)}
        <Header name={settings.name} onProfiles={onProfiles} dark={theme.dark} plain={theme.simple} look={theme.look}
          onReminders={theme.simple && !readOnly && tab === 'today' && !screen ? () => setScreen({ type: 'reminders' }) : undefined}
          onAppearance={() => setSheet({ type: 'appearance' })}
          onShare={tab === 'today' && !screen && !(theme.simple && !readOnly) ? () => setSheet({ type: 'share' }) : undefined} // simple styles: the bell takes this spot; Share stays in More for today
          onHome={tab === 'today' && !screen ? undefined : () => { setSheet(null); goHome(); window.scrollTo(0, 0) }}
          shared={readOnly} music={music} />
        <main style={navH ? { '--tabbar-h': `${navH}px` } : undefined}
          className={`relative z-10 mx-auto max-w-xl px-4 pb-[calc(var(--tabbar-h,5.7rem)+24px)] ${tab === 'today' && !screen ? 'pt-2' : theme.simple ? 'pt-1' : 'main-below-art'}`}>
          {/* Simple styles: a big plain page title on every tab (the screen reader title is already in each page) */}
          {theme.simple && !screen && tab !== 'today' && (
            <div aria-hidden="true" className={`mb-4 px-1 ${theme.look === 'fishing' ? 'text-center' : ''}`}>
              <p className="look-title m-0 font-extrabold leading-tight">{TABS.find((t) => t.id === tab)?.label}</p>
              {/* Simple blue: a short line under each title, as in Lee's second video */}
              {theme.look === 'slate' && <p className="m-0 mt-0.5 text-lg text-ink-soft">{SLATE_SUB[tab]}</p>}
            </div>
          )}
          {content}
        </main>

        {!screen && (
          <nav aria-label="Main" ref={navRef}
            className="tabbar-noselect tabbox fixed bottom-0 left-0 right-0 z-50 px-3 pb-[calc(env(safe-area-inset-bottom)*0.5)] print:hidden">
            {/* A floating box, like Facebook's tab bar but squarer (Lee, Dec 13): the page shows around it */}
            <div className="tabbox-in mx-auto mb-1.5 grid max-w-xl grid-cols-5 gap-0.5 p-1">
              {TABS.map(({ id, label, Icon }) => {
                const on = tab === id
                return (
                  <button key={id} type="button" onClick={() => setTab(id)} aria-current={on ? 'page' : undefined}
                    {...(id === 'today' && on && (!theme.simple || theme.look === 'fishing')
                      ? { onPointerDown: peekStart, onContextMenu: (e) => e.preventDefault() } : null)}
                    className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 leading-tight
                      transition duration-200 ease-out active:scale-95 ${on ? 'nav-on font-extrabold' : 'font-semibold text-ink-soft'}`}>
                    {/* Simple styles use the video's icons: a filled house when Today is chosen, a calendar for History */}
                    {theme.simple && id === 'today' && on ? <HomeSolidIcon size={28} />
                      : theme.look === 'slate' && id === 'history' ? <ClockIcon size={28} stroke={on ? 2.4 : 1.9} />
                      : theme.look === 'slate' && id === 'eat' ? <ForkKnifeIcon size={28} stroke={on ? 2.4 : 1.9} />
                      : theme.simple && id === 'history' ? <CalendarIcon size={28} stroke={on ? 2.4 : 1.9} />
                      : <Icon size={28} stroke={on ? 2.6 : 2} />}
                    <span className="nav-label">{label}</span>
                  </button>
                )
              })}
            </div>
          </nav>
        )}
      </div>

      {screen?.type === 'blessing' && (
        <EveningBlessing
          scene={sceneKey}
          verse={verse}
          streak={streak}
          dayDone={screen.dayDone}
          name={settings.name}
          isFavorite={favorites.includes(verse.ref)}
          onToggleFavorite={() =>
            setFavorites((f) => (f.includes(verse.ref) ? f.filter((x) => x !== verse.ref) : [...f, verse.ref]))
          }
          onShare={() => sharePassage(verse, toast, settings.name)}
          sentToFamily={isShared(settings, verse.ref)}
          onSendFamily={!readOnly && fam.sharing ? () => {
            const on = !isShared(settings, verse.ref)
            setSettings((s) => ({ ...s, sharedVerses: toggleShared(s, verse) }))
            toast(on ? 'Sent to your family' : 'Taken back from your family')
          } : null}
          onClose={goHome}
        />
      )}

      {/* The first-open interview replaces the old name-only welcome (Lee, Dec 14): the name is its first question */}
      {setupOpen && !readOnly && (
        <Setup settings={settings} setSettings={setSettings} fam={fam} theme={theme} alertsKey={`${KEYS.sync}.ownerAlerts`} toast={toast}
          steps={setupOpen.steps} welcome={setupOpen.welcome} onFollowed={setupOpen.welcome ? onFollowed : undefined}
          onDone={() => { setSetupOpen(null); setTab('today'); window.scrollTo(0, 0) }} />
      )}
      {followerSetup && readOnly && fam.sync?.code && (
        <FollowerSetup name={settings.name} onDone={endFollowerSetup}>
          <FamilyAlerts code={fam.sync.code} storageKey={`${KEYS.sync}.alerts`} name={settings.name} toast={toast} />
        </FollowerSetup>
      )}

      {sheet?.type === 'sharecode' && fam.sync?.code && (
        <ShareCodeSheet code={fmtCode(fam.sync.code)} toast={toast} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'appearance' && <AppearanceSheet theme={theme} onClose={() => setSheet(null)} />}
      {sheet?.type === 'share' && (
        <ShareSheet onClose={() => setSheet(null)} familyAvailable={syncAvailable} readOnly={readOnly}
          onDoctor={() => { setSheet(null); setScreen(null); setDocJump((n) => n + 1); setTab('doctor') }} // lands on the PDF / Copy / Print buttons
          onFamily={() => {
            setSheet(null); setScreen(null); setTab('me')
            setTimeout(() => document.getElementById('family-sharing')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
          }}
          onApp={() => { setSheet(null); onShare() }} />
      )}
      {sheet?.type === 'reading' && (
        <ReadingDetails reading={sheet.reading} onClose={() => setSheet(null)} onDelete={readOnly ? null : deleteReading}
          reactions={fam.reactions[sheet.reading.id]} who={settings.name} toast={toast}
          mine={readOnly && fam.following ? fam.myReactions[sheet.reading.id] || null : undefined}
          onReact={readOnly && fam.following ? fam.react : null}
          more={readOnly && fam.following ? { sendNote: fam.sendNote, textTo: fam.textTo, setTextTo: fam.setTextTo } : null} />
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
  const [gate, setGate] = useState(needsHomeScreen)
  // Opened from a shared recipe link (Lee, Dec 14): the recipe first, then the app (the Home Screen steps for new people).
  const [shared, setShared] = useState(sharedRecipeId)
  const exploreFromRecipe = () => { history.replaceState(null, '', location.pathname); setShared(null); window.scrollTo(0, 0) }
  // Inside the installed app (Lee, Dec 15): a link opened in the app (Android), or one pasted into Meals, offers to
  // save the dish to her own recipes. In a browser the page stays as it was for people without the app.
  const [pasted, setPasted] = useState(false)
  useEffect(() => {
    const on = (e) => { if (/^[0-9a-f]{12}$/.test(e.detail?.id || '')) { setPasted(true); setShared(e.detail.id); window.scrollTo(0, 0) } }
    window.addEventListener(SHARED_EVENT, on)
    return () => window.removeEventListener(SHARED_EVENT, on)
  }, [])
  const closeRecipe = () => { setPasted(false); exploreFromRecipe() }
  const saveFromRecipe = (recipe) => {
    stashIncoming(shared, recipe)
    // Recipes are kept in her own diary: on a family phone that's showing someone else's, open this device's own one.
    const cur = profiles.find((p) => p.id === currentId)
    if (cur?.kind === 'follow') { const own = profiles.find((p) => p.kind !== 'follow'); if (own) setCurrentId(own.id) }
    closeRecipe()
  }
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
      ? `Stop following ${who}? Their readings will be removed from this device (they keep them on theirs).`
      : `Remove ${who} and all of their readings from this device? This can't be undone.`
    if (!window.confirm(msg)) return
    if (p.kind === 'follow') {
      const fs = readJSON(keysFor(p.id).sync, {}) || {}
      unregisterFollower(fs.code, fs.followerId)
      const code = fs.code
      if (code && readJSON(`${keysFor(p.id).sync}.alerts`, false)) turnOffFamilyNotifications(code).catch(() => {})
      try { localStorage.removeItem(`${keysFor(p.id).sync}.alerts`); localStorage.removeItem(`${keysFor(p.id).sync}.alerts.stopped`) } catch { /* ignore */ }
    }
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
    const prev = existing ? readJSON(keys.sync, {}) : {}
    // The name family will see: this phone's own diary that was open when following.
    const me = profiles.find((p) => p.id === activeId && p.kind !== 'follow') || profiles.find((p) => p.kind !== 'follow')
    const myName = (me ? profileName(me.id) : '') || prev?.myName || ''
    writeJSON(keys.sync, { code, follow: true, lastSync: Date.now(), followerId: prev?.followerId || newFollowerId(),
      reactions: prev?.reactions || {}, myName })
    writeJSON(keys.readings, readings)
    writeJSON(keys.settings, mergeSettings({ name: name || 'Family member' }))
    if (!existing) {
      setProfiles((list) => [...list, { id, kind: 'follow' }])
      // Let the diary owner know someone new is following (with this phone's own name).
      noticeFollowed(code, myName)
    }
    switchTo(id)
  }
  const activeProfile = profiles.find((p) => p.id === activeId) || { id: activeId }

  return (
    <>
      {/* Opened in a phone's browser: Home Screen first, every time, until it's opened from the icon (Lee, Dec 14).
          The diary opens after it, so only one screen is on the page (and screen readers hear just that one). */}
      {shared ? <SharedRecipe id={shared} onExplore={exploreFromRecipe} mode={pasted || isStandaloneApp() ? 'app' : 'site'}
        onSave={saveFromRecipe} onClose={closeRecipe} /> : gate ? <HomeScreenGate onSkip={() => setGate(false)} /> : (
        <Diary key={activeId} profile={activeProfile} theme={theme} onProfiles={() => setSheetOpen(true)}
          onStopFollowing={() => remove(activeProfile, { switchAway: true })} onFollowed={syncAvailable ? follow : undefined} />
      )}
      {sheetOpen && (
        <WhoIsCheckingModal profiles={named} currentId={activeId} onSwitch={switchTo} onAdd={add} onRemove={(p) => remove(p)}
          onClose={() => setSheetOpen(false)} canFollow={syncAvailable} onFollowed={follow}
          onShareCode={activeProfile.kind === 'follow' ? undefined : () => {
            setSheetOpen(false)
            window.dispatchEvent(new CustomEvent('bpdiary:share-code'))
          }} />
      )}
    </>
  )
}

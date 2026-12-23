import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { applySharedMeals } from './recipes.js'
import { cleanShared } from './verseShare.js'
import { supabase, supabaseUrl, syncAvailable } from './supabase.js'
import { useStoredState } from './storage.js'
import { myName, newFollowerId } from './profiles.js'
import { withDoctors } from './doctors.js'
import { dayKey } from './dates.js'

/*
 * Family sync (offline first)
 * ---------------------------
 * The phone's localStorage stays the source of truth. Mom's phone uploads any reading
 * the server hasn't seen yet, plus deletions, whenever it's online. Family phones
 * download her readings (view only) and refresh live when her phone sends a ping.
 *
 * Stored per profile under keys.sync:
 *   Mom (owner):     { code, ownerKey, pushed: [ids], deletes: [readings], name, lastSync, cuffSeen: [ids] }
 *   Family (follow): { code, follow: true, lastSync, followerId, reactions: { readingId: 'heart' | 'better' | 'meh' | 'worried' } }
 * The owner's view of followers and reactions is cached under keys.sync + '.feed'.
 */

// ------------------------------------------------------------ codes ----
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L to avoid mix-ups
const randomChars = (n) => {
  const buf = new Uint32Array(n)
  crypto.getRandomValues(buf)
  return Array.from(buf, (x) => ALPHABET[x % ALPHABET.length]).join('')
}
export const normCode = (s = '') => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
export const fmtCode = (s = '') => (normCode(s).match(/.{1,4}/g) || []).join('-')
export const isCodeShape = (s) => normCode(s).length === 12
const newFamilyCode = () => fmtCode(randomChars(12)) // ~59 bits: not guessable
const newOwnerKey = () => randomChars(32)

/** This phone's own key for the label reader, so scanning works without family sharing (made once, kept). */
const SCAN_KEY = 'bpdiary.scanKey'
function scanKey() {
  try {
    let k = localStorage.getItem(SCAN_KEY)
    if (!k || k.length < 20) {
      k = randomChars(32)
      localStorage.setItem(SCAN_KEY, k)
    }
    return k
  } catch {
    return randomChars(32)
  }
}

async function sha256hex(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
// Live-update channel name derived from the code (the code itself is never sent to Realtime)
const channelFor = async (code) => `bp-${(await sha256hex(`channel:${normCode(code)}`)).slice(0, 32)}`

// ------------------------------------------------------ row mapping ----
/** Same limits the database enforces, so one odd reading can't block a whole upload. */
export const validForSync = (r) =>
  r && typeof r.id === 'string' && (r.session === 'morning' || r.session === 'evening') &&
  Number.isFinite(r.sys) && r.sys >= 40 && r.sys <= 300 &&
  Number.isFinite(r.dia) && r.dia >= 20 && r.dia <= 200 &&
  (r.pulse == null || (Number.isFinite(r.pulse) && r.pulse >= 25 && r.pulse <= 250))

const toRow = (r, deleted = false) => ({
  id: r.id, taken_at: r.ts, day: r.date, session: r.session,
  systolic: r.sys, diastolic: r.dia, pulse: r.pulse ?? null, tags: r.tags || [], deleted,
})
const fromRow = (x) => ({
  id: x.id, ts: new Date(x.taken_at).toISOString(), date: String(x.day).slice(0, 10), session: x.session,
  sys: x.systolic, dia: x.diastolic, pulse: x.pulse ?? null, tags: x.tags || [],
})

// ------------------------------------------------------------- server ----
async function rpc(fn, args) {
  if (!supabase) throw Object.assign(new Error('Family sync is not set up.'), { kind: 'off' })
  if (!navigator.onLine) throw Object.assign(new Error('offline'), { kind: 'offline' })
  let res
  try {
    res = await supabase.rpc(fn, args)
  } catch {
    throw Object.assign(new Error('offline'), { kind: 'offline' })
  }
  if (res.error) {
    const offline = /fetch|network|Failed to fetch|Load failed/i.test(res.error.message || '')
    throw Object.assign(new Error(res.error.message), { kind: offline ? 'offline' : 'error', code: res.error.code })
  }
  return res.data
}

/** Used when someone types a family code: checks it and returns that person's diary. */
export async function fetchFamily(code) {
  const data = await rpc('get_family', { p_code: normCode(code) })
  if (!data) throw Object.assign(new Error('That code didn’t match anyone. Check it and try again.'), { kind: 'invalid' })
  return { name: data.name || '', readings: (data.readings || []).map(fromRow), doctors: Array.isArray(data.doctors) ? data.doctors : [], meds: Array.isArray(data.meds) ? data.meds : [], meals: data.meals && typeof data.meals === 'object' && !Array.isArray(data.meals) ? data.meals : null, verses: Array.isArray(data.verses) ? data.verses : null, picks: Array.isArray(data.picks) ? data.picks : [] }
}

/** Live "something changed" pings between Mom's phone and family phones. */
function useBroadcast(code, onPing) {
  const chRef = useRef(null)
  const cb = useRef(onPing)
  cb.current = onPing
  useEffect(() => {
    if (!supabase || !code) return undefined
    let ch = null
    let cancelled = false
    channelFor(code).then((name) => {
      if (cancelled) return
      ch = supabase.channel(name, { config: { broadcast: { self: false } } })
      ch.on('broadcast', { event: 'changed' }, () => cb.current?.())
      ch.subscribe()
      chRef.current = ch
    })
    return () => {
      cancelled = true
      if (ch) supabase.removeChannel(ch)
      chRef.current = null
    }
  }, [code])
  return useCallback(() => {
    chRef.current?.send({ type: 'broadcast', event: 'changed', payload: { at: Date.now() } })
  }, [])
}

/** Best effort: tell the diary owner this phone stopped following. */
export function unregisterFollower(code, followerId) {
  if (!syncAvailable || !code || !followerId) return
  rpc('unregister_follower', { p_code: normCode(code), p_follower_id: followerId }).catch(() => {})
}

/** Best effort: if the notification service isn't set up yet, readings still sync normally. */
function notifyFamily(code, ownerKey, events) {
  if (!supabase || !navigator.onLine) return
  try {
    supabase.functions
      .invoke('notify-family', { body: { action: 'notify', code: normCode(code), ownerKey, events } })
      .catch(() => {})
  } catch { /* notifications are optional */ }
}

// --------------------------------------------------------------- hook ----
/**
 * @param kind 'own' | 'follow'
 * Returns { available, sync, status, pending, enable, rotate, disable, refresh, noteDelete }
 */
export function useFamilySync({ kind, keys, readings, setReadings, name, setSettings, doctors, meds, meals, verses, onImported }) {
  const [sync, setSync] = useStoredState(keys.sync, null)
  const [status, setStatus] = useState(() => ({ state: sync?.code ? 'idle' : 'off', at: sync?.lastSync || null }))
  const busy = useRef(false)
  const ref = useRef({})
  ref.current = { sync, readings, name }

  const sharing = kind === 'own' && !!sync?.code && !sync?.follow
  const following = kind === 'follow' && !!sync?.code
  // Recipes family members starred for her: [{ recipe_id, follower_id, name, recipe, at }].
  const [picks, setPicks] = useStoredState(`${keys.sync}.picks`, [])

  const fail = (e) =>
    setStatus((s) => ({ ...s, state: e.kind === 'offline' ? 'offline' : e.code === '42501' ? 'denied' : 'error', message: e.message }))

  /* ---------- Mom's phone: upload ---------- */
  const pending = useMemo(() => {
    if (!sharing) return 0
    const pushed = new Set(sync.pushed || [])
    return readings.filter((r) => !pushed.has(r.id) && validForSync(r)).length + (sync.deletes || []).length
  }, [sharing, sync, readings])

  const pingRef = useRef(null)
  const doPush = useCallback(async () => {
    const { sync: s, readings: rs, name: nm } = ref.current
    if (!syncAvailable || kind !== 'own' || !s?.code || busy.current) return
    const pushed = new Set(s.pushed || [])
    const ups = rs.filter((r) => !pushed.has(r.id) && validForSync(r))
    const dels = (s.deletes || []).filter(validForSync)
    const wantName = nm || null
    if (!ups.length && !dels.length && s.name === wantName) {
      setStatus({ state: 'synced', at: s.lastSync || Date.now() })
      return
    }
    busy.current = true
    setStatus((st) => ({ ...st, state: 'syncing' }))
    try {
      await rpc('push_readings', {
        p_code: normCode(s.code), p_owner_key: s.ownerKey,
        p_rows: [...ups.map((r) => toRow(r)), ...dels.map((r) => toRow(r, true))],
        p_name: wantName,
      })
      const at = Date.now()
      const live = new Set(ref.current.readings.map((r) => r.id))
      setSync((cur) => (cur && cur.code === s.code
        ? {
            ...cur,
            pushed: [...new Set([...(cur.pushed || []), ...ups.map((r) => r.id)])].filter((id) => live.has(id)),
            deletes: (cur.deletes || []).filter((d) => !dels.some((x) => x.id === d.id)),
            name: wantName,
            lastSync: at,
          }
        : cur))
      setStatus({ state: 'synced', at })
      pingRef.current?.()
      // Tell family phones (push notification) about readings she just saved or edited.
      const events = (s.notify || []).filter((n) => ups.some((r) => r.id === n.id)).slice(-5)
      if (events.length) {
        setSync((cur) => (cur ? { ...cur, notify: (cur.notify || []).filter((n) => !events.some((e) => e.id === n.id && e.kind === n.kind)) } : cur))
        notifyFamily(s.code, s.ownerKey, events)
      }
    } catch (e) {
      fail(e)
    } finally {
      busy.current = false
    }
  }, [kind, setSync]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Family phone: download ---------- */
  const refresh = useCallback(async () => {
    const s = ref.current.sync
    if (!syncAvailable || kind !== 'follow' || !s?.code || busy.current) return
    busy.current = true
    setStatus((st) => ({ ...st, state: 'syncing' }))
    try {
      const fam = await fetchFamily(s.code)
      setReadings(fam.readings)
      // Say who this phone is, so the diary owner can see their followers.
      const followerId = s.followerId || newFollowerId()
      if (!s.followerId) setSync((cur) => (cur ? { ...cur, followerId } : cur))
      rpc('register_follower', { p_code: normCode(s.code), p_follower_id: followerId, p_name: s.myName || myName() || 'Family member' }).catch(() => {})
      if (fam.name) setSettings((cur) => ({ ...cur, name: fam.name }))
      // Her care team, read-only on family phones.
      setSettings((cur) => withDoctors(cur, fam.doctors))
      // Her medications, read-only on family phones.
      setSettings((cur) => ({ ...cur, meds: fam.meds }))
      // Her Meals choices (eating plan, health needs, recipes, this week's list), read-only.
      if (fam.meals?.v === 1) setSettings((cur) => applySharedMeals(cur, fam.meals))
      // Bible passages she shared with family.
      if (fam.verses) setSettings((cur) => ({ ...cur, familyVerses: cleanShared(fam.verses) }))
      // Recipes family members starred for her.
      setPicks(fam.picks)
      const at = Date.now()
      setSync((cur) => (cur ? { ...cur, lastSync: at } : cur))
      setStatus({ state: 'synced', at })
    } catch (e) {
      if (e.kind === 'invalid') setStatus((st) => ({ ...st, state: 'invalid', message: 'This family code no longer works. Ask for the new code.' }))
      else fail(e)
    } finally {
      busy.current = false
    }
  }, [kind, setReadings, setSettings, setSync, setPicks]) // eslint-disable-line react-hooks/exhaustive-deps


  /* ---------- Mom's phone: readings from her Bluetooth cuff ----------
   * Cuff → Omron Connect → Apple Health → iPhone Shortcut → server (ids start with "hk-").
   * Her phone adds the ones it hasn't seen. Each one is added once: if she deletes it,
   * it stays deleted. If she already typed the same numbers in, the cuff copy is dropped. */
  const importBusy = useRef(false)
  const importedCb = useRef(onImported)
  importedCb.current = onImported
  const pullImports = useCallback(async () => {
    const s = ref.current.sync
    if (!syncAvailable || kind !== 'own' || !s?.code || !s.ownerKey || importBusy.current) return
    importBusy.current = true
    try {
      const rows = await rpc('owner_imports', { p_code: normCode(s.code), p_owner_key: s.ownerKey })
      const local = ref.current.readings
      const have = new Set(local.map((r) => r.id))
      const seen = new Set(ref.current.sync?.cuffSeen || [])
      const fresh = (Array.isArray(rows) ? rows : []).map(fromRow)
        .filter((r) => r.id.startsWith('hk-') && !have.has(r.id) && !seen.has(r.id) && validForSync(r))
      if (!fresh.length) return
      const typed = (r) => local.some((x) => x.sys === r.sys && x.dia === r.dia && Math.abs(Date.parse(x.ts) - Date.parse(r.ts)) < 15 * 60000)
      const dupes = fresh.filter(typed)
      const add = fresh.filter((r) => !typed(r)).map((r) => ({ ...r, source: 'cuff' }))
      if (add.length) {
        setReadings((list) => {
          const ids = new Set(list.map((x) => x.id))
          return [...list, ...add.filter((r) => !ids.has(r.id))].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))
        })
      }
      setSync((cur) => (cur && cur.code === s.code ? {
        ...cur,
        pushed: [...new Set([...(cur.pushed || []), ...add.map((r) => r.id)])],
        deletes: [...(cur.deletes || []), ...dupes], // remove the extra copy from family phones too
        cuffSeen: [...(cur.cuffSeen || []), ...fresh.map((r) => r.id)].slice(-400),
      } : cur))
      if (add.length) importedCb.current?.(add)
    } catch { /* tried again in a minute, and whenever the app opens */ } finally {
      importBusy.current = false
    }
  }, [kind, setReadings, setSync])

  /* ---------- Mom's phone: share her doctors with family ---------- */
  const doctorsJson = JSON.stringify(doctors || [])
  useEffect(() => {
    if (!syncAvailable || !sharing || !sync?.ownerKey) return undefined
    if (sync.doctorsSent === doctorsJson) return undefined
    const t = setTimeout(async () => {
      try {
        await rpc('set_family_doctors', { p_code: normCode(sync.code), p_owner_key: sync.ownerKey, p_doctors: JSON.parse(doctorsJson) })
        setSync((cur) => (cur ? { ...cur, doctorsSent: doctorsJson } : cur))
        pingRef.current?.()
      } catch { /* tried again on the next change or app open */ }
    }, 800)
    return () => clearTimeout(t)
  }, [sharing, sync?.code, sync?.ownerKey, sync?.doctorsSent, doctorsJson, setSync])

  /* ---------- Mom's phone: share her medications with family ---------- */
  const medsJson = JSON.stringify(meds || [])
  useEffect(() => {
    if (!syncAvailable || !sharing || !sync?.ownerKey || !meds) return undefined
    if (sync.medsSent === medsJson) return undefined
    const t = setTimeout(async () => {
      try {
        await rpc('set_family_meds', { p_code: normCode(sync.code), p_owner_key: sync.ownerKey, p_meds: JSON.parse(medsJson) })
        setSync((cur) => (cur ? { ...cur, medsSent: medsJson } : cur))
        pingRef.current?.()
      } catch { /* tried again on the next change or app open */ }
    }, 800)
    return () => clearTimeout(t)
  }, [sharing, sync?.code, sync?.ownerKey, sync?.medsSent, medsJson, setSync, !!meds])

  /* ---------- Mom's phone: share her Meals choices with family ---------- */
  const mealsJson = meals ? JSON.stringify(meals) : ''
  useEffect(() => {
    if (!syncAvailable || !sharing || !sync?.ownerKey || !mealsJson) return undefined
    if (sync.mealsSent === mealsJson) return undefined
    const t = setTimeout(async () => {
      try {
        await rpc('set_family_meals', { p_code: normCode(sync.code), p_owner_key: sync.ownerKey, p_meals: JSON.parse(mealsJson) })
        setSync((cur) => (cur ? { ...cur, mealsSent: mealsJson } : cur))
      } catch { /* tried again on the next change or app open (also until the database step is done) */ }
    }, 1500)
    return () => clearTimeout(t)
  }, [sharing, sync?.code, sync?.ownerKey, sync?.mealsSent, mealsJson, setSync])

  /* ---------- Mom's phone: Bible passages she shares with family ---------- */
  const versesJson = verses ? JSON.stringify(verses) : ''
  useEffect(() => {
    if (!syncAvailable || !sharing || !sync?.ownerKey || !verses) return undefined
    if (sync.versesSent === versesJson) return undefined
    const t = setTimeout(async () => {
      try {
        await rpc('set_family_verses', { p_code: normCode(sync.code), p_owner_key: sync.ownerKey, p_verses: JSON.parse(versesJson) })
        setSync((cur) => (cur ? { ...cur, versesSent: versesJson } : cur))
        pingRef.current?.()
      } catch { /* tried again on the next change or app open (also until the database step is done) */ }
    }, 800)
    return () => clearTimeout(t)
  }, [sharing, sync?.code, sync?.ownerKey, sync?.versesSent, versesJson, setSync, !!verses])

  /* ---------- Mom's phone: who follows, and their reactions ---------- */
  const [feed, setFeed] = useStoredState(`${keys.sync}.feed`, { followers: [], reactions: [] })
  const loadFeed = useCallback(async () => {
    const s = ref.current.sync
    if (!syncAvailable || kind !== 'own' || !s?.code || !s.ownerKey) return
    try {
      const data = await rpc('owner_feed', { p_code: normCode(s.code), p_owner_key: s.ownerKey })
      if (data) setFeed({ followers: data.followers || [], reactions: data.reactions || [] })
      if (data && Array.isArray(data.picks)) setPicks(data.picks)
    } catch { /* keep the last list */ }
  }, [kind, setFeed, setPicks])

  const reactions = useMemo(() => {
    const map = {}
    if (sharing) {
      for (const r of feed.reactions || []) (map[r.reading_id] ||= []).push({ name: r.name, emoji: r.emoji, at: r.at })
    }
    return map
  }, [sharing, feed])

  pingRef.current = useBroadcast(sharing || following ? sync.code : null, following ? refresh : sharing ? loadFeed : null)

  // Upload shortly after any change (new reading, deletion, name change)
  useEffect(() => {
    if (!sharing) return undefined
    const t = setTimeout(doPush, 800)
    return () => clearTimeout(t)
  }, [sharing, readings, name, sync?.deletes?.length, doPush])

  // Retry / refresh when the phone comes back online or the app is reopened, and every few minutes
  useEffect(() => {
    if (!sharing && !following) return undefined
    const run = () => (sharing ? (doPush(), loadFeed(), pullImports()) : refresh())
    const onVis = () => !document.hidden && run()
    window.addEventListener('online', run)
    document.addEventListener('visibilitychange', onVis)
    const id = setInterval(run, sharing ? 60000 : 300000)
    if (following) run()
    if (sharing) { pullImports(); loadFeed() }
    return () => {
      window.removeEventListener('online', run)
      document.removeEventListener('visibilitychange', onVis)
      clearInterval(id)
    }
  }, [sharing, following, doPush, refresh, loadFeed, pullImports])

  /* ---------- Actions ---------- */
  const enable = useCallback(async () => {
    const code = newFamilyCode()
    const ownerKey = newOwnerKey()
    setStatus({ state: 'syncing' })
    try {
      await rpc('create_family', { p_code: normCode(code), p_owner_key: ownerKey, p_name: ref.current.name || null })
      setSync({ code, ownerKey, pushed: [], deletes: [], name: null, lastSync: null }) // the upload effect sends everything
      return code
    } catch (e) {
      fail(e)
      throw e
    }
  }, [setSync]) // eslint-disable-line react-hooks/exhaustive-deps

  const rotate = useCallback(async () => {
    const s = ref.current.sync
    const code = newFamilyCode()
    await rpc('rotate_code', { p_code: normCode(s.code), p_owner_key: s.ownerKey, p_new_code: normCode(code) })
    setSync((cur) => ({ ...cur, code }))
    return code
  }, [setSync])

  const disable = useCallback(async () => {
    const s = ref.current.sync
    if (s?.code && s.ownerKey) {
      await rpc('delete_family', { p_code: normCode(s.code), p_owner_key: s.ownerKey })
    }
    setSync(null)
    setFeed({ followers: [], reactions: [] })
    setStatus({ state: 'off' })
  }, [setSync, setFeed])

  /** Call after saving ('new') or editing ('edit') a reading: re-uploads it and notifies family phones. */
  const noteChange = useCallback((id, change, extra) => {
    const s = ref.current.sync
    if (kind !== 'own' || !s?.code) return
    setSync((cur) => (cur ? {
      ...cur,
      pushed: change === 'edit' ? (cur.pushed || []).filter((x) => x !== id) : cur.pushed,
      // extra: { avg, prev } for a second reading (family get one alert with the average),
      // or { hold: false } to alert right away instead of waiting for a second reading.
      notify: [...(cur.notify || []).filter((n) => n.id !== id), { ...(extra || {}), id, kind: change }].slice(-10),
    } : cur))
  }, [kind, setSync])

  /**
   * She skipped the second reading: send the family alert for these readings now instead of
   * after the wait. If the alert hasn't gone to the server yet, mark it to go straight out.
   */
  const releaseAlerts = useCallback((ids) => {
    const s = ref.current.sync
    if (kind !== 'own' || !s?.code || !s.ownerKey || !ids?.length) return
    setSync((cur) => (cur ? { ...cur, notify: (cur.notify || []).map((n) => (ids.includes(n.id) ? { ...n, hold: false } : n)) } : cur))
    if (!supabase || !navigator.onLine) return
    try {
      supabase.functions.invoke('notify-family', { body: { action: 'release', code: normCode(s.code), ownerKey: s.ownerKey, ids: ids.slice(0, 5) } })
        .catch(() => {})
    } catch { /* the alert still goes out when the wait ends */ }
  }, [kind, setSync])

  /** She tapped "I took it" on a take-when-high medicine (Dec 16): tell family phones. Best effort. */
  const medTaken = useCallback((info) => {
    const s = ref.current.sync
    if (kind !== 'own' || !s?.code || !s.ownerKey || !supabase || !navigator.onLine || !info?.readingId) return
    try {
      supabase.functions.invoke('notify-family', { body: { action: 'took', code: normCode(s.code), ownerKey: s.ownerKey,
        readingId: String(info.readingId).slice(0, 64), med: String(info.med || '').slice(0, 120), at: info.at } }).catch(() => {})
    } catch { /* family still sees the reading itself */ }
  }, [kind])

  /** Once after the two-readings update: tell family phones how alerts work now. Resolves true when sent. */
  const announceTwoReadings = useCallback(async () => {
    const s = ref.current.sync
    if (kind !== 'own' || !s?.ownerKey || !supabase || !navigator.onLine) return false
    try {
      const { data, error } = await supabase.functions.invoke('notify-family', { body: { action: 'announce', ownerKey: s.ownerKey } })
      return !error && data?.ok === true
    } catch {
      return false
    }
  }, [kind])

  /** Family member: react to a reading with 'heart', 'better', 'meh', 'worried', or null to take it back. */
  const react = useCallback(async (readingId, emoji) => {
    const s = ref.current.sync
    if (kind !== 'follow' || !s?.code) return
    const followerId = s.followerId || newFollowerId()
    const prev = s.reactions?.[readingId] || null
    setSync((cur) => (cur ? { ...cur, followerId, reactions: { ...(cur.reactions || {}), [readingId]: emoji || undefined } } : cur))
    try {
      const code = normCode(s.code)
      if (!s.followerId) await rpc('register_follower', { p_code: code, p_follower_id: followerId, p_name: s.myName || myName() || 'Family member' })
      await rpc('react', { p_code: code, p_follower_id: followerId, p_reading_id: readingId, p_emoji: emoji || null })
      pingRef.current?.()
      if (emoji) {
        try {
          supabase.functions.invoke('notify-family', { body: { action: 'reacted', code, followerId, readingId, day: dayKey() } }).catch(() => {})
        } catch { /* optional */ }
      }
    } catch (e) {
      setSync((cur) => (cur ? { ...cur, reactions: { ...(cur.reactions || {}), [readingId]: prev || undefined } } : cur))
      throw e
    }
  }, [kind, setSync])

  /**
   * Family member: send their own note to her notification, with the reaction they already chose (Dec 23).
   * → 'sent' | 'off' (her notifications are off, or too many this hour) | 'old' (the server can't do notes yet) | 'failed'.
   * Never a false success: only 'sent' when the server says the note went out to at least one of her devices.
   */
  const sendNote = useCallback(async (readingId, note) => {
    const s = ref.current.sync
    if (kind !== 'follow' || !s?.code || !s.followerId || !supabase) return 'failed'
    try {
      const { data, error } = await supabase.functions.invoke('notify-family', {
        body: { action: 'reacted', code: normCode(s.code), followerId: s.followerId, readingId, note, day: dayKey() } })
      if (error || !data) return 'failed'
      if (data.note !== true) return 'old'
      return data.sent > 0 ? 'sent' : 'off'
    } catch {
      return 'failed'
    }
  }, [kind])

  /** Family member: her mobile number for "Text it to…", kept on this device only (never sent to the server). */
  const setTextTo = useCallback((number) => {
    setSync((cur) => (cur ? { ...cur, textTo: number || undefined } : cur))
  }, [setSync])

  /** Family member: star a recipe for her (it shows in her Favorites as "Suggested by …"), or take the star back. */
  const pickRecipe = useCallback(async (recipe, on) => {
    const s = ref.current.sync
    if (kind !== 'follow' || !s?.code || !recipe?.id) return
    const followerId = s.followerId || newFollowerId()
    if (!s.followerId) setSync((cur) => (cur ? { ...cur, followerId } : cur))
    const name = s.myName || myName() || 'Family member'
    const mine = (p) => p.recipe_id === recipe.id && p.follower_id === followerId
    let before
    setPicks((cur) => { before = cur; const rest = (cur || []).filter((p) => !mine(p)); return on ? [{ recipe_id: recipe.id, follower_id: followerId, name, recipe, at: new Date().toISOString() }, ...rest] : rest })
    try {
      const code = normCode(s.code)
      if (!s.followerId) await rpc('register_follower', { p_code: code, p_follower_id: followerId, p_name: name })
      await rpc('pick_recipe', { p_code: code, p_follower_id: followerId, p_recipe_id: recipe.id, p_recipe: on ? recipe : null, p_on: !!on })
      pingRef.current?.()
    } catch (e) {
      if (before) setPicks(before)
      throw e
    }
  }, [kind, setSync, setPicks])

  /** Her phone: take a family-suggested recipe out of her Favorites. */
  const dropPick = useCallback(async (recipeId) => {
    const s = ref.current.sync
    if (kind !== 'own' || !s?.code || !s.ownerKey) return
    setPicks((cur) => (cur || []).filter((p) => p.recipe_id !== recipeId))
    try {
      await rpc('owner_drop_pick', { p_code: normCode(s.code), p_owner_key: s.ownerKey, p_recipe_id: recipeId })
      pingRef.current?.()
    } catch { /* comes back on the next refresh; she can try again */ }
  }, [kind, setPicks])

  /** Call before removing a reading so the deletion reaches family phones too. */
  const noteDelete = useCallback((r) => {
    const s = ref.current.sync
    if (kind !== 'own' || !s?.code || !(s.pushed || []).includes(r.id)) return
    setSync((cur) => ({ ...cur, deletes: [...(cur.deletes || []).filter((d) => d.id !== r.id), r] }))
  }, [kind, setSync])

  return {
    available: syncAvailable,
    sync,
    sharing,
    following,
    status: sharing || following ? status : { state: 'off' },
    pending,
    enable,
    rotate,
    disable,
    refresh: following ? refresh : doPush,
    noteDelete,
    noteChange,
    releaseAlerts,
    medTaken,
    announceTwoReadings,
    followers: sharing ? feed.followers || [] : [],
    reactions,
    myReactions: following ? sync.reactions || {} : {},
    react,
    sendNote,
    textTo: following ? sync.textTo || '' : '',
    setTextTo,
    picks: sharing || following ? picks || [] : [],
    myFollowerId: following ? sync.followerId || '' : '',
    pickRecipe,
    dropPick,
    loadFeed,
    pullImports,
    /** For the iPhone Shortcut: where to send cuff readings. Holds the owner key, so keep it private. */
    /** For the pill bottle scanner on her own profile: the family keys if sharing is on, else this phone's scan key. */
    scanCreds: !syncAvailable || kind !== 'own' ? null
      : sharing && sync.ownerKey ? { code: normCode(sync.code), ownerKey: sync.ownerKey } : { deviceKey: scanKey() },
    cuffLink: sharing && sync.ownerKey && supabaseUrl ? `${supabaseUrl}/functions/v1/notify-family?cuff=${sync.ownerKey}` : '',
  }
}

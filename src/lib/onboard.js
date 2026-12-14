import { isIOS, isStandalone } from './reminders.js'

/**
 * First-open interview and Home Screen gate (Lee, Dec 14; plan in claude/onboarding-interview-plan.md).
 *  - Opened in a phone's browser: the Home Screen screen shows every time (Skip for now = this visit only).
 *  - Opened from the Home Screen icon: never shown. New diaries get the questions once.
 *  - Computers never see it: a desktop browser has no Home Screen.
 */
const UA = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent || '')

/** Phones and tablets (iPadOS reports itself as a Mac with touch). */
export const isPhoneOrTablet = () => /iphone|ipod|ipad|android|mobile/i.test(UA()) || isIOS()

/** Browsers built into other apps (Facebook, Messenger, Instagram, TikTok, Snapchat, Line, Android web views):
 *  they can't add to the Home Screen, so the person first has to open the page in Safari or Chrome. */
export const inAppBrowser = () => {
  const ua = UA()
  if (/FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|Snapchat|TikTok|musical_ly|Twitter|LinkedInApp|GSA\//i.test(ua)) return true
  return /Android/i.test(ua) && /; wv\)/i.test(ua)
}

export const homeScreenKind = () => (isIOS() ? 'ios' : 'android')

const SKIP_KEY = 'bpdiary.gate.skipped' // sessionStorage: "Skip for now" lasts until the app is closed
export const gateSkipped = () => { try { return sessionStorage.getItem(SKIP_KEY) === '1' } catch { return false } }
export const skipGate = () => { try { sessionStorage.setItem(SKIP_KEY, '1') } catch { /* private mode */ } }

/** Show the Home Screen screen? (?gate=show forces it for testing on a computer.) */
export const needsHomeScreen = () => {
  const force = typeof location !== 'undefined' && new URLSearchParams(location.search).get('gate') === 'show'
  if (force) return !gateSkipped()
  return isPhoneOrTablet() && !isStandalone() && !gateSkipped()
}

/** The two overview videos (public/guide), with where each part starts, in seconds. */
export const VIDEOS = {
  own: {
    src: './guide/overview-own.mp4', poster: './guide/poster-own.jpg', title: 'For checking your own blood pressure', length: 'about 6 minutes',
    parts: [['Start', 0], ['Home Screen', 39.6], ['Take a reading', 65.9], ['History', 84.1], ['Weekly report', 117.4], ['Doctors & medicines', 124.4],
      ['Scan a pill bottle', 147.2], ['Share your report', 197.5], ['Meals', 241.8], ['Family sharing', 260], ['Very high reading', 272.6]],
  },
  family: {
    src: './guide/overview-family.mp4', poster: './guide/poster-family.jpg', title: 'For family following a loved one', length: 'about 4 minutes',
    parts: [['Start', 0], ['Home Screen', 40.4], ['Follow with a code', 66.8], ['Notifications', 76.5], ['Her readings', 84.2], ['History', 91],
      ['Weekly report', 116.7], ['Her doctors', 123.4], ['Her report', 143.5], ['Meals', 158.7], ['If notifications stop', 167.2], ['Very high reading', 176.7]],
  },
}

/** The questions for a new diary, in order. */
export const STEPS = ['name', 'goal', 'rest', 'reminders', 'doctors', 'meds', 'family', 'notify', 'look']
export const STEP_LABELS = {
  name: 'Your name', goal: 'Your blood pressure goal', rest: 'How you rest before a reading', reminders: 'Reminder times',
  doctors: 'Your doctors', meds: 'Your medicines', family: 'Family sharing', notify: 'Notifications', look: 'How the app looks',
}

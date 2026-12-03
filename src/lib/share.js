/** Copies text, with a fallback for older phones. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    ta.remove()
    return ok
  }
}

/** The public app address only. Never includes any readings. */
export const appUrl = () => location.origin + location.pathname

/**
 * Shares ONLY the public link and a friendly invite.
 * Returns 'shared' | 'copied' | 'cancelled' | 'failed'.
 */
export async function shareApp() {
  const url = appUrl()
  const payload = {
    title: 'My BP Diary',
    text: 'I use this simple app to keep track of my blood pressure. It’s free and private: your readings stay on your own phone. Give it a try!',
    url,
  }
  if (navigator.share) {
    try {
      await navigator.share(payload)
      return 'shared'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled'
    }
  }
  return (await copyText(url)) ? 'copied' : 'failed'
}

/** Saves a Blob as a file on the phone. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

const isTouchPhone = () =>
  /iphone|ipad|ipod|android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isStandaloneApp = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

/**
 * Hands a finished PDF to the phone.
 * - Phones: the share sheet (Save to Files, Messages, Mail, MyChart...). Home Screen apps on iPhone
 *   ignore ordinary downloads, which is why the old button seemed to do nothing.
 * - Computers: a normal download.
 * Returns 'shared' | 'cancelled' | 'opened' | 'downloaded'.
 * Throws an Error with name 'NotAllowedError' if the phone wants a fresh tap before sharing.
 */
export async function deliverPdf(file) {
  if (isTouchPhone() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Blood pressure report' })
      return 'shared'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled'
      if (e?.name === 'NotAllowedError') throw e
      // anything else: fall through to opening it
    }
  }
  if (isTouchPhone() && isStandaloneApp()) {
    // Open the PDF in the phone's viewer, which has its own Share / Save buttons
    const url = URL.createObjectURL(file)
    const w = window.open(url, '_blank')
    if (!w) location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 120000)
    return 'opened'
  }
  downloadBlob(file, file.name)
  return 'downloaded'
}

/**
 * Sends the family code with simple joining steps (share sheet, or copy as a fallback).
 * Must be called straight from a tap so the phone allows the share sheet.
 */
export async function shareFamilyCode({ code, name, toast }) {
  const app = appUrl()
  const text =
    `${name ? `${name} invited you` : 'You’re invited'} to follow their blood pressure diary in My BP Diary.\n\n` +
    `Family code: ${code}\n\n` +
    `How to join:\n` +
    `1. Open ${app} (on iPhone use Safari) and add it to your Home Screen.\n` +
    `2. Open it from the Home Screen and tap your name at the top.\n` +
    `3. Tap “Follow with a family code”, paste the code, and tap Follow.\n` +
    `4. Tap “Turn on notifications” to hear about each new reading.\n\n` +
    `Full step-by-step guide: ${new URL('family-guide.html', app).href}\n\n` +
    `Please keep this code private.`
  if (navigator.share) {
    try {
      await navigator.share({ title: 'My BP Diary family code', text })
      return
    } catch (e) {
      if (e?.name === 'AbortError') return
    }
  }
  toast((await copyText(text)) ? 'Code copied. Paste it into a message.' : code)
}

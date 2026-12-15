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
    text: 'I use this simple app to keep track of my blood pressure. It’s free and private: your readings stay on your own device. Give it a try!',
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

export const isTouchPhone = () =>
  /iphone|ipad|ipod|android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandaloneApp = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

/**
 * Hands a finished PDF to the phone.
 * - Phones: the share sheet (Save to Files, Messages, Mail, MyChart...). Home Screen apps on iPhone
 *   ignore ordinary downloads, which is why the old button seemed to do nothing.
 * - Computers: a normal download.
 * Returns 'shared' | 'cancelled' | 'opened' | 'downloaded'.
 * Throws an Error with name 'NotAllowedError' if the phone wants a fresh tap before sharing.
 */
export async function deliverPdf(file, { title = 'Blood pressure report', openOnComputer = false } = {}) {
  if (isTouchPhone() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title })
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
  if (openOnComputer) {
    // A recipe to print (Dec 14): open it in the browser's PDF viewer, which has Print. Blocked pop-up: download it.
    const url = URL.createObjectURL(file)
    const w = window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 120000)
    if (w) return 'opened'
  }
  downloadBlob(file, file.name)
  return 'downloaded'
}

/** First message: the invite and joining steps. The code itself follows in a second message. */
export function familyInviteText(name) {
  const app = appUrl()
  return (
    `📩 Your family code is coming in a separate message right after this one.\n\n` +
    `${name ? `${name} invited you` : 'You’re invited'} to follow their blood pressure diary in My BP Diary.\n\n` +
    `How to join:\n` +
    `1. Open ${app} (on iPhone use Safari) and add it to your Home Screen.\n` +
    `2. Open it from the Home Screen and tap your name at the top.\n` +
    `3. Tap “Follow with a family code”, paste the code from the next message, and tap Follow.\n` +
    `4. Tap “Turn on notifications” to hear about each new reading.\n\n` +
    `Step-by-step guide with pictures: ${new URL('family-guide.html', app).href}`
  )
}

/** Second message: only the code, so it's easy to press, hold and copy. */
export const familyCodeText = (code) => code

/**
 * Opens the phone's share sheet with `text`.
 * Returns 'shared', 'cancelled', 'blocked' (the phone wants a fresh tap first),
 * 'copied' (no share sheet on this device: copied instead) or 'failed'.
 */
export async function shareText(title, text, { copyFallback = true } = {}) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text })
      return 'shared'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled'
      if (e?.name === 'NotAllowedError') return 'blocked'
    }
  }
  if (!copyFallback) return 'failed'
  return (await copyText(text)) ? 'copied' : 'failed'
}

/**
 * Sends the family invite, then the code as a second message, automatically.
 * Call straight from a tap. Resolves 'done', or 'needs-tap' when the phone
 * wouldn't open a second share sheet on its own (then show one "Send the code" button).
 */
export async function sendFamilyInvite({ code, name, toast }) {
  const first = await shareText('My BP Diary invite', familyInviteText(name))
  if (first === 'cancelled') return 'cancelled'
  if (first === 'failed' || first === 'blocked') {
    toast('Couldn’t open sharing. Please try again.')
    return 'cancelled'
  }
  if (first === 'copied') {
    toast('Invite copied. Paste it into a message, then send the code next.')
    return 'needs-tap'
  }
  const second = await shareText('My BP Diary family code', familyCodeText(code), { copyFallback: false })
  if (second === 'shared') {
    toast('Invite and code sent')
    return 'done'
  }
  return 'needs-tap'
}

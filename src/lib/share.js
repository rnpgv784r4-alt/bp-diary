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

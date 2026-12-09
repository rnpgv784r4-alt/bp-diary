import { TRANSLATION, VERSES, nkjvLink } from '../data/verses.js'

const plain = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

/** A verse from the app (with its text), or any passage she typed ("Psalm 91"), ready to share. */
export function passage(ref) {
  const r = plain(ref, 40)
  const known = VERSES.find((v) => v.ref.toLowerCase() === r.toLowerCase())
  return known ? { ref: known.ref, text: known.text } : { ref: r, text: '' }
}

export function shareText(v, who = '') {
  const from = who ? `\n\nShared by ${who} from BP Diary` : ''
  return v.text
    ? `“${v.text}”\n— ${v.ref} (${TRANSLATION})\n\nRead it: ${nkjvLink(v.ref)}${from}`
    : `${v.ref}\n\nRead it: ${nkjvLink(v.ref)}${from}`
}

/** Opens the phone's share sheet (Messages, email…); if there is none, copies it for a text message. */
export async function sharePassage(v, toast, who = '') {
  const text = shareText(v, who)
  try {
    if (navigator.share) {
      await navigator.share({ title: v.ref, text })
      return
    }
  } catch (e) {
    if (e?.name === 'AbortError') return
  }
  try {
    await navigator.clipboard.writeText(text)
    toast('Copied. Paste it into a text message.')
  } catch {
    toast('Couldn’t share it. Please try again.')
  }
}

/** The list she sends to family: newest first, at most 30, short fields only. */
export function cleanShared(list) {
  return (Array.isArray(list) ? list : [])
    .map((x) => ({ ref: plain(x?.ref, 40), text: plain(x?.text, 400), at: plain(x?.at, 30) }))
    .filter((x) => x.ref)
    .slice(0, 30)
}

export const sharedOf = (settings) => cleanShared(settings?.sharedVerses)
export const isShared = (settings, ref) => sharedOf(settings).some((x) => x.ref === ref)
export function toggleShared(settings, v) {
  const list = sharedOf(settings)
  return list.some((x) => x.ref === v.ref)
    ? list.filter((x) => x.ref !== v.ref)
    : cleanShared([{ ref: v.ref, text: v.text || '', at: new Date().toISOString() }, ...list])
}

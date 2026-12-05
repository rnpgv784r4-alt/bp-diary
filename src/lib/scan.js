import { supabase } from './supabase.js'

/** Shrink a camera photo to a JPEG the server can read quickly (longest side 1600px). */
export async function photoToJpeg(file, maxSide = 1600) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('unreadable photo'))
      el.src = url
    })
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale))
    const h = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d').drawImage(img, 0, 0, w, h)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    return { dataUrl, base64: dataUrl.slice(dataUrl.indexOf(',') + 1) }
  } finally {
    URL.revokeObjectURL(url)
  }
}

const MESSAGES = {
  not_configured: 'The label reader isn’t set up yet. You can type the medicine in instead.',
  limit: 'That’s a lot of scans today. Please type this one in, or try again tomorrow.',
  not_allowed: 'Scanning needs family sharing turned on (Me tab). You can type the medicine in instead.',
  offline: 'Couldn’t reach the label reader. Check your internet connection and try again.',
  failed: 'The label reader had a problem. Try again, or type the medicine in.',
}

/**
 * Sends the photo to the label reader. Resolves to { fields, unreadable, isLabel }
 * or throws an Error whose message is ready to show.
 */
export async function readLabel({ code, ownerKey, base64 }) {
  if (!supabase || !code || !ownerKey) throw new Error(MESSAGES.not_allowed)
  let res
  try {
    res = await supabase.functions.invoke('notify-family', { body: { action: 'scan', code, ownerKey, image: base64 } })
  } catch {
    throw new Error(MESSAGES.offline)
  }
  const { data, error } = res
  if (error) {
    let kind = 'failed'
    try {
      const body = await error.context?.json?.()
      if (body?.error && MESSAGES[body.error]) kind = body.error
    } catch { /* keep the general message */ }
    if (!error.context && /fetch|network/i.test(String(error.message))) kind = 'offline'
    throw new Error(MESSAGES[kind])
  }
  if (!data?.ok) throw new Error(MESSAGES[data?.error] || MESSAGES.failed)
  return { fields: data.fields || {}, unreadable: data.unreadable || [], isLabel: data.isLabel !== false }
}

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

/** Box suggested over the top of the label, where the patient's name usually is (fractions of the photo). */
// The first box starts in the middle, about the size of a name line; she moves and sizes it.
export const SUGGESTED_BOX = { x: 0.2, y: 0.4, w: 0.6, h: 0.12 }

/**
 * Burns solid black boxes into the photo's pixels and re-encodes it, so covered text
 * can't be recovered from what is sent. Boxes are fractions of the photo: { x, y, w, h }.
 */
export async function coverPhoto(dataUrl, boxes = [], strokes = []) {
  const img = await new Promise((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('unreadable photo'))
    el.src = dataUrl
  })
  const w = img.naturalWidth
  const h = img.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, w, h)
  ctx.fillStyle = '#000'
  for (const b of boxes) {
    // Round outward so no sliver of covered text survives at the edges.
    const x0 = Math.max(0, Math.floor(b.x * w) - 2)
    const y0 = Math.max(0, Math.floor(b.y * h) - 2)
    const x1 = Math.min(w, Math.ceil((b.x + b.w) * w) + 2)
    const y1 = Math.min(h, Math.ceil((b.y + b.h) * h) + 2)
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
  }
  // Marker lines: { w (fraction of the width), pts: [{ x, y }] }, drawn a little wider than shown.
  ctx.strokeStyle = '#000'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const st of strokes) {
    if (!st?.pts?.length) continue
    ctx.lineWidth = st.w * w + 4
    ctx.beginPath()
    st.pts.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)))
    if (st.pts.length === 1) ctx.lineTo(st.pts[0].x * w + 0.01, st.pts[0].y * h)
    ctx.stroke()
  }
  const out = canvas.toDataURL('image/jpeg', 0.85)
  return { dataUrl: out, base64: out.slice(out.indexOf(',') + 1) }
}

const MESSAGES = {
  not_configured: 'The label reader isn’t set up yet. You can type the medicine in instead.',
  limit: 'That’s a lot of scans today. Please type this one in, or try again tomorrow.',
  not_allowed: 'The label reader couldn’t check this device. Try again, or type the medicine in.',
  busy: 'The label reader is very busy today. Please type this one in, or try again tomorrow.',
  offline: 'Couldn’t reach the label reader. Check your internet connection and try again.',
  failed: 'The label reader had a problem. Try again, or type the medicine in.',
}

/**
 * Sends the photo to the label reader. Resolves to { fields, unreadable, isLabel }
 * or throws an Error whose message is ready to show.
 */
export async function readLabel({ code, ownerKey, deviceKey, base64 }) {
  const who = code && ownerKey ? { code, ownerKey } : deviceKey ? { deviceKey } : null
  if (!supabase || !who) throw new Error(MESSAGES.not_allowed)
  let res
  try {
    res = await supabase.functions.invoke('notify-family', { body: { action: 'scan', ...who, image: base64 } })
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

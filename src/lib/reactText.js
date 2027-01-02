/**
 * A family member's reaction, as words (Lee, Dec 23, 2026): the "Text it to Mom" message, the note they can add,
 * and a friendly tip for the day that depends on how high or low the reading is.
 * The server keeps the same tips and note rules for her notification (notify-family: tipFor / cleanNote;
 * tests/reacttext.test.mjs keeps both equal).
 *
 * The tips are general, everyday habits (walking, salt, rest, logging). Nothing about medicine, and no tip at all
 * for a very high reading: there the message says to call, because the crisis steps come first.
 */
export const NOTE_MAX = 140

export const REACT_TIPS = {
  normal: [
    'Right where we want it. Keep doing what you’re doing.',
    'A short walk or bike ride today helps keep it there.',
    'Taking it at the same times each day keeps the picture clear.',
  ],
  elevated: [
    'A 10-minute walk or an easy bike ride today can help.',
    'Go easy on salty foods today.',
    'Sit and rest quietly for a few minutes before the next reading.',
  ],
  stage1: [
    'One reading is just a snapshot. Keep logging morning and evening.',
    'Go easy on salty foods today.',
    'A 10-minute walk or an easy bike ride today can help.',
    'A few minutes of slow, easy breathing can help you relax.',
  ],
  stage2: [
    'Take it easy today and go light on salt.',
    'Rest quietly for a while, then take another reading later today.',
    'Skip the cheat meal today and keep meals light on salt.',
  ],
  low: ['Sit down, have a small salty snack with water, and stand up slowly.'],
}

/** Which tip list fits a reading: 'crisis' (no tips), 'low', 'stage2', 'stage1', 'elevated' or 'normal'. */
export function tipLevel(sys, dia) {
  if (!Number.isFinite(sys) || !Number.isFinite(dia)) return null
  if (sys > 180 || dia > 120) return 'crisis'
  if (sys < 90 || dia < 60) return 'low'
  if (sys >= 140 || dia >= 90) return 'stage2'
  if (sys >= 130 || dia >= 80) return 'stage1'
  if (sys >= 120) return 'elevated'
  return 'normal'
}

/** The tip for a reading on a day ('YYYY-MM-DD'): the same tip all day, a different one tomorrow. Null when very high. */
export function tipFor(sys, dia, day) {
  const list = REACT_TIPS[tipLevel(sys, dia)]
  if (!list) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''))
  const n = m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : 0
  return list[((n % list.length) + list.length) % list.length]
}

/** A typed note, made safe to send: one line, no control characters or angle brackets, at most NOTE_MAX letters. */
export function cleanNote(text) {
  if (typeof text !== 'string') return ''
  return text.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX)
}

/** The line that says what the attached painting is (Lee, Jan 2: "mentioned as a reward pic in the text"). */
export const REWARD_LINE = 'Good reading reward pic.'

/**
 * The words that open Messages: the reaction, then the note, then the tip. The sender can still change them there.
 * `reward` = a reward painting goes with this text, so the last line says what the picture is.
 */
export function reactionText({ emoji, reading, note = '', tip = true, day, reward = false }) {
  const r = reading || {}
  const session = r.session === 'evening' ? 'evening' : 'morning'
  const nums = `${r.sys}/${r.dia}`
  const veryHigh = tipLevel(r.sys, r.dia) === 'crisis'
  const call = veryHigh ? ' That is very high. Please call me now.' : ''
  const first = emoji === 'worried' ? `😳 I’m worried about your ${session} reading (${nums}).${call || ' Please call me when you can.'}`
    : emoji === 'meh' ? `🧐 Your ${session} reading (${nums}) could be better.${call}`
    : emoji === 'better' ? `🤠 Looking better! Your ${session} reading was ${nums}.${call}`
    : `❤️ Looks good! Your ${session} reading was ${nums}.${call}`
  const words = cleanNote(note)
  const t = tip ? tipFor(r.sys, r.dia, day) : null
  return [first, words, t ? `Tip for today: ${t}` : '', reward ? REWARD_LINE : ''].filter(Boolean).join('\n')
}

/** A mobile number as the Messages link wants it: digits and a leading plus only. */
export const cleanNumber = (text) => String(text || '').replace(/(?!^\+)[^0-9]/g, '').slice(0, 16)

/** Opens Messages with the words filled in. With no number, the sender picks the person in Messages. */
export function smsHref(number, body, ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  const apple = /iPhone|iPad|iPod|Macintosh/.test(ua)
  return `sms:${cleanNumber(number)}${apple ? '&' : '?'}body=${encodeURIComponent(body)}`
}

import { useState } from 'react'
import { NOTE_MAX, cleanNote, cleanNumber, reactionText, smsHref, tipFor, tipLevel } from '../lib/reactText.js'
import { dayKey } from '../lib/dates.js'
import { btnPrimary, btnSecondary, field } from './ui.js'

export const EMOJI = { heart: '❤️', better: '🤠', meh: '🧐', worried: '😳' }
const LABEL = { heart: 'Looks good', better: 'Looking better!', meh: 'Could be better', worried: 'Worried' }
const ORDER = ['heart', 'better', 'meh', 'worried']
const ON = {
  heart: 'border-[#b3123a] bg-[#ffe1e8] text-[#7a0c27]',
  better: 'border-[#2f7d4f] bg-[#dff3e4] text-[#1d5232]',
  meh: 'border-[#3f5f8a] bg-[#e2ebf7] text-[#21365a]',
  worried: 'border-[#a35a00] bg-[#ffe9c2] text-[#5c3300]',
}
const CHIP = {
  heart: 'border-[#b3123a]/30 bg-[#ffe1e8] text-[#7a0c27]',
  better: 'border-[#2f7d4f]/35 bg-[#dff3e4] text-[#1d5232]',
  meh: 'border-[#3f5f8a]/35 bg-[#e2ebf7] text-[#21365a]',
  worried: 'border-[#a35a00]/40 bg-[#ffe9c2] text-[#5c3300]',
}
const SAYS = { heart: 'loved this', better: 'says it’s looking better', meh: 'thinks it could be better', worried: 'is worried' }

/**
 * Family member's buttons for one reading: ❤️ Looks good / 🤠 Looking better! / 🧐 Could be better / 😳 Worried.
 * Tap the chosen one again to take it back.
 */
export function ReactionBar({ reading, who, mine, onReact, toast, compact = false, more = null }) {
  const [busy, setBusy] = useState(false)
  async function pick(emoji) {
    const next = mine === emoji ? null : emoji
    setBusy(true)
    try {
      await onReact(reading.id, next)
      toast(next ? `${EMOJI[next]} Sent to ${who || 'them'}` : 'Reaction removed')
    } catch {
      toast('Couldn’t send that. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={compact ? '' : 'rounded-3xl bg-card p-4 elev'}>
      <p className="m-0 mb-2 text-lg font-bold">
        {mine ? `You reacted ${EMOJI[mine]}` : `React to ${who ? `${who}’s` : 'this'} reading`}
      </p>
      <div className="flex flex-wrap gap-3" role="group" aria-label="Reaction">
        {ORDER.map((e) => {
          const on = mine === e
          return (
            <button key={e} type="button" disabled={busy} aria-pressed={on} onClick={() => pick(e)}
              className={`flex min-h-14 min-w-[min(9rem,100%)] flex-1 items-center justify-center gap-2 rounded-2xl border-2 px-4 text-xl font-bold transition active:scale-[.97] disabled:opacity-60 ${
                on ? ON[e] : 'border-line bg-paper text-ink'
              }`}>
              <span aria-hidden="true" className="text-2xl">{EMOJI[e]}</span> {LABEL[e]}
            </button>
          )
        })}
      </div>
      {mine && more && <ReactionMore reading={reading} who={who} mine={mine} more={more} toast={toast} />}
    </div>
  )
}

/**
 * After a family member reacts (Lee, Dec 23): add their own note, see the tip for the day, then send the note to
 * her notification or open Messages with the words filled in ("Text it to Mom"). They can still change the words
 * in Messages; nothing is sent until they tap Send there. Her number stays on this device.
 */
function ReactionMore({ reading, who, mine, more, toast }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [number, setNumber] = useState(more.textTo || '')
  const her = who || 'them'
  const hers = who ? `${who}’s` : 'their'
  const day = dayKey()
  const veryHigh = tipLevel(reading.sys, reading.dia) === 'crisis'
  const tip = tipFor(reading.sys, reading.dia, day)
  const words = cleanNote(note)
  const id = `react-${reading.id}`
  async function send() {
    if (!words || busy) return
    setBusy(true)
    const res = await more.sendNote(reading.id, words)
    setBusy(false)
    toast(res === 'sent' ? `Note sent to ${hers} notifications`
      : res === 'off' ? `${who || 'Their'} notifications didn’t take it. Use “Text it to ${her}” instead.`
      : res === 'old' ? `Notes aren’t ready on the server yet. Use “Text it to ${her}” instead.`
      : 'Couldn’t send that. Check your connection and try again.')
  }
  return (
    <div className="mt-4 border-t border-line pt-4">
      <label htmlFor={`${id}-note`} className="block text-lg font-bold">Add a note for {her} (optional)</label>
      <textarea id={`${id}-note`} rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)}
        placeholder="Your own words" className={`${field} mt-2 min-h-20 py-3`} />
      <p className="m-0 mt-2 text-lg text-ink-soft">
        {veryHigh
          ? `This reading is very high, so there is no tip. Please call ${her}.`
          : tip ? <><b className="text-ink">Tip for today:</b> {tip}</> : null}
      </p>
      <a href={smsHref(number, reactionText({ emoji: mine, reading, note: words, day }))}
        className={`${btnPrimary} mt-3 w-full no-underline`}>
        Text it to {her}
      </a>
      <button type="button" onClick={send} disabled={!words || busy} className={`${btnSecondary} mt-3 w-full disabled:opacity-50`}>
        {busy ? 'Sending…' : `Send my note to ${hers} notifications`}
      </button>
      <label htmlFor={`${id}-num`} className="mt-4 block text-lg font-bold">{who ? `${who}’s` : 'Their'} mobile number</label>
      <input id={`${id}-num`} type="tel" inputMode="tel" autoComplete="off" value={number}
        onChange={(e) => { const n = cleanNumber(e.target.value); setNumber(n); more.setTextTo(n) }}
        placeholder="Mobile number" className={`${field} mt-2`} />
      <p className="m-0 mt-2 text-base text-ink-soft">
        Saved on this device only. Leave it empty to pick the person in Messages. You can change the words there before you send.
      </p>
    </div>
  )
}

/** Diary owner: who reacted to a reading, e.g. "❤️ Levi  🤠 Ann". */
export function ReactionChips({ list, className = '' }) {
  if (!list?.length) return null
  return (
    <span className={`flex flex-wrap gap-2 ${className}`}>
      {list.map((r, i) => (
        <span key={`${r.name}-${i}`}
          className={`inline-flex max-w-full items-center gap-1 rounded-full border-2 px-3 py-0.5 text-lg font-bold ${
            CHIP[r.emoji] || CHIP.heart
          }`}>
          <span aria-hidden="true">{EMOJI[r.emoji]}</span>
          <span className="min-w-0 truncate">{r.name || 'Family member'}</span>
          <span className="sr-only">{SAYS[r.emoji] || SAYS.heart}</span>
        </span>
      ))}
    </span>
  )
}

import { useState } from 'react'

export const EMOJI = { heart: '❤️', worried: '😳' }
const LABEL = { heart: 'Looks good', worried: 'Worried' }

/**
 * Family member's buttons for one reading: ❤️ Looks good / 😳 Worried.
 * Tap the chosen one again to take it back.
 */
export function ReactionBar({ reading, who, mine, onReact, toast, compact = false }) {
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
        {['heart', 'worried'].map((e) => {
          const on = mine === e
          return (
            <button key={e} type="button" disabled={busy} aria-pressed={on} onClick={() => pick(e)}
              className={`flex min-h-14 min-w-[min(9rem,100%)] flex-1 items-center justify-center gap-2 rounded-2xl border-2 px-4 text-xl font-bold transition active:scale-[.97] disabled:opacity-60 ${
                on
                  ? e === 'heart' ? 'border-[#b3123a] bg-[#ffe1e8] text-[#7a0c27]' : 'border-[#a35a00] bg-[#ffe9c2] text-[#5c3300]'
                  : 'border-line bg-paper text-ink'
              }`}>
              <span aria-hidden="true" className="text-2xl">{EMOJI[e]}</span> {LABEL[e]}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Diary owner: who reacted to a reading, e.g. "❤️ Levi  😳 Ann". */
export function ReactionChips({ list, className = '' }) {
  if (!list?.length) return null
  return (
    <span className={`flex flex-wrap gap-2 ${className}`}>
      {list.map((r, i) => (
        <span key={`${r.name}-${i}`}
          className={`inline-flex max-w-full items-center gap-1 rounded-full border-2 px-3 py-0.5 text-lg font-bold ${
            r.emoji === 'worried' ? 'border-[#a35a00]/40 bg-[#ffe9c2] text-[#5c3300]' : 'border-[#b3123a]/30 bg-[#ffe1e8] text-[#7a0c27]'
          }`}>
          <span aria-hidden="true">{EMOJI[r.emoji]}</span>
          <span className="min-w-0 truncate">{r.name || 'Family member'}</span>
          <span className="sr-only">{r.emoji === 'worried' ? 'is worried' : 'loved this'}</span>
        </span>
      ))}
    </span>
  )
}

import { useEffect, useRef, useState } from 'react'
import { fetchFamily, fmtCode, isCodeShape } from '../lib/sync.js'
import { btnPrimary, btnSecondary, field } from './ui.js'

/** Form in "Who's checking?": type a family code to follow someone's diary (view only). */
export default function FollowFamily({ onFollowed, onCancel }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  useEffect(() => { inputRef.current?.focus() }, [])

  async function submit(e) {
    e.preventDefault()
    if (!isCodeShape(code)) {
      setError('Family codes have 12 letters and numbers, like K7QM-2XPA-9FWD.')
      inputRef.current?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      const fam = await fetchFamily(code)
      onFollowed({ code: fmtCode(code), ...fam })
    } catch (err) {
      setError(err.kind === 'offline' ? 'You’re offline. Connect to the internet and try again.'
        : err.kind === 'invalid' ? err.message : 'Something went wrong. Please try again in a minute.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="follow-code" className="mb-1 block text-xl font-extrabold">Family code</label>
      <span id="follow-hint" className="mb-2 block text-base text-ink-soft">Ask your family member to share their code from Me → Family sharing.</span>
      <input
        id="follow-code"
        ref={inputRef}
        className={`${field} mb-3 text-center text-2xl font-extrabold uppercase tracking-wider`}
        value={code}
        onChange={(e) => { setCode(fmtCode(e.target.value).slice(0, 14)); setError('') }}
        placeholder="XXXX-XXXX-XXXX"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-describedby={error ? 'follow-hint follow-error' : 'follow-hint'}
        aria-invalid={error ? 'true' : undefined}
      />
      {error && <p id="follow-error" role="alert" className="mb-3 rounded-2xl bg-s2-bg p-3 font-bold text-s2-ink">{error}</p>}
      <div className="space-y-3">
        <button type="submit" className={btnPrimary} disabled={busy}>{busy ? 'Checking…' : 'Follow'}</button>
        <button type="button" className={btnSecondary} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

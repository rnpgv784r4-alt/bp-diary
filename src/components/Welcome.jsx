import { useEffect, useRef, useState } from 'react'
import { btnPrimary } from './ui.js'

/**
 * First-run screen: asks what name she'd like to be called,
 * so the app can greet her by name from then on.
 */
export default function Welcome({ onDone }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 400)
    return () => clearTimeout(t)
  }, [])

  function submit(e) {
    e.preventDefault()
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 30)
    if (!clean) {
      setError('Please type the name you’d like us to use.')
      inputRef.current?.focus()
      return
    }
    onDone(clean)
  }

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-paper pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <main className="mx-auto flex min-h-full max-w-xl flex-col justify-center px-5 py-8 animate-reveal motion-reduce:animate-none">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex size-24 items-center justify-center rounded-3xl bg-card border border-line text-5xl elev" aria-hidden="true">
            ❤️
          </div>
          <h1 className="mb-2 text-3xl font-extrabold text-ink">Welcome to My BP Diary</h1>
          <p className="text-lg text-ink-soft">A simple way to keep track of your blood pressure, morning and evening.</p>
        </div>

        <form onSubmit={submit} noValidate className="rounded-3xl border-2 border-line bg-card p-5">
          <label htmlFor="welcome-name" className="mb-1 block text-xl font-extrabold">
            What name would you like us to call you?
          </label>
          <span id="welcome-hint" className="mb-3 block text-base text-ink-soft">
            For example: Linda, Grandma or Mom
          </span>
          <input
            ref={inputRef}
            id="welcome-name"
            type="text"
            autoComplete="given-name"
            autoCapitalize="words"
            enterKeyHint="done"
            maxLength={30}
            value={name}
            onChange={(e) => { setName(e.target.value); setError('') }}
            aria-describedby={error ? 'welcome-hint welcome-error' : 'welcome-hint'}
            aria-invalid={error ? 'true' : undefined}
            className="mb-3 h-16 w-full rounded-2xl border-2 border-field-line bg-field px-4 text-2xl font-bold text-ink focus:border-focus focus:outline-none aria-[invalid=true]:border-cr-bg"
          />
          {error && (
            <p id="welcome-error" role="alert" className="mb-3 font-bold text-cr-bg">{error}</p>
          )}
          <button type="submit" className={btnPrimary}>
            Continue
          </button>
        </form>

        <p className="mt-5 text-center text-base text-ink-soft">
          🔒 Your name and readings stay private on this phone.<br />You can change your name anytime under <b>Me</b>.
        </p>
      </main>
    </div>
  )
}

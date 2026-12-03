/**
 * A big, clearly boxed number field: tap the box and type the number from the monitor.
 * `zone` = { label, bar, text } colors the bar under the box for instant feedback.
 * Pressing Next/Enter on the keyboard moves to `nextRef` when given.
 */
export default function NumberField({ id, label, hint, value, onChange, zone, invalid, inputRef, nextRef, unit }) {
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="text-xl font-extrabold leading-tight">{label}</label>
      <span id={`${id}-hint`} className="mb-2 text-base text-ink-soft">{hint}</span>

      <div className={`flex items-center rounded-2xl border-2 bg-field px-4 transition
        focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/25 ${
        invalid ? 'border-cr-bg ring-4 ring-cr-bg/20' : 'border-field-line'
      }`}>
        <input
          id={id}
          ref={inputRef}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          enterKeyHint={nextRef ? 'next' : 'done'}
          aria-describedby={`${id}-hint`}
          aria-invalid={invalid || undefined}
          value={value == null ? '' : String(value)}
          placeholder="Tap to type"
          onChange={(e) => {
            const t = e.target.value.replace(/\D/g, '').slice(0, 3)
            onChange(t === '' ? null : Number(t))
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && nextRef?.current) {
              e.preventDefault()
              nextRef.current.focus()
            }
          }}
          className="h-24 w-full min-w-0 bg-transparent text-5xl font-extrabold tabular-nums tracking-tight text-ink
            placeholder:text-2xl placeholder:font-bold placeholder:text-ink-soft/70 focus:outline-none"
        />
        {unit && <span className="shrink-0 pl-2 text-lg font-bold text-ink-soft" aria-hidden="true">{unit}</span>}
      </div>

      <div className="mt-2 flex items-center gap-2">
        <span className={`h-2 w-16 rounded-full transition-colors duration-300 ${zone?.bar || 'bg-line'}`} aria-hidden="true" />
        <span className={`min-h-6 text-base font-bold ${zone?.text || 'text-ink-soft'}`}>{zone?.label || ' '}</span>
      </div>
    </div>
  )
}

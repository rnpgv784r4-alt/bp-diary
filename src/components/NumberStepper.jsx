import { useEffect, useRef, useState } from 'react'
import { MinusIcon, PlusIcon } from './Icons.jsx'

const stepBtn =
  'flex size-16 shrink-0 items-center justify-center rounded-full border-2 border-line-strong bg-card text-ink elev ' +
  'transition duration-100 ease-out active:scale-90 active:bg-sunk active:border-accent select-none touch-none'

/**
 * Big tactile number control.
 * Tap − / + to change by 1, hold to change quickly, or tap the number to type it.
 * `zone` = { label, cls } colors the bar under the number for instant feedback.
 */
export default function NumberStepper({ id, label, hint, value, onChange, min, max, start, zone, invalid, inputRef }) {
  const [text, setText] = useState(value == null ? '' : String(value))
  const hold = useRef({ timer: null, interval: null })
  const latest = useRef(value)
  latest.current = value

  // Keep the box in sync when the value changes from the buttons.
  useEffect(() => {
    if (document.activeElement?.id !== id) setText(value == null ? '' : String(value))
  }, [value, id])

  const clamp = (n) => Math.min(max, Math.max(min, n))
  const bump = (dir) => {
    const cur = latest.current
    const next = cur == null ? start : clamp(cur + dir)
    latest.current = next
    onChange(next)
    setText(String(next))
    if (navigator.vibrate) navigator.vibrate(5)
  }

  const stop = () => {
    clearTimeout(hold.current.timer)
    clearInterval(hold.current.interval)
  }
  const startHold = (dir) => (e) => {
    e.preventDefault()
    bump(dir)
    stop()
    hold.current.timer = setTimeout(() => {
      hold.current.interval = setInterval(() => bump(dir), 70)
    }, 380)
  }
  // Keyboard / screen reader activation (no pointer)
  const onClick = (dir) => (e) => {
    if (e.detail === 0) bump(dir) // pointer taps were already handled on press
  }
  useEffect(() => stop, [])

  const btnProps = (dir) => ({
    type: 'button',
    onPointerDown: startHold(dir),
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e) => e.preventDefault(),
    onClick: onClick(dir),
    className: stepBtn,
  })

  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="text-xl font-extrabold leading-tight">{label}</label>
      <span className="mb-2 text-base text-ink-soft">{hint}</span>
      <div className="flex items-center justify-between gap-2">
        <button {...btnProps(-1)} aria-label={`Lower ${label} by 1`}><MinusIcon size={26} /></button>

        <div className="flex min-w-0 flex-1 flex-col items-center">
          <input
            id={id}
            ref={inputRef}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            enterKeyHint="next"
            value={text}
            placeholder="—"
            aria-invalid={invalid || undefined}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const t = e.target.value.replace(/\D/g, '').slice(0, 3)
              setText(t)
              onChange(t === '' ? null : Number(t))
            }}
            className={`h-20 w-full min-w-0 rounded-2xl border-2 bg-transparent text-center text-[3.2rem] font-extrabold leading-none tracking-tight text-ink
              placeholder:text-ink-soft/50 focus:border-accent focus:bg-field focus:outline-none focus:ring-4 focus:ring-accent/20 ${
              invalid ? 'border-cr-bg bg-s2-bg' : 'border-transparent'
            }`}
          />
          <span className={`mt-1 h-2 w-16 rounded-full transition-colors duration-300 ${zone?.bar || 'bg-line'}`} aria-hidden="true" />
          <span className={`mt-1 min-h-6 text-sm font-bold ${zone?.text || 'text-ink-soft'}`}>{zone?.label || ' '}</span>
        </div>

        <button {...btnProps(1)} aria-label={`Raise ${label} by 1`}><PlusIcon size={26} /></button>
      </div>
    </div>
  )
}

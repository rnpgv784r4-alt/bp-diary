import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { CloseIcon } from './Icons.jsx'
import { iconBtn } from './ui.js'

/** Bottom sheet used for appearance, sharing, recipe details, and reading details.
 *  Swipe down from the top to close.
 *  Drawn straight into <body>: a glass card (backdrop-filter) traps position:fixed inside itself, so a sheet
 *  opened from a card was squeezed into that card, scrolled with the page and lost its close button (Levi, Dec 12). */
export default function Sheet({ title, onClose, children, labelId = 'sheet-h' }) {
  const ref = useRef(null)
  const back = useRef(null)
  const panel = useRef(null)
  const start = useRef(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    back.current = document.activeElement
    ref.current?.focus({ preventScroll: true })
    const esc = (e) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('keydown', esc)
      back.current?.focus?.({ preventScroll: true })
    }
  }, [])

  const onTouchStart = (e) => {
    const t = e.touches[0]
    // Only a swipe that starts on plain sheet content, with the sheet scrolled to the top, can close it.
    const busy = e.target.closest?.('input, textarea, select, canvas, [data-no-swipe]')
    start.current = busy || (panel.current?.scrollTop || 0) > 0 ? null : { x: t.clientX, y: t.clientY }
  }
  const onTouchEnd = (e) => {
    if (!start.current) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.current.x
    const dy = t.clientY - start.current.y
    start.current = null
    // Swipe down to close (sideways swipes are left alone: they move sliders and markers)
    if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.5) close.current()
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby={labelId}>
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 cursor-default bg-[#34152e]/45" />
      <div
        ref={panel}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className="relative max-h-[92dvh] w-full max-w-xl animate-reveal overflow-y-auto rounded-t-[32px] bg-paper px-5 pb-[calc(32px+env(safe-area-inset-bottom))] pt-3 elev"
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-line-strong/50" aria-hidden="true" />
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id={labelId} ref={ref} tabIndex={-1} className="m-0 text-2xl font-extrabold leading-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={iconBtn}><CloseIcon size={22} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

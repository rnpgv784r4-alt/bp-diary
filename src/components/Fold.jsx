import { useEffect, useId, useState } from 'react'
import { ChevronIcon } from './Icons.jsx'

const KEY = (id) => `bpdiary.fold.${id}`
const read = (id, dflt) => {
  try {
    const v = localStorage.getItem(KEY(id))
    return v === null ? dflt : v === '1'
  } catch { return dflt }
}

/**
 * Collapsible card used across Today, Doctor, Meals, and Me.
 * Styled as a large, full-width soft list row: optional icon, title + summary, and a chevron.
 * Choice is remembered on this phone.
 * forceOpen: opens it (e.g. notifications stopped working, so the fix can't hide in a closed card).
 * openFold(id): opens it from elsewhere, e.g. a "go to Family sharing" link.
 */
export default function Fold({ id, headingId, title, summary, icon, defaultOpen = false, forceOpen = false, level = 2, className = 'mb-3', bodyClass = 'px-5 pb-5', children }) {
  const H = level === 3 ? 'h3' : 'h2'
  const [open, setOpen] = useState(() => forceOpen || read(id, defaultOpen))
  const bodyId = useId()
  useEffect(() => { if (forceOpen) setOpen(true) }, [forceOpen])
  useEffect(() => {
    const onAsk = (e) => { if (e.detail === id) setOpen(true) }
    window.addEventListener('bpdiary:open-fold', onAsk)
    return () => window.removeEventListener('bpdiary:open-fold', onAsk)
  }, [id])
  const toggle = () => {
    setOpen((o) => {
      try { localStorage.setItem(KEY(id), o ? '0' : '1') } catch { /* private mode */ }
      return !o
    })
  }
  return (
    <section aria-labelledby={headingId} className={`${className} overflow-hidden rounded-3xl bg-card/90 backdrop-blur-sm elev`} data-testid={`fold-${id}`}>
      <H id={headingId} className="m-0">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={bodyId}
          className="flex min-h-[4.5rem] w-full items-center gap-4 rounded-3xl px-5 py-4 text-left transition active:bg-sunk/40 max-[360px]:gap-2.5 max-[360px]:px-4">
          {icon && <span aria-hidden="true" className="flex min-w-9 shrink-0 justify-center text-[1.75rem] leading-none">{icon}</span>}{/* min-w: room for a picture icon (Meals, Dec 14) */}
          <span className="min-w-0 flex-1">
            <span className="block text-[min(1.25rem,6.3vw)] font-bold leading-tight [overflow-wrap:normal]">{title}</span>{/* whole words only; a touch smaller on narrow phones with big text, so "Appearance" never splits (Dec 14) */}
            {summary && <span className="mt-0.5 block text-[min(1rem,5.6vw)] font-normal leading-snug text-ink-soft">{summary}</span>}
          </span>
          <span aria-hidden="true" className={`shrink-0 text-ink-soft transition-transform duration-200 ${open ? 'rotate-90' : ''}`}>
            <ChevronIcon size={22} />
          </span>
        </button>
      </H>
      {open && <div id={bodyId} className={`${bodyClass} border-t border-line/40`}>{children}</div>}
    </section>
  )
}

/** Open a Fold by id from anywhere (it remembers the choice like a tap would not; it only opens for now). */
export const openFold = (id) => window.dispatchEvent(new CustomEvent('bpdiary:open-fold', { detail: id }))

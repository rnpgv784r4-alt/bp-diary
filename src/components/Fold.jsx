import { useId, useState } from 'react'
import { ChevronIcon } from './Icons.jsx'

const KEY = (id) => `bpdiary.fold.${id}`
const read = (id, dflt) => {
  try {
    const v = localStorage.getItem(KEY(id))
    return v === null ? dflt : v === '1'
  } catch { return dflt }
}

/**
 * A card (Doctor tab, Meals recipes) that opens and closes with one big tap on its title.
 * Closed, it still shows a one-line summary (e.g. "2 doctors: Dr. Lopez, Dr. Patel").
 * Her choice is remembered on this phone.
 */
export default function Fold({ id, headingId, title, summary, defaultOpen = false, level = 2, className = 'mb-6', bodyClass = 'px-5 pb-5', children }) {
  const H = level === 3 ? 'h3' : 'h2'
  const [open, setOpen] = useState(() => read(id, defaultOpen))
  const bodyId = useId()
  const toggle = () => {
    setOpen((o) => {
      try { localStorage.setItem(KEY(id), o ? '0' : '1') } catch { /* private mode: just this visit */ }
      return !o
    })
  }
  return (
    <section aria-labelledby={headingId} className={`${className} rounded-3xl bg-card elev`} data-testid={`fold-${id}`}>
      <H id={headingId} className="m-0">
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={bodyId}
          className="flex min-h-16 w-full items-center gap-3 rounded-3xl p-5 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-xl font-extrabold">{title}</span>
            {summary && <span className="mt-1 block text-lg font-normal text-ink-soft">{summary}</span>}
          </span>
          <span aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}><ChevronIcon size={26} /></span>
        </button>
      </H>
      {open && <div id={bodyId} className={bodyClass}>{children}</div>}
    </section>
  )
}

import { useEffect, useState } from 'react'
import { ChevronIcon, MoonIcon, SunIcon } from './Icons.jsx'
import { MuteButton } from './Music.jsx'

/**
 * Clean header matching the night reference: menu left, title center, date right.
 */
export default function Header({ name, onProfiles, dark, onAppearance, onShare, onHome, shared, muted, onMute }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const onArt = !scrolled
  const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

  return (
    <header className={`sticky top-0 z-40 pt-[env(safe-area-inset-top)] transition-colors duration-300 print:hidden ${
      onArt ? 'bg-transparent' : 'bg-paper/95 shadow-[0_1px_0_var(--c-line)] backdrop-blur-md'}`}>
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4 py-3">
        <button type="button" onClick={onProfiles} aria-label="Menu" className={`flex size-11 items-center justify-center rounded-full ${onArt ? 'text-white/90' : 'text-ink'}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
        </button>

        <div className="text-center">
          <p className={`m-0 font-serif text-2xl font-medium tracking-tight ${onArt ? 'text-white' : 'text-ink'}`}>BP Diary</p>
        </div>

        <div className="flex items-center gap-1">
          {onMute && <MuteButton muted={muted} onToggle={onMute} className={onArt ? 'text-white/80' : 'text-ink-soft'} />}
          <button type="button" className={`flex items-center gap-1 rounded-full px-2 py-1 text-sm ${onArt ? 'text-white/90' : 'text-ink'}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
            <span>Today</span>
            <ChevronIcon size={14} className="rotate-90" />
          </button>
        </div>
      </div>
    </header>
  )
}

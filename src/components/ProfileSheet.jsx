import { useEffect, useRef, useState } from 'react'
import FollowFamily from './FollowFamily.jsx'
import { initialOf } from './Header.jsx'
import { CheckIcon, CloseIcon, PlusIcon } from './Icons.jsx'
import { btnPrimary, btnSecondary, iconBtn } from './ui.js'

/**
 * Bottom sheet listing everyone who keeps a diary on this phone.
 * Each person's readings are completely separate.
 */
export default function ProfileSheet({ profiles, currentId, onSwitch, onAdd, onRemove, onClose, canFollow, onFollowed }) {
  const ref = useRef(null)
  const [following, setFollowing] = useState(false)
  useEffect(() => {
    ref.current?.focus()
    const esc = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby="prof-h">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 cursor-default bg-black/45" />
      <div className="relative w-full max-w-xl animate-reveal rounded-t-[32px] border-t border-line bg-card px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3 elev">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-line-strong" aria-hidden="true" />
        <div className="mb-1 flex items-center justify-between gap-3">
          <h2 id="prof-h" ref={ref} tabIndex={-1} className="m-0 text-2xl font-extrabold">
            {following ? 'Follow a family member' : <>Who&rsquo;s checking?</>}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className={iconBtn}><CloseIcon size={22} /></button>
        </div>
        {following ? (
          <div className="mt-3">
            <FollowFamily onCancel={() => setFollowing(false)} onFollowed={onFollowed} />
          </div>
        ) : (
        <>
        <p className="mb-4 text-base text-ink-soft">Each person&rsquo;s readings are kept separate on this phone.</p>

        <ul className="m-0 mb-4 list-none space-y-2 p-0">
          {profiles.map((p) => {
            const on = p.id === currentId
            return (
              <li key={p.id} className="flex items-center gap-2">
                <button type="button" onClick={() => onSwitch(p.id)} aria-current={on || undefined}
                  className={`flex min-h-16 flex-1 items-center gap-3 rounded-2xl border-2 px-3 text-left transition active:scale-[.98] ${
                    on ? 'border-accent bg-sunk' : 'border-line bg-card'
                  }`}>
                  <span className={`flex size-11 shrink-0 items-center justify-center rounded-full text-xl font-extrabold ${
                    on ? 'bg-brand text-on-brand' : 'bg-sunk text-ink'
                  }`}>{initialOf(p.name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xl font-bold">{p.name || 'New person'}</span>
                    {p.kind === 'follow' && <span className="block text-base font-semibold text-ink-soft">Shared with you · view only</span>}
                  </span>
                  {on && <span className="flex items-center gap-1 text-base font-bold text-accent"><CheckIcon size={20} /> Viewing</span>}
                </button>
                {!on && profiles.length > 1 && (
                  <button type="button" onClick={() => onRemove(p)} aria-label={`Remove ${p.name || 'this person'}${p.kind === 'follow' ? ' (stop following)' : ''}`}
                    className="flex size-14 shrink-0 items-center justify-center rounded-2xl border-2 border-line text-xl">🗑️</button>
                )}
              </li>
            )
          })}
        </ul>

        <div className="space-y-3">
          <button type="button" onClick={onAdd} className={btnPrimary}>
            <PlusIcon size={22} /> Add a person on this phone
          </button>
          {canFollow && (
            <button type="button" onClick={() => setFollowing(true)} className={btnSecondary}>
              Follow with a family code
            </button>
          )}
        </div>
        </>
        )}
      </div>
    </div>
  )
}

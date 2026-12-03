import { fmtMonthDay } from '../lib/dates.js'

const checked = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const days = Math.floor((Date.now() - d.getTime()) / 86400000)
  if (days < 1 && new Date().toDateString() === d.toDateString()) return 'checked today'
  if (days < 2) return 'checked yesterday'
  return `checked ${fmtMonthDay(d)}`
}

/** Top of the Me tab when sharing: everyone following this diary. */
export default function FollowersCard({ followers, onInvite }) {
  return (
    <section aria-labelledby="followers-h" className="mb-5 rounded-3xl bg-card p-5 elev">
      <h2 id="followers-h" className="m-0 text-xl font-extrabold">
        Following you{followers.length ? ` (${followers.length})` : ''}
      </h2>
      {followers.length ? (
        <ul className="m-0 mt-3 list-none space-y-3 p-0">
          {followers.map((f) => (
            <li key={f.id} className="flex items-center gap-3">
              <span aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#efe3f8] text-xl font-extrabold text-[#582248]">
                {(f.name || '?').trim().charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xl font-bold">{f.name || 'Family member'}</span>
                <span className="block text-base text-ink-soft">
                  Since {fmtMonthDay(new Date(f.since))}{f.last_seen ? ` · ${checked(f.last_seen)}` : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 mt-1 text-lg text-ink-soft">No one is following yet.</p>
      )}
      <button type="button" onClick={onInvite}
        className="mt-3 min-h-11 text-lg font-bold text-brand underline underline-offset-4">
        Invite family
      </button>
      <p className="m-0 mt-1 text-base text-ink-soft">Don&rsquo;t recognize someone? Make a new code under Family sharing below.</p>
    </section>
  )
}

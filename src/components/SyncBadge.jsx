import { fmtAgo } from '../lib/dates.js'

const LOOK = {
  synced: { tint: 'text-done', dot: 'bg-done', cls: 'bg-done-bg text-done-ink', text: (s) => `Synced ${fmtAgo(s.at)}` },
  idle: { tint: 'text-done', dot: 'bg-done', cls: 'bg-done-bg text-done-ink', text: (s) => (s.at ? `Synced ${fmtAgo(s.at)}` : 'Family sharing on') },
  syncing: { tint: 'text-ink-soft', dot: 'bg-accent', cls: 'bg-sunk text-ink', text: () => 'Syncing…' },
  offline: { tint: 'text-due', dot: 'bg-due', cls: 'bg-due-bg text-due-ink', text: () => 'Offline: will sync later' },
  error: { tint: 'text-s2-ink', dot: 'bg-s2-bd', cls: 'bg-s2-bg text-s2-ink', text: () => 'Couldn’t sync: will retry' },
  denied: { tint: 'text-s2-ink', dot: 'bg-s2-bd', cls: 'bg-s2-bg text-s2-ink', text: () => 'Sharing was turned off elsewhere' },
  invalid: { tint: 'text-s2-ink', dot: 'bg-s2-bd', cls: 'bg-s2-bg text-s2-ink', text: () => 'Code no longer works' },
}

/** Small status pill for family sync. Renders nothing when sync is off.
 *  `plain`: no pill and no dot, just the words in the state's color (Today, on the painting; Lee, Dec 10). */
export default function SyncBadge({ status, pending = 0, className = '', plain = false }) {
  const look = LOOK[status?.state]
  if (!look) return null
  const label = look.text(status) + (pending > 0 && status.state !== 'syncing' ? ` · ${pending} waiting` : '')
  // Plain: just the words, colored by state (green = up to date, soft white = syncing, amber = offline, red = problem)
  if (plain) return <span role="status" className={`text-sm font-semibold ${look.tint} ${className}`}>{label}</span>
  return (
    <span role="status" className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-base font-bold ${look.cls} ${className}`}>
      <span className={`size-2.5 shrink-0 rounded-full ${look.dot}`} aria-hidden="true" />
      {label}
    </span>
  )
}

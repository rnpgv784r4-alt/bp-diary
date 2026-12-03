import { fmtAgo } from '../lib/dates.js'

const LOOK = {
  synced: { dot: 'bg-done', cls: 'bg-done-bg text-done-ink', text: (s) => `Synced ${fmtAgo(s.at)}` },
  idle: { dot: 'bg-done', cls: 'bg-done-bg text-done-ink', text: (s) => (s.at ? `Synced ${fmtAgo(s.at)}` : 'Family sharing on') },
  syncing: { dot: 'bg-accent animate-pulse', cls: 'bg-sunk text-ink', text: () => 'Syncing…' },
  offline: { dot: 'bg-due', cls: 'bg-due-bg text-due-ink', text: () => 'Offline: will sync later' },
  error: { dot: 'bg-s2-bd', cls: 'bg-s2-bg text-s2-ink', text: () => 'Couldn’t sync: will retry' },
  denied: { dot: 'bg-s2-bd', cls: 'bg-s2-bg text-s2-ink', text: () => 'Sharing was turned off elsewhere' },
  invalid: { dot: 'bg-s2-bd', cls: 'bg-s2-bg text-s2-ink', text: () => 'Code no longer works' },
}

/** Small status pill for family sync. Renders nothing when sync is off. */
export default function SyncBadge({ status, pending = 0, className = '' }) {
  const look = LOOK[status?.state]
  if (!look) return null
  const label = look.text(status) + (pending > 0 && status.state !== 'syncing' ? ` · ${pending} waiting` : '')
  return (
    <span role="status" className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-base font-bold ${look.cls} ${className}`}>
      <span className={`size-2.5 shrink-0 rounded-full ${look.dot}`} aria-hidden="true" />
      {label}
    </span>
  )
}

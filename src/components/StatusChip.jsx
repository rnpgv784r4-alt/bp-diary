/**
 * Blood pressure status: color + word + icon together (never color alone).
 * Normal gets a checkmark; Elevated and High get an up arrow (two for Stage 2);
 * Low a down arrow; Severe a warning sign.
 */
const PATHS = {
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  up: <path d="M12 19V6M6 11.5 12 5.5l6 6" />,
  up2: <><path d="M6 12.5 12 6.5l6 6" /><path d="M6 19 12 13l6 6" /></>,
  down: <path d="M12 5v13M6 12.5l6 6 6-6" />,
  alert: <><path d="M12 3.5 2.5 20h19z" /><path d="M12 10v4.5" /><path d="M12 17.2v.3" /></>,
}

export function StatusIcon({ name, size = 22 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      {PATHS[name] || PATHS.check}
    </svg>
  )
}

export default function StatusChip({ cat, className = '', size = 22 }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full border-2 ${cat.chip} ${className}`}>
      <StatusIcon name={cat.icon} size={size} />
      <span className="min-w-0 [overflow-wrap:anywhere]">{cat.label}</span>
    </span>
  )
}

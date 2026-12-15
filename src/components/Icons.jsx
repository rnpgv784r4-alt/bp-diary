// Hand-drawn icon set: rounded 2px strokes on a 24px grid, so every icon matches.

const Svg = ({ children, size = 28, stroke = 2, className = '', fill = 'none' }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill={fill} stroke="currentColor" strokeWidth={stroke}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
    {children}
  </svg>
)

/** Today: a sun rising over the horizon */
export const TodayIcon = (p) => (
  <Svg {...p}>
    <path d="M3 18h18" /><path d="M7 18a5 5 0 0 1 10 0" /><path d="M12 6V4" /><path d="m5.6 9.6-1.4-1.4" />
    <path d="m18.4 9.6 1.4-1.4" /><path d="M3 14h1.5" /><path d="M19.5 14H21" />
  </Svg>
)

/** History: a calendar page with a pulse line */
export const HistoryIcon = (p) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4" /><path d="M16 3v4" />
    <path d="M6.5 14h2.5l1.5-3 2.5 6 1.5-3h3" />
  </Svg>
)

/** Doctor: a stethoscope */
export const DoctorIcon = (p) => (
  <Svg {...p}>
    <path d="M6 3H5a1 1 0 0 0-1 1v4a5 5 0 0 0 10 0V4a1 1 0 0 0-1-1h-1" />
    <path d="M9 13v1.5a5.5 5.5 0 0 0 11 0V13" /><circle cx="20" cy="11" r="2" />
  </Svg>
)

/** Me: a person */
export const MeIcon = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
  </Svg>
)

export const SunIcon = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2" /><path d="M12 19.5v2" /><path d="m4.9 4.9 1.4 1.4" />
    <path d="m17.7 17.7 1.4 1.4" /><path d="M2.5 12h2" /><path d="M19.5 12h2" /><path d="m4.9 19.1 1.4-1.4" /><path d="m17.7 6.3 1.4-1.4" />
  </Svg>
)

export const MoonIcon = (p) => (
  <Svg {...p}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
  </Svg>
)

/** Solid sun: filled disc with 8 rounded rays. */
export const SunSolidIcon = (p) => (
  <Svg stroke={2.2} {...p}>
    <circle cx="12" cy="12" r="4.6" fill="currentColor" stroke="none" />
    <path d="M12 1.8v2.4" /><path d="M12 19.8v2.4" /><path d="M1.8 12h2.4" /><path d="M19.8 12h2.4" />
    <path d="m4.8 4.8 1.7 1.7" /><path d="m17.5 17.5 1.7 1.7" /><path d="m4.8 19.2 1.7-1.7" /><path d="m17.5 6.5 1.7-1.7" />
  </Svg>
)

/** Sunrise: a half sun on the horizon with soft rays (History: morning average). */
export const SunriseIcon = (p) => (
  <Svg stroke={2.2} {...p}>
    <path d="M6.2 16.5a5.8 5.8 0 0 1 11.6 0Z" fill="currentColor" stroke="none" />
    <path d="M2.5 19.5h19" /><path d="M12 4.5v2.6" /><path d="m4.9 8.9 1.8 1.8" /><path d="m19.1 8.9-1.8 1.8" /><path d="M1.8 15h2" /><path d="M20.2 15h2" />
  </Svg>
)

/** Solid crescent moon. */
export const MoonSolidIcon = (p) => (
  <Svg {...p} stroke={1}>
    <path d="M20.5 14.2A8.6 8.6 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7Z" fill="currentColor" />
  </Svg>
)

export const ChevronIcon = (p) => <Svg stroke={2.5} {...p}><path d="m9 5 7 7-7 7" /></Svg>
export const CheckIcon = (p) => <Svg stroke={3} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>
export const PlusIcon = (p) => <Svg stroke={3} {...p}><path d="M12 5v14" /><path d="M5 12h14" /></Svg>
export const MinusIcon = (p) => <Svg stroke={3} {...p}><path d="M5 12h14" /></Svg>
export const CloseIcon = (p) => <Svg stroke={2.5} {...p}><path d="M6 6l12 12" /><path d="M18 6 6 18" /></Svg>

export const PhoneIcon = (p) => (
  <Svg stroke={2.4} {...p}>
    <path d="M5 3.5h3.2l1.6 4.2-2.2 1.4a11.5 11.5 0 0 0 7.3 7.3l1.4-2.2 4.2 1.6V19a2 2 0 0 1-2.2 2A17.5 17.5 0 0 1 3 5.7 2 2 0 0 1 5 3.5Z" />
  </Svg>
)

/** Camera, for scanning a pill bottle label */
export const CameraIcon = (p) => (
  <Svg stroke={2.2} {...p}>
    <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.8l1.4-2h4.6l1.4 2h1.8A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5Z" />
    <circle cx="12" cy="12.3" r="3.4" />
  </Svg>
)

export const PencilIcon = (p) => (
  <Svg stroke={2.4} {...p}>
    <path d="M15.5 4.5 19.5 8.5" /><path d="M4 20l1-4.5L16.8 3.7a1.9 1.9 0 0 1 2.7 0l.8.8a1.9 1.9 0 0 1 0 2.7L8.5 19 4 20Z" />
  </Svg>
)

/** AI sparkle (Dec 14): one big four-point star and a small one, solid. */
export const SparkleIcon = ({ size = 24, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M10 2.5c.5 4.3 2.7 6.5 7 7-4.3.5-6.5 2.7-7 7-.5-4.3-2.7-6.5-7-7 4.3-.5 6.5-2.7 7-7z" />
    <path d="M18.5 13.5c.3 2.2 1.3 3.2 3.5 3.5-2.2.3-3.2 1.3-3.5 3.5-.3-2.2-1.3-3.2-3.5-3.5 2.2-.3 3.2-1.3 3.5-3.5z" />
  </svg>
)

/** Solid printer (recipe Print, Dec 14; Lee picked the solid style): paper lines and the light are cut out. */
export const PrintIcon = ({ size = 24, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M7 2.5h10a.5.5 0 0 1 .5.5v4h-11V3a.5.5 0 0 1 .5-.5z" />
    <path fillRule="evenodd" d="M5 8h14a3 3 0 0 1 3 3v5a1.5 1.5 0 0 1-1.5 1.5H18V14H6v3.5H3.5A1.5 1.5 0 0 1 2 16v-5a3 3 0 0 1 3-3zm12.25 1.75a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z" />
    <path fillRule="evenodd" d="M7 15h10v6a.5.5 0 0 1-.5.5h-9A.5.5 0 0 1 7 21v-6zm2 2v1.4h6V17H9zm0 2.4v1.4h4.5v-1.4H9z" />
  </svg>
)

export const ShareIcon = (p) => (
  <Svg {...p}>
    <path d="M12 3v12" /><path d="M7.5 7.5 12 3l4.5 4.5" /><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" />
  </Svg>
)

export const AlarmIcon = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="13" r="7.5" /><path d="M12 9.5V13l2.5 2" /><path d="M4 4.5 6.5 2.5" /><path d="M20 4.5 17.5 2.5" />
  </Svg>
)

export const FlameIcon = (p) => (
  <Svg {...p}>
    <path d="M12 21.5c-4 0-7-2.8-7-6.6 0-3.6 2.6-5.6 3.8-8.4.4 2 1.6 3.2 2.7 3.6C11.5 7 12.8 4.3 15.6 2.5c-.3 3 1 5 2.2 6.8 1 1.4 1.2 2.7 1.2 4.6 0 4.6-3 7.6-7 7.6Z" />
  </Svg>
)

export const HeartIcon = (p) => (
  <Svg {...p}>
    <path d="M12 20.5s-8-4.6-8-10.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 3.1c0 5.8-8 10.4-8 10.4Z" />
  </Svg>
)

export const TrashIcon = (p) => (
  <Svg {...p}>
    <path d="M4 7h16" /><path d="M9 7V4.5h6V7" /><path d="M6.5 7l1 13h9l1-13" /><path d="M10 11v5.5" /><path d="M14 11v5.5" />
  </Svg>
)

/** Today: a simple house */
export const HomeIcon = (p) => (
  <Svg {...p}>
    <path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-5.5h4V20" />
  </Svg>
)

/** History: bar chart */
export const ChartIcon = (p) => (
  <Svg {...p}>
    <path d="M5 20V13" /><path d="M10 20V8" /><path d="M15 20V11" /><path d="M20 20V5" />
  </Svg>
)

/** Eat Well: a bowl with a leaf */
export const BowlIcon = (p) => (
  <Svg {...p}>
    <path d="M3.5 12h17a8.5 8.5 0 0 1-17 0Z" /><path d="M9 20.5h6" />
    <path d="M12 12c0-3.5 2.5-6.5 6-7-.3 3.6-2.6 6.4-6 7Z" /><path d="M12 12 9 8.5" />
  </Svg>
)

/* Simple styles (Lee's video, Dec 12): filled house for the chosen Today tab, calendar for History,
   lightbulb for Tips, bell for Reminders, and a line-drawn portrait in a soft circle beside the name. */
export const HomeSolidIcon = ({ size = 28, className = '' }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={`shrink-0 ${className}`}>
    <path d="M2.8 11.4 12 3.6l9.2 7.8-1.3 1.5-.9-.75V20.5h-5v-5.8h-4v5.8H5V12.15l-.9.75Z" fill="currentColor" />
  </svg>
)
export const CalendarIcon = (p) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 9.5h17M8 3v4M16 3v4" />
    <path d="M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01M16 16.5h.01" strokeWidth={(p.stroke || 2) + 0.6} />
  </Svg>
)
export const BulbIcon = (p) => (
  <Svg {...p}>
    <path d="M9 17.5h6M10 20.5h4" /><path d="M12 3.5a5.5 5.5 0 0 0-3.2 10c.7.5 1.2 1.3 1.2 2.2v.3h4v-.3c0-.9.5-1.7 1.2-2.2A5.5 5.5 0 0 0 12 3.5Z" />
    <path d="M12 1v.01M4.5 4.5l.8.8M19.5 4.5l-.8.8M2 11h1M21 11h1" />
  </Svg>
)
export const BellIcon = (p) => (
  <Svg {...p}>
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z" /><path d="M10 20.5a2 2 0 0 0 4 0" />
  </Svg>
)
/** A simple line portrait in a soft round badge (an original drawing, no photo). `kind`: 'woman' or 'person'. */
export const AvatarBadge = ({ kind = 'woman', size = 44 }) => (
  <svg viewBox="0 0 44 44" width={size} height={size} aria-hidden="true" className="shrink-0">
    <circle cx="22" cy="22" r="21" fill="var(--c-avatar-bg)" />
    <g fill="none" stroke="var(--c-avatar-ink)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {kind === 'woman' ? (
        <>
          <path d="M13.5 26c-1.6-3-2-6.4-.6-9.6 1.6-3.7 5.2-5.6 9.1-5.6s7.5 1.9 9.1 5.6c1.4 3.2 1 6.6-.6 9.6" />
          <path d="M15.5 21.5c2.6-.4 5.4-2 6.9-4.4 1.2 2.3 3.6 4 6.1 4.4" />
          <path d="M15.6 21.4c0 4.6 2.8 8.2 6.4 8.2s6.4-3.6 6.4-8.2" />
          <path d="M19.4 22.6h.01M24.6 22.6h.01" strokeWidth="2.4" /><path d="M20.3 26.2c1 .8 2.4.8 3.4 0" />
          <path d="M14 36.5c1.5-3.3 4.4-5.2 8-5.2s6.5 1.9 8 5.2" />
        </>
      ) : (
        <>
          <circle cx="22" cy="18.5" r="6" /><path d="M12.5 35.5c1.7-4.6 5.2-7 9.5-7s7.8 2.4 9.5 7" />
        </>
      )}
    </g>
  </svg>
)

/* Simple blue (Lee's second video, Dec 12): clock for History, fork and knife for Meals, shield for consistency,
   a solid heart, and a plus in a circle for the main button. */
export const ClockIcon = (p) => (
  <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>
)
export const ForkKnifeIcon = (p) => (
  <Svg {...p}><path d="M7 3v7.5a2 2 0 0 0 2 2V21M9 3v5M5 3v5a2 2 0 0 0 2 2" /><path d="M17 21V3c-2 1.2-3 3.8-3 7v3.5h3" /></Svg>
)
export const ShieldIcon = (p) => (
  <Svg {...p}><path d="M12 3.2 19 6v5.6c0 4.3-2.9 7.7-7 9.2-4.1-1.5-7-4.9-7-9.2V6Z" /></Svg>
)
export const HeartSolidIcon = ({ size = 28, className = '' }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={`shrink-0 ${className}`}>
    <path d="M12 20.5s-8-4.6-8-10.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 3.1c0 5.8-8 10.4-8 10.4Z" fill="currentColor" />
  </svg>
)
export const PlusCircleIcon = (p) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></Svg>
)

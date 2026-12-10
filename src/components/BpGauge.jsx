import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import StatusChip from './StatusChip.jsx'

// Gauge segments, left to right, lowest to highest risk.
const SEGMENTS = [
  { key: 'low', color: '#3f7be0', label: 'Low' },
  { key: 'normal', color: '#12b76a', label: 'Normal' },
  { key: 'elevated', color: '#e0b400', label: 'Elevated' },
  { key: 'stage1', color: '#f07c13', label: 'High 1' },
  { key: 'stage2', color: '#e0461d', label: 'High 2' },
  { key: 'crisis', color: '#c0122a', label: 'Severe' },
]
// Top-number boundaries for each segment, used to slide the needle within a segment.
const SYS_BOUNDS = [[60, 90], [90, 120], [120, 130], [130, 140], [140, 181], [181, 230]]

const CX = 130
const CY = 128
const R = 100
const SEG = 180 / SEGMENTS.length
const pt = (deg, r = R) => {
  const a = (deg * Math.PI) / 180
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)]
}
const arc = (from, to) => {
  const [x0, y0] = pt(from)
  const [x1, y1] = pt(to)
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`
}

/** Live semicircle gauge: needle and color follow the reading as it's adjusted. */
export default function BpGauge({ sys, dia }) {
  const valid = Number.isFinite(sys) && Number.isFinite(dia) && dia < sys
  const key = valid ? categorize(sys, dia) : null
  const idx = key ? SEGMENTS.findIndex((s) => s.key === key) : -1
  const cat = key ? CATEGORIES[key] : null

  // Position 0..6 across the dial
  let pos = 3
  if (idx >= 0) {
    const [lo, hi] = SYS_BOUNDS[idx]
    const f = sys >= lo && sys < hi ? (sys - lo) / (hi - lo) : 0.5
    pos = idx + 0.15 + f * 0.7
  }
  const angle = 180 - pos * SEG // 180 = far left, 0 = far right
  const rotation = 90 - angle // needle is drawn pointing straight up

  return (
    <figure className="m-0 flex flex-col items-center" aria-live="polite">
      <svg viewBox="0 0 260 150" className="w-full max-w-[340px]" role="img"
        aria-label={cat ? `Gauge showing ${cat.label}` : 'Gauge waiting for both numbers'}>
        <defs>
          <filter id="segGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="5" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* track */}
        <path d={arc(180, 0)} stroke="var(--c-sunk)" strokeWidth="26" fill="none" strokeLinecap="round" />

        {SEGMENTS.map((s, i) => {
          const from = 180 - i * SEG - (i === 0 ? 0 : 1.2)
          const to = 180 - (i + 1) * SEG + (i === SEGMENTS.length - 1 ? 0 : 1.2)
          const active = i === idx
          return (
            <path key={s.key} d={arc(from, to)} stroke={s.color} fill="none"
              strokeWidth={active ? 26 : 18} strokeLinecap={i === 0 || i === SEGMENTS.length - 1 ? 'round' : 'butt'}
              opacity={idx < 0 ? 0.35 : active ? 1 : 0.28}
              filter={active ? 'url(#segGlow)' : undefined}
              style={{ transition: 'opacity .3s, stroke-width .3s' }} />
          )
        })}

        {/* needle */}
        <g className="gauge-needle" style={{ transform: `rotate(${rotation}deg)`, transformOrigin: `${CX}px ${CY}px` }}>
          <path d={`M ${CX - 5} ${CY} L ${CX} ${CY - R + 18} L ${CX + 5} ${CY} Z`} fill="var(--c-ink)" />
        </g>
        <circle cx={CX} cy={CY} r="12" fill="var(--c-ink)" />
        <circle cx={CX} cy={CY} r="5" fill="var(--c-card)" />
      </svg>

      <figcaption className="-mt-1 flex flex-col items-center text-center">
        {cat ? (
          <>
            <StatusChip cat={cat} className="px-4 py-1 text-lg font-extrabold" />
            <span className="mt-1 text-base text-ink-soft">Healthy target: under 120/80</span>
          </>
        ) : (
          <span className="text-base font-bold text-ink-soft">Enter both numbers to see where this reading falls</span>
        )}
      </figcaption>
    </figure>
  )
}

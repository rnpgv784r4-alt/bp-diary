import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { fmtMonthDay } from '../lib/dates.js'

/** Width of the chart box and the current root font size (so labels grow with text enlargement). */
function useBox(ref) {
  const [box, setBox] = useState({ w: 340, rem: 20 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const read = () => setBox({
      w: Math.max(160, el.clientWidth),
      rem: parseFloat(getComputedStyle(document.documentElement).fontSize) || 20,
    })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return box
}

/** Shapes used in both the chart and the text legend. */
export const TopMark = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="inline-block shrink-0">
    <circle cx="8" cy="8" r="6.5" fill="var(--c-chart-top)" />
  </svg>
)
export const BottomMark = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="inline-block shrink-0">
    <rect x="2" y="2" width="12" height="12" fill="var(--c-chart-bottom)" />
  </svg>
)

/**
 * Systolic (circles) and diastolic (squares) on one mmHg axis, placed at their real times.
 * Lines break across gaps (missing days); a lone reading shows as an isolated pair of points.
 * No shaded "target zone": the space between the lines has no clinical meaning.
 *
 * points: [{ key, t, sys, dia }] sorted by time
 */
export default function BpChart({ points, start, end, gapMs, selectedKey, onSelect, ariaLabel }) {
  const wrap = useRef(null)
  const { w: W, rem } = useBox(wrap)
  const H = Math.round(rem * 14)
  const pad = { l: Math.round(rem * 2.6), r: Math.round(rem * 0.9), t: Math.round(rem * 1.4), b: Math.round(rem * 2.2) }
  const fs = rem * 0.9 // 18px labels at default size

  // Y axis in mmHg, rounded to tidy steps
  const sysMax = Math.max(...points.map((p) => p.sys), 140)
  const diaMin = Math.min(...points.map((p) => p.dia), 70)
  let lo = Math.floor((diaMin - 10) / 20) * 20
  let hi = Math.ceil((sysMax + 10) / 20) * 20
  lo = Math.max(0, lo)
  const step = hi - lo > 120 ? 40 : 20
  const ticks = []
  for (let v = lo; v <= hi; v += step) ticks.push(v)

  const x = (t) => pad.l + ((t - start) / (end - start)) * (W - pad.l - pad.r)
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)

  // Split into runs wherever there's a gap (e.g. a missing day)
  const runs = []
  points.forEach((p, i) => {
    if (i === 0 || p.t - points[i - 1].t > gapMs) runs.push([p])
    else runs[runs.length - 1].push(p)
  })
  const path = (run, k) => run.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p[k]).toFixed(1)}`).join(' ')

  const mid = start + (end - start) / 2
  const xLabels = [[start, 'start'], [mid, 'middle'], [end, 'end']]
  const hitW = Math.max(rem * 1.6, Math.min(rem * 3, (W - pad.l - pad.r) / Math.max(points.length, 1)))
  const sel = points.find((p) => p.key === selectedKey)

  // Keep the selected marker if the range changes underneath it
  useEffect(() => {
    if (selectedKey && !sel) onSelect?.(null)
  }, [selectedKey, sel, onSelect])

  return (
    <div ref={wrap} className="w-full">
      <svg width={W} height={H} role="img" aria-label={ariaLabel} className="block select-none">
        {/* unit + grid */}
        <text x={pad.l} y={pad.t - fs * 0.45} fontSize={fs * 0.9} fontWeight="700" fill="var(--c-ink-soft)" textAnchor="start" aria-hidden="true">mmHg</text>
        {ticks.map((v) => (
          <g key={v} aria-hidden="true">
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--c-chart-grid)" strokeWidth="1.5" />
            <text x={pad.l - rem * 0.4} y={y(v)} dy="0.35em" fontSize={fs} fontWeight="600" fill="var(--c-ink)" textAnchor="end">{v}</text>
          </g>
        ))}
        {xLabels.map(([t, k], i) => (
          <text key={k} x={x(t)} y={H - rem * 0.5} fontSize={fs} fontWeight="600" fill="var(--c-ink)" aria-hidden="true"
            textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>
            {fmtMonthDay(new Date(t))}
          </text>
        ))}

        {/* selected guide */}
        {sel && <line x1={x(sel.t)} x2={x(sel.t)} y1={pad.t} y2={H - pad.b} stroke="var(--c-ink-soft)" strokeWidth="2" strokeDasharray="4 4" aria-hidden="true" />}

        {/* lines */}
        <g aria-hidden="true" fill="none" strokeLinejoin="round" strokeLinecap="round">
          {runs.map((run, i) => run.length > 1 && (
            <g key={i}>
              <path d={path(run, 'sys')} stroke="var(--c-chart-top)" strokeWidth={rem * 0.3} />
              <path d={path(run, 'dia')} stroke="var(--c-chart-bottom)" strokeWidth={rem * 0.3} />
            </g>
          ))}
        </g>

        {/* markers: circles = top number, squares = bottom number */}
        <g aria-hidden="true">
          {points.map((p) => {
            const on = p.key === selectedKey
            const r = rem * (on ? 0.48 : 0.34)
            const s = rem * (on ? 0.82 : 0.6)
            return (
              <g key={p.key}>
                <circle cx={x(p.t)} cy={y(p.sys)} r={r} fill="var(--c-chart-top)" stroke="var(--c-card)" strokeWidth="2" />
                <rect x={x(p.t) - s / 2} y={y(p.dia) - s / 2} width={s} height={s} fill="var(--c-chart-bottom)" stroke="var(--c-card)" strokeWidth="2" />
              </g>
            )
          })}
        </g>

        {/* generous tap areas (the list below offers the same details for keyboard and screen readers) */}
        <g aria-hidden="true">
          {points.map((p) => (
            <rect key={p.key} x={x(p.t) - hitW / 2} y={pad.t} width={hitW} height={H - pad.t - pad.b}
              fill="transparent" style={{ cursor: 'pointer' }} onClick={() => onSelect?.(p.key === selectedKey ? null : p.key)} />
          ))}
        </g>
      </svg>
    </div>
  )
}

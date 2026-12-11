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

/**
 * Color for each number on its own (AHA cut-offs), so a point turns amber, orange or red
 * exactly where that number runs higher than it should, and blue where it runs low.
 */
export function topLevel(v) {
  if (v > 180) return 'cr'
  if (v >= 140) return 's2'
  if (v >= 130) return 's1'
  if (v >= 120) return 'el'
  if (v < 90) return 'lo'
  return 'ok'
}
export function bottomLevel(v) {
  if (v > 120) return 'cr'
  if (v >= 90) return 's2'
  if (v >= 80) return 's1'
  if (v < 60) return 'lo'
  return 'ok'
}
const col = (k) => `var(--c-pt-${k})`

/** Shapes used in both the chart and the text legend: circle = top number, square = bottom number. */
export const TopMark = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="inline-block shrink-0">
    <circle cx="8" cy="8" r="6.5" fill="var(--c-ink-soft)" />
  </svg>
)
export const BottomMark = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="inline-block shrink-0">
    <rect x="2" y="2" width="12" height="12" rx="2" fill="var(--c-ink-soft)" />
  </svg>
)

/**
 * Two lines, top number (circles) and bottom number (squares), each point colored by how that
 * number compares, and the line blends between them. A soft green zone behind each line shows
 * where that number should be: 90–120 for the top number, 60–80 for the bottom.
 * Each point is a day's average (or a week's on long views); its numbers are printed when there's room.
 * Tap or drag across the chart to pick the nearest point.
 *
 * points: [{ key, t, sys, dia }] sorted by time
 */
export default function BpChart({ points, start, end, selectedKey, onSelect, ariaLabel }) {
  const wrap = useRef(null)
  const { w: W, rem } = useBox(wrap)
  const fs = rem * 0.78
  const days = Math.round((end - start) / 86400000)
  const pad = { l: Math.round(rem * 2.1), r: Math.round(rem * 0.9), t: Math.round(rem * 1.3), b: Math.round(rem * 1.8) }
  const H = Math.round(rem * 11) + pad.b

  const lo = Math.min(50, Math.floor((Math.min(...points.map((p) => p.dia)) - 10) / 10) * 10)
  const hi = Math.max(180, Math.ceil((Math.max(...points.map((p) => p.sys)) + 10) / 20) * 20)
  const ticks = []
  for (let v = Math.ceil(lo / 20) * 20; v <= hi; v += 20) ticks.push(v)

  const plotW = W - pad.l - pad.r
  const x = (t) => pad.l + ((t - start) / (end - start)) * plotW
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)

  // Room per point decides marker size and whether the numbers are printed
  const weekly = days > 90
  const step = plotW / Math.max(1, weekly ? days / 7 : days)
  const showNums = step >= fs * 1.9
  const d = Math.max(rem * 0.3, Math.min(rem * 0.62, step * 0.55))
  const maxGap = (weekly ? 15 : 2.5) * 86400000 // a long gap breaks the line

  const sel = points.find((p) => p.key === selectedKey)
  useEffect(() => {
    if (selectedKey && !sel) onSelect?.(null)
  }, [selectedKey, sel, onSelect])

  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - box.left
    let best = null
    for (const p of points) if (!best || Math.abs(x(p.t) - px) < Math.abs(x(best.t) - px)) best = p
    if (best && best.key !== selectedKey) onSelect?.(best.key)
  }
  const dragging = useRef(false)

  // X labels: weekday under each day for a week or less, otherwise three dates
  const xLabels = days <= 7
    ? Array.from({ length: days }, (_, i) => {
      const t = start + (i + 0.5) * 86400000
      const name = new Date(t).toLocaleDateString('en-US', { weekday: 'short' })
      return [t, step < fs * 2.05 ? name[0] : name, 'middle']
    })
    : [[start, fmtMonthDay(new Date(start)), 'start'], [start + (end - start) / 2, fmtMonthDay(new Date(start + (end - start) / 2)), 'middle'], [end, fmtMonthDay(new Date(end)), 'end']]

  const segs = (k, level) => points.slice(1).map((p, i) => {
    const q = points[i]
    if (p.t - q.t > maxGap) return null
    const id = `g-${k}-${q.key}`
    return (
      <g key={id}>
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x(q.t)} x2={x(p.t)} y1="0" y2="0">
            <stop offset="0" stopColor={col(level(q[k]))} />
            <stop offset="1" stopColor={col(level(p[k]))} />
          </linearGradient>
        </defs>
        <line x1={x(q.t)} y1={y(q[k])} x2={x(p.t)} y2={y(p[k])} stroke={`url(#${id})`} strokeWidth={rem * 0.17} strokeLinecap="round" />
      </g>
    )
  })

  return (
    <div ref={wrap} className="w-full">
      <svg width={W} height={H} role="img" aria-label={ariaLabel} className="block touch-pan-y select-none"
        onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); pick(e) }}
        onPointerMove={(e) => { if (dragging.current) pick(e) }}
        onPointerUp={() => { dragging.current = false }}
        onPointerCancel={() => { dragging.current = false }}
        style={{ cursor: 'pointer' }}>
        {/* where each number should be: top 90–120, bottom 60–80 */}
        <rect x={pad.l} width={plotW} y={y(120)} height={y(90) - y(120)} fill="var(--c-chart-band)" aria-hidden="true" />
        <rect x={pad.l} width={plotW} y={y(80)} height={y(60) - y(80)} fill="var(--c-chart-band)" aria-hidden="true" />

        {ticks.map((v) => (
          <g key={v} aria-hidden="true">
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--c-chart-grid)" strokeWidth="1" />
            <text x={pad.l - rem * 0.3} y={y(v)} dy="0.35em" fontSize={fs} fontWeight="600" fill="var(--c-ink-soft)" textAnchor="end">{v}</text>
          </g>
        ))}
        <text x={pad.l + rem * 0.3} y={y(hi)} dy="0.35em" fontSize={fs * 0.85} fontWeight="700" fill="var(--c-ink-soft)"
          stroke="var(--c-card)" strokeWidth={rem * 0.3} paintOrder="stroke" aria-hidden="true">mmHg</text>

        {xLabels.map(([t, label, anchor]) => (
          <text key={t} x={anchor === 'start' ? pad.l : anchor === 'end' ? W - pad.r : x(t)} y={H - rem * 0.45} fontSize={fs} fontWeight="700"
            fill="var(--c-ink)" textAnchor={anchor} aria-hidden="true">{label}</text>
        ))}

        {sel && <line x1={x(sel.t)} x2={x(sel.t)} y1={pad.t} y2={H - pad.b} stroke="var(--c-ink-soft)" strokeOpacity=".5" strokeWidth="1.5" aria-hidden="true" />}

        <g aria-hidden="true">{segs('dia', bottomLevel)}{segs('sys', topLevel)}</g>

        <g aria-hidden="true">
          {points.map((p) => {
            const on = p.key === selectedKey
            const r = (on ? d * 1.35 : d) / 2
            return (
              <g key={p.key}>
                <rect x={x(p.t) - r} y={y(p.dia) - r} width={r * 2} height={r * 2} rx={r * 0.3} fill={col(bottomLevel(p.dia))} stroke="var(--c-card)" strokeWidth="2" />
                <circle cx={x(p.t)} cy={y(p.sys)} r={r} fill={col(topLevel(p.sys))} stroke="var(--c-card)" strokeWidth="2" />
                {(showNums || on) && (
                  <>
                    <text x={x(p.t)} y={y(p.sys) - r - rem * 0.3} fontSize={fs} fontWeight="800" fill="var(--c-ink)" textAnchor="middle"
                      stroke="var(--c-card)" strokeWidth={rem * 0.22} paintOrder="stroke">{p.sys}</text>
                    <text x={x(p.t)} y={y(p.dia) + r + rem * 0.3} dy="0.75em" fontSize={fs} fontWeight="800" fill="var(--c-ink)" textAnchor="middle"
                      stroke="var(--c-card)" strokeWidth={rem * 0.22} paintOrder="stroke">{p.dia}</text>
                  </>
                )}
              </g>
            )
          })}
        </g>
      </svg>
    </div>
  )
}

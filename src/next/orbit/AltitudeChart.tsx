import { useLayoutEffect, useRef, useState } from 'react'

import { type AltitudePoint, monthYear, plotModel } from './altitude'
import styles from './orbit.module.css'

/** The chart's height never changes, so the tab does not shift when the data arrives (#169). */
export const CHART_HEIGHT = 220
const DEFAULT_WIDTH = 420
const PAD = { left: 46, right: 10, top: 10, bottom: 24 } as const
const X_TICKS = 5

interface AltitudeChartProps {
  points: readonly AltitudePoint[]
  /** The newest point is the live element set: joined to the line across the unfinished month. */
  joinLast?: boolean

  /** What the chart says in words, for a screen reader (`describeSeries`). */
  summary: string
}

/** A year's start for the axis, or the series' own start when it spans under two years. */
function xTicks(first: number, last: number): number[] {
  const span = last - first
  const startYear = new Date(first).getUTCFullYear()
  const endYear = new Date(last).getUTCFullYear()
  const years = endYear - startYear
  if (years < 2) {
    return Array.from({ length: X_TICKS }, (_, i) => first + (span * i) / (X_TICKS - 1))
  }
  const every = Math.max(1, Math.ceil(years / (X_TICKS - 1)))
  const ticks: number[] = []
  for (let y = startYear + 1; y <= endYear; y += every) ticks.push(Date.UTC(y, 0, 1))
  return ticks
}

const xLabel = (t: number, spanYears: number) =>
  spanYears < 2 ? monthYear(t) : String(new Date(t).getUTCFullYear())

/**
 * The altitude over time as an SVG line (#284). Tokens only: the line is cyan (spacecraft
 * telemetry), the rules and labels are look A's ink. The text is the page's 11 px, so the SVG is
 * drawn at the width it is shown at (measured) rather than scaled, or the labels would shrink
 * with the panel on a phone. It is an image to a screen reader, with `summary` as its name; the
 * year table under it carries the same numbers.
 */
export function AltitudeChart({ points, summary, joinLast = false }: AltitudeChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(DEFAULT_WIDTH)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => {
      ro.disconnect()
    }
  }, [])

  const first = points[0]
  const last = points.at(-1)
  const plot = {
    w: Math.max(40, width - PAD.left - PAD.right),
    h: CHART_HEIGHT - PAD.top - PAD.bottom,
  }
  let body = null
  if (first && last) {
    // The scale comes from `plotModel`, from the very series drawn (and the lead's extremes
    // from `seriesExtremes` of the same array), so the axis never cuts the line.
    const model = plotModel(points, plot.w, plot.h, { joinLast })
    const t0 = first.t
    const span = Math.max(1, last.t - t0)
    const x = (t: number) => PAD.left + ((t - t0) / span) * plot.w
    const y = (v: number) =>
      PAD.top + (1 - (v - model.yLo) / Math.max(1e-9, model.yHi - model.yLo)) * plot.h
    const path = model.segments
      .map((run) =>
        run
          .map((i, n) => {
            const c = model.coords[i]
            const px = (PAD.left + (c?.x ?? 0)).toFixed(1)
            const py = (PAD.top + (c?.y ?? 0)).toFixed(1)
            return `${n === 0 ? 'M' : 'L'}${px} ${py}`
          })
          .join(''),
      )
      .join('')
    const ticks = model.ticks
    const spanYears = span / (365.25 * 86_400_000)
    const dotX = x(last.t)
    body = (
      <>
        {ticks.map((v) => (
          <g key={v}>
            <line
              className={styles.grid}
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(v)}
              y2={y(v)}
            />
            <text
              className={styles.axis}
              x={PAD.left - 6}
              y={y(v)}
              textAnchor="end"
              dominantBaseline="middle"
            >
              {v}
            </text>
          </g>
        ))}
        {xTicks(t0, last.t).map((t) => (
          <text key={t} className={styles.axis} x={x(t)} y={CHART_HEIGHT - 6} textAnchor="middle">
            {xLabel(t, spanYears)}
          </text>
        ))}
        <path className={styles.line} d={path} />
        <circle className={styles.dot} cx={dotX} cy={y(last.km)} r={3.5} />
      </>
    )
  }
  return (
    <div ref={box} className={styles.chart ?? ''}>
      <svg
        role="img"
        aria-label={summary}
        width={width}
        height={CHART_HEIGHT}
        viewBox={`0 0 ${String(width)} ${String(CHART_HEIGHT)}`}
      >
        {body}
      </svg>
    </div>
  )
}

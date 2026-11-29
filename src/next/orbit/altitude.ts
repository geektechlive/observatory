import type { HistoryRow } from '@/schemas/spaceTrackHistory'

/**
 * The altitude chart's numbers (#284). Space-Track's element sets give a mean motion, not a
 * height, so the altitude is worked out from it with Kepler's third law: the semi-major axis
 * is (mu / n^2)^(1/3) with n in radians a second, and the altitude is that less Earth's
 * equatorial radius. It is a mean altitude (the orbit is slightly elliptical and the set is one
 * moment a week), not a measurement of the height at an instant.
 */
const MU_KM3_S2 = 398_600.4418
const EARTH_RADIUS_KM = 6378.137
const SECONDS_PER_DAY = 86_400

/** Mean height above the equatorial radius, km, for a mean motion in revolutions a day. */
export function meanAltitudeKm(revPerDay: number): number {
  if (!(revPerDay > 0)) return Number.NaN
  const n = (revPerDay * 2 * Math.PI) / SECONDS_PER_DAY
  return Math.cbrt(MU_KM3_S2 / (n * n)) - EARTH_RADIUS_KM
}

export interface AltitudePoint {
  /** The element set's epoch, ms since 1970 (UTC). */
  t: number
  km: number
}

/** Epochs come without a zone; they are UTC (as `epochText` in satCatalog.ts reads them). */
const epochMs = (epoch: string): number => Date.parse(epoch.endsWith('Z') ? epoch : `${epoch}Z`)

/** One point per usable element set, oldest first. A row that cannot be read is left out. */
export function altitudeSeries(rows: readonly HistoryRow[]): AltitudePoint[] {
  const points: AltitudePoint[] = []
  for (const row of rows) {
    const t = epochMs(row[3])
    const km = meanAltitudeKm(row[4])
    if (Number.isFinite(t) && Number.isFinite(km)) points.push({ t, km })
  }
  return points.sort((a, b) => a.t - b.t)
}

/**
 * The points within `spanMs` before the newest one. A series is never emptied by it: the newest
 * point stays, so a span shorter than the weekly cadence still draws something.
 */
export function recentWindow(series: readonly AltitudePoint[], spanMs: number): AltitudePoint[] {
  const last = series.at(-1)
  if (!last) return []
  const from = last.t - spanMs
  const kept = series.filter((p) => p.t >= from)
  return kept.length > 0 ? kept : [last]
}

/** Round tick values covering [min, max], about `count` steps of 1, 2 or 5 times a power of ten. */
export function niceTicks(min: number, max: number, count: number): number[] {
  const flat = max - min < 1e-9
  const lo = flat ? min - 5 : min
  const hi = flat ? max + 5 : max
  const raw = (hi - lo) / Math.max(1, count)
  const pow = 10 ** Math.floor(Math.log10(raw))
  const f = raw / pow
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow
  const first = Math.floor(lo / step + 1e-9) * step
  const last = Math.ceil(hi / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = first; v <= last + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6)
  return ticks
}

export interface YearRow {
  year: number
  sets: number
  min: number
  max: number
  /** The year's last set. */
  last: number
}

/** The series by calendar year (UTC): how many sets, the lowest, highest and last altitude. */
export function yearRows(series: readonly AltitudePoint[]): YearRow[] {
  const byYear = new Map<number, YearRow>()
  for (const p of series) {
    const year = new Date(p.t).getUTCFullYear()
    const row = byYear.get(year)
    byYear.set(
      year,
      row
        ? {
            year,
            sets: row.sets + 1,
            min: Math.min(row.min, p.km),
            max: Math.max(row.max, p.km),
            last: p.km,
          }
        : { year, sets: 1, min: p.km, max: p.km, last: p.km },
    )
  }
  return [...byYear.values()].sort((a, b) => a.year - b.year)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "29 Oct 2026", in UTC, so it reads the same everywhere. */
export function shortDate(t: number): string {
  const d = new Date(t)
  return `${String(d.getUTCDate())} ${MONTHS[d.getUTCMonth()] ?? ''} ${String(d.getUTCFullYear())}`
}

/** "Nov 2026", in UTC: the axis label of a span under two years. */
export function monthYear(t: number): string {
  const d = new Date(t)
  return `${MONTHS[d.getUTCMonth()] ?? ''} ${String(d.getUTCFullYear())}`
}

/** The chart in one sentence, for a screen reader and for anyone who reads before they look. */
export function describeSeries(name: string, series: readonly AltitudePoint[]): string {
  const first = series[0]
  const last = series.at(-1)
  if (!first || !last) return `${name}: no element sets to draw yet.`
  const { min, max } = seriesExtremes(series)
  return (
    `${name} mean altitude from ${shortDate(first.t)} to ${shortDate(last.t)}: ` +
    `about ${String(Math.round(last.km))} km at the latest element set, ` +
    `between about ${String(Math.round(min))} km and ${String(Math.round(max))} km over these ` +
    `${String(series.length)} sets. Space-Track.org.`
  )
}

/** The lowest and highest altitude of a series (NaN for none). The chart and the lead both use it. */
export function seriesExtremes(series: readonly AltitudePoint[]): { min: number; max: number } {
  if (series.length === 0) return { min: Number.NaN, max: Number.NaN }
  let min = Infinity
  let max = -Infinity
  for (const p of series) {
    if (p.km < min) min = p.km
    if (p.km > max) max = p.km
  }
  return { min, max }
}

/** A hole this long between two sets breaks the line (weekly sets are at most 10.5 days apart). */
export const GAP_BREAK_MS = 21 * 86_400_000
const Y_STEPS = 4

export interface PlotModel {
  /** Round axis values, covering the series' lowest and highest. */
  ticks: number[]
  yLo: number
  yHi: number
  /** One per point, in the plot box (0 to width, 0 to height; y grows downward). */
  coords: { x: number; y: number }[]
  /** Runs of point indexes drawn as one line each; a hole of `GAP_BREAK_MS` starts a new run. */
  segments: number[][]
}

/**
 * Where each point goes. The axis is scaled to the series it is given, so the lead's extremes
 * (`seriesExtremes` of the same array) and the line agree; nothing is cut off by the axis.
 */
export function plotModel(
  series: readonly AltitudePoint[],
  width: number,
  height: number,
  /**
   * `joinLast`: the newest point is the live element set, which follows the history across the
   * month that is not finished yet (the history only has completed months). That is not a hole,
   * so it joins the run before it however far away.
   */
  { joinLast = false }: { joinLast?: boolean } = {},
): PlotModel {
  const first = series[0]
  const last = series.at(-1)
  if (!first || !last) return { ticks: [], yLo: 0, yHi: 0, coords: [], segments: [] }
  const { min, max } = seriesExtremes(series)
  const ticks = niceTicks(min, max, Y_STEPS)
  const yLo = ticks[0] ?? min
  const yHi = ticks.at(-1) ?? max
  const span = Math.max(1, last.t - first.t)
  const coords = series.map((p) => ({
    x: series.length === 1 ? width / 2 : ((p.t - first.t) / span) * width,
    y: (1 - (p.km - yLo) / Math.max(1e-9, yHi - yLo)) * height,
  }))
  const segments: number[][] = []
  series.forEach((p, i) => {
    const prev = series[i - 1]
    const run = segments.at(-1)
    const joinsLive = joinLast && i === series.length - 1
    if (!run || !prev || (p.t - prev.t >= GAP_BREAK_MS && !joinsLive)) segments.push([i])
    else run.push(i)
  })
  return { ticks, yLo, yHi, coords, segments }
}

/** The NORAD catalogue number in a TLE's first line (columns 3 to 7). */
export const tleNoradId = (line1: string): string => line1.slice(2, 7).trim()

/** The mean motion in a TLE's second line (columns 53 to 63), revolutions a day; NaN if unreadable. */
export const tleMeanMotion = (line2: string): number => Number.parseFloat(line2.slice(52, 63))

/** The epoch in a TLE's first line (columns 19 to 32: two-digit year, day of year), ms UTC; NaN if unreadable. */
export function tleEpochMs(line1: string): number {
  const yy = Number.parseInt(line1.slice(18, 20), 10)
  const day = Number.parseFloat(line1.slice(20, 32))
  if (!Number.isFinite(yy) || !Number.isFinite(day)) return Number.NaN
  const year = yy < 57 ? 2000 + yy : 1900 + yy
  return Date.UTC(year, 0, 1) + (day - 1) * 86_400_000
}

/** The altitude from a live TLE, the same way as from a history row; null when it cannot be read. */
export function liveAltitude(
  line1: string,
  line2: string,
): { noradId: string; point: AltitudePoint } | null {
  const noradId = tleNoradId(line1)
  const t = tleEpochMs(line1)
  const km = meanAltitudeKm(tleMeanMotion(line2))
  if (noradId === '' || !Number.isFinite(t) || !Number.isFinite(km)) return null
  return { noradId, point: { t, km } }
}

/** The series with the live point as its newest, when it is newer than the history's last. */
export function appendLive(
  series: readonly AltitudePoint[],
  live: AltitudePoint | undefined,
): AltitudePoint[] {
  const last = series.at(-1)
  if (!live || (last && live.t <= last.t)) return [...series]
  return [...series, live]
}

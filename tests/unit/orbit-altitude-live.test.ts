/**
 * The altitude chart's live end and its scale (#284): the latest element set the site already
 * fetches (the ISS's from `/api/iss-tle`, Hubble's and Tiangong's from `/api/satellites`) worked
 * out with the same formula as the history and appended as the newest point, and one model that
 * scales the axis, the line and the lead from the same series so they cannot disagree.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  altitudeSeries,
  appendLive,
  liveAltitude,
  meanAltitudeKm,
  monthYear,
  plotModel,
  recentWindow,
  seriesExtremes,
  tleEpochMs,
  tleMeanMotion,
  tleNoradId,
} from '@/next/orbit/altitude'
import { SpaceTrackHistorySchema } from '@/schemas/spaceTrackHistory'

const payload = SpaceTrackHistorySchema.parse(
  JSON.parse(
    readFileSync(join(__dirname, 'fixtures', 'spacetrack', 'history-payload.json'), 'utf8'),
  ),
)
const iss = payload.objects.find((o) => o.noradId === '25544')
if (!iss) throw new Error('fixture has no ISS')

const DAY = 86_400_000

describe('the latest element set the site already fetches', () => {
  // The ISS's and Hubble's TLEs from production, recorded 2026-11-29 (`/api/iss-tle`, `/api/satellites`).
  const issLine1 = '1 25544U 98067A   26332.87866778  .00004847  00000+0  93977-4 0  9994'
  const issLine2 = '2 25544  51.6313 205.0615 0007434  75.4530 284.7282 15.49647047597283'
  const hstLine1 = '1 20580U 90037B   26333.19321755  .00005702  00000+0  16941-3 0  9991'

  it('reads the NORAD id, the epoch (UTC) and the mean motion out of the two lines', () => {
    expect(tleNoradId(issLine1)).toBe('25544')
    expect(tleNoradId(hstLine1)).toBe('20580')
    // Day 332.87866778 of 2026 is 28 November, about 21:05 UTC.
    const at = new Date(tleEpochMs(issLine1))
    expect([at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()]).toEqual([2026, 10, 28])
    expect(at.getUTCHours()).toBe(21)
    expect(tleMeanMotion(issLine2)).toBeCloseTo(15.49647047, 8)
  })

  it('works out the same altitude from a TLE as from an element-set row', () => {
    const live = liveAltitude(issLine1, issLine2)
    expect(live?.noradId).toBe('25544')
    expect(live?.point.km).toBeCloseTo(meanAltitudeKm(15.49647047), 6)
    expect(live?.point.km).toBeGreaterThan(400)
    expect(live?.point.km).toBeLessThan(425)
  })

  it('has no answer for lines it cannot read', () => {
    expect(liveAltitude('nonsense', 'nonsense')).toBeNull()
    const bad = '2 25544  51.6313 205.0615 0007434  75.4530 284.7282 xx.xxxxxxxx'
    expect(liveAltitude(issLine1, bad)).toBeNull()
  })

  it('appends it as the newest point only when it is newer than the history', () => {
    const series = altitudeSeries(iss.rows)
    const last = series.at(-1)?.t ?? 0
    const newer = { t: last + DAY, km: 419 }
    expect(appendLive(series, newer).at(-1)).toEqual(newer)
    expect(appendLive(series, newer)).toHaveLength(series.length + 1)
    expect(appendLive(series, { t: last - 1, km: 400 })).toEqual(series)
    expect(appendLive(series, undefined)).toEqual(series)
    expect(appendLive([], newer)).toEqual([newer])
  })
})

describe('plotModel: one source for the axis, the line and the lead', () => {
  const series = altitudeSeries(iss.rows)
  const W = 300
  const H = 160

  it('puts every plotted point inside the plot box', () => {
    const m = plotModel(series, W, H)
    expect(m.coords).toHaveLength(series.length)
    for (const c of m.coords) {
      expect(c.x).toBeGreaterThanOrEqual(0)
      expect(c.x).toBeLessThanOrEqual(W)
      expect(c.y).toBeGreaterThanOrEqual(0)
      expect(c.y).toBeLessThanOrEqual(H)
    }
  })

  it('scales the axis to the plotted series: the ticks cover its lowest and highest', () => {
    const m = plotModel(series, W, H)
    const { min, max } = seriesExtremes(series)
    expect(m.ticks[0]).toBeLessThanOrEqual(min)
    expect(m.ticks.at(-1)).toBeGreaterThanOrEqual(max)
  })

  it('gives the lead the extremes the chart is scaled to, over any window', () => {
    for (const span of [90 * DAY, 2 * 365 * DAY, Number.POSITIVE_INFINITY]) {
      const shown = recentWindow(series, span)
      const { min, max } = seriesExtremes(shown)
      const m = plotModel(shown, W, H)
      expect(min).toBe(Math.min(...shown.map((p) => p.km)))
      expect(max).toBe(Math.max(...shown.map((p) => p.km)))
      expect(m.yLo).toBeLessThanOrEqual(min)
      expect(m.yHi).toBeGreaterThanOrEqual(max)
      // The lowest and highest points are drawn: none is cut off by the axis.
      const ys = m.coords.map((c) => c.y)
      expect(Math.max(...ys)).toBeLessThanOrEqual(H)
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(0)
    }
  })

  it('keeps one line while the sets are weekly, and breaks it across a hole of 3 weeks or more', () => {
    const weekly = Array.from({ length: 6 }, (_, i) => ({ t: i * 7 * DAY, km: 410 + i }))
    expect(plotModel(weekly, W, H).segments).toEqual([[0, 1, 2, 3, 4, 5]])
    const holed = [
      ...weekly.slice(0, 3),
      ...weekly.slice(3).map((p) => ({ ...p, t: p.t + 40 * DAY })),
    ]
    expect(plotModel(holed, W, H).segments).toEqual([
      [0, 1, 2],
      [3, 4, 5],
    ])
  })

  it('joins the live point to the line across the unfinished month, but not across a real hole', () => {
    // History ends with the last completed month, so the live set sits a month on: not a hole.
    const weekly = Array.from({ length: 4 }, (_, i) => ({ t: i * 7 * DAY, km: 410 + i }))
    const live = { t: 3 * 7 * DAY + 30 * DAY, km: 412 }
    const withLive = [...weekly, live]
    expect(plotModel(withLive, W, H).segments).toEqual([[0, 1, 2, 3], [4]])
    expect(plotModel(withLive, W, H, { joinLast: true }).segments).toEqual([[0, 1, 2, 3, 4]])
    // A hole inside the history still breaks, with the live point joined to the run before it.
    const holed = [{ t: 0, km: 410 }, { t: 60 * DAY, km: 411 }, live]
    expect(plotModel(holed, W, H, { joinLast: true }).segments).toEqual([[0], [1, 2]])
  })

  it('labels the axis of a short span by month and year, whatever the day of the month', () => {
    expect(monthYear(Date.UTC(2025, 0, 1))).toBe('Jan 2025')
    expect(monthYear(Date.UTC(2026, 10, 28))).toBe('Nov 2026')
    expect(monthYear(Date.UTC(2026, 9, 9))).toBe('Oct 2026')
  })

  it('copes with one point and none', () => {
    expect(plotModel([{ t: 5, km: 410 }], W, H).coords).toHaveLength(1)
    expect(plotModel([], W, H)).toMatchObject({ coords: [], segments: [] })
    const { min, max } = seriesExtremes([])
    expect(Number.isNaN(min) && Number.isNaN(max)).toBe(true)
  })
})

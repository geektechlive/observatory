/**
 * The ISS altitude chart's numbers (#284): a mean altitude from each weekly element set's mean
 * motion (Kepler's third law), the series the chart draws, and the sentence and year table that
 * say the same in words. The payload is a thinned copy of the real one (recorded from production
 * 2026-11-29, `fixtures/spacetrack/history-payload.json`).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  altitudeSeries,
  describeSeries,
  meanAltitudeKm,
  niceTicks,
  recentWindow,
  yearRows,
} from '@/next/orbit/altitude'
import { SpaceTrackHistorySchema } from '@/schemas/spaceTrackHistory'

const payload = SpaceTrackHistorySchema.parse(
  JSON.parse(
    readFileSync(join(__dirname, 'fixtures', 'spacetrack', 'history-payload.json'), 'utf8'),
  ),
)
const iss = payload.objects.find((o) => o.noradId === '25544')
if (!iss) throw new Error('fixture has no ISS')

describe('meanAltitudeKm', () => {
  it('turns revolutions a day into a height above the equatorial radius', () => {
    // The ISS's 2026-10-29 set and its 2016-01-01 set, worked by hand from Kepler's third law.
    expect(meanAltitudeKm(15.49096712)).toBeCloseTo(419.37, 1)
    expect(meanAltitudeKm(15.55191287)).toBeCloseTo(401.6, 1)
  })

  it('is lower for a faster orbit', () => {
    expect(meanAltitudeKm(16)).toBeLessThan(meanAltitudeKm(15))
  })

  it('has no answer for a mean motion that is not a positive number', () => {
    expect(Number.isNaN(meanAltitudeKm(0))).toBe(true)
    expect(Number.isNaN(meanAltitudeKm(-3))).toBe(true)
    expect(Number.isNaN(meanAltitudeKm(Number.NaN))).toBe(true)
  })
})

describe('altitudeSeries', () => {
  const series = altitudeSeries(iss.rows)

  it('reads each epoch as UTC (the rows carry no zone) and sorts by time', () => {
    expect(series[0]?.t).toBe(Date.UTC(2016, 0, 1, 5, 11, 29, 999))
    for (let i = 1; i < series.length; i++) {
      expect(series[i]?.t).toBeGreaterThan(series[i - 1]?.t ?? Infinity)
    }
  })

  it('has the real range, between 400 and 425 km for the station', () => {
    const km = series.map((p) => p.km)
    expect(Math.min(...km)).toBeGreaterThan(400)
    expect(Math.max(...km)).toBeLessThan(425)
  })

  it('drops a row whose epoch or mean motion cannot be used', () => {
    const bad = [
      ...iss.rows.slice(0, 2),
      ['ISS', '25544', '1998-067A', 'not a date', 15.5, 0, 0, 0, 0, 0, 0, 0, 0],
      ['ISS', '25544', '1998-067A', '2020-01-01T00:00:00', 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ] as typeof iss.rows
    expect(altitudeSeries(bad)).toHaveLength(2)
  })
})

describe('recentWindow', () => {
  const series = altitudeSeries(iss.rows)
  const last = series.at(-1)?.t ?? 0

  it('keeps the points within the span before the newest one', () => {
    const w = recentWindow(series, 2 * 365 * 86_400_000)
    expect(w.length).toBeGreaterThan(0)
    expect(w.length).toBeLessThan(series.length)
    expect(w[0]?.t).toBeGreaterThanOrEqual(last - 2 * 365 * 86_400_000)
  })

  it('never returns an empty series for a short one', () => {
    expect(recentWindow(series, 1)).toEqual(series.slice(-1))
    expect(recentWindow([], 1)).toEqual([])
  })
})

describe('niceTicks', () => {
  it('spans the range with round numbers', () => {
    expect(niceTicks(401.6, 422.2, 5)).toEqual([400, 405, 410, 415, 420, 425])
    expect(niceTicks(352.9, 397, 5)).toEqual([350, 360, 370, 380, 390, 400])
  })

  it('handles a flat series', () => {
    const t = niceTicks(410, 410, 5)
    expect(t[0]).toBeLessThan(410)
    expect(t.at(-1)).toBeGreaterThan(410)
  })
})

describe('yearRows and describeSeries', () => {
  const series = altitudeSeries(iss.rows)

  it('summarises each calendar year: the lowest, highest and last altitude', () => {
    const rows = yearRows(series)
    expect(rows[0]?.year).toBe(2016)
    expect(rows.at(-1)?.year).toBe(2026)
    for (const r of rows) {
      expect(r.min).toBeLessThanOrEqual(r.max)
      expect(r.sets).toBeGreaterThan(0)
    }
  })

  it('says what the chart shows in one sentence, with its dates and the source', () => {
    const text = describeSeries('ISS', series)
    expect(text).toContain('ISS')
    expect(text).toContain('2016')
    expect(text).toContain('2026')
    expect(text).toMatch(/\d{3} km/)
  })

  it('has a plain sentence for no data', () => {
    expect(describeSeries('ISS', [])).toMatch(/no element sets/i)
  })
})

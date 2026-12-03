/**
 * The browser's own Sun and Moon times (#381) against real USNO answers, pinned in
 * tests/unit/fixtures/usno-*.json (fetched 2026-12-02 from aa.usno.navy.mil/api/rstt/oneday).
 * Tolerance: 2 minutes on every time, 2 points on the illuminated percentage. Runs under any
 * TZ: the compute takes the offset as an argument and never reads the machine's zone.
 */
import { describe, expect, it } from 'vitest'

import { nextPhases } from '@/lib/moonPhases'
import { computeSunMoon, formatLocal, localSunTransit } from '@/lib/sunMoonCompute'
import { SunMoonSchema } from '@/schemas/sunMoon'

import lat20Tz5 from './fixtures/usno-20n90e-2026-12-01-tz5.json'
import lat20Tz7 from './fixtures/usno-20n90e-2026-12-01-tz7.json'
import arcticJun from './fixtures/usno-70n-2026-06-21.json'
import arcticDec from './fixtures/usno-70n-2026-12-21.json'
import apia from './fixtures/usno-apia-2026-12-02.json'
import auckland from './fixtures/usno-auckland-2026-12-02.json'
import chicago from './fixtures/usno-chi-2026-12-02.json'
import chicagoJan from './fixtures/usno-chi-2027-01-15.json'
import greenwich from './fixtures/usno-greenwich-2026-12-02.json'
import nyc from './fixtures/usno-nyc-2026-06-21.json'
import sydney from './fixtures/usno-sydney-2026-12-07.json'
import sydneyNewTz0 from './fixtures/usno-sydney-2026-12-09-tz0.json'
import sydneyNewTz11 from './fixtures/usno-sydney-2026-12-09-tz11.json'
import tokyoFull from './fixtures/usno-tokyo-2026-12-24.json'
import tokyo from './fixtures/usno-tokyo-2026-12-26.json'

interface Usno {
  geometry: { coordinates: number[] }
  properties: {
    data: {
      tz: number
      curphase: string
      fracillum: string
      sundata: { phen: string; time: string | null }[]
      moondata: { phen: string; time: string | null }[]
    }
  }
}

const TOLERANCE_MIN = 2

function minutesOf(hhmm: string | null): number | null {
  if (hhmm === null) return null
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Distance between two clock times, wrapping midnight. */
function gap(a: string, b: string): number {
  const d = Math.abs((minutesOf(a) ?? 0) - (minutesOf(b) ?? 0))
  return Math.min(d, 1440 - d)
}

function usnoTime(rows: { phen: string; time: string | null }[], phen: string): string | null {
  return rows.find((r) => r.phen === phen && r.time !== null)?.time ?? null
}

function run(raw: Usno, date: string) {
  const [lon = 0, lat = 0] = raw.geometry.coordinates
  const d = raw.properties.data
  return { got: computeSunMoon({ lat, lon, tz: d.tz, date }), want: d }
}

function expectWithin(label: string, got: string | null, want: string | null) {
  if (want === null) {
    expect(got, `${label} should be absent`).toBeNull()
    return
  }
  expect(got, `${label} should be present (USNO ${want})`).not.toBeNull()
  expect(gap(got ?? '', want), `${label}: ${got ?? 'null'} vs USNO ${want}`).toBeLessThanOrEqual(
    TOLERANCE_MIN,
  )
}

const CASES = [
  ['Chicago, 2 Dec 2026', chicago, '2026-12-02'],
  ['Greenwich, 2 Dec 2026', greenwich, '2026-12-02'],
  ['New York, 21 Jun 2026', nyc, '2026-06-21'],
  ['Sydney, 7 Dec 2026', sydney, '2026-12-07'],
  ['Tokyo, 26 Dec 2026', tokyo, '2026-12-26'],
  // curphase on the principal-phase days (USNO: "New Moon", "Full Moon", "Third Quarter"), and
  // the same place on neighbouring offsets, where noon falls at a different instant.
  ['Sydney, 9 Dec 2026 (tz 11, New Moon)', sydneyNewTz11, '2026-12-09'],
  ['Sydney, 9 Dec 2026 (tz 0, New Moon)', sydneyNewTz0, '2026-12-09'],
  ['Tokyo, 24 Dec 2026 (Full Moon)', tokyoFull, '2026-12-24'],
  ['20N 90E, 1 Dec 2026 (tz 5, Third Quarter)', lat20Tz5, '2026-12-01'],
  ['20N 90E, 1 Dec 2026 (tz 7, Waning Gibbous)', lat20Tz7, '2026-12-01'],
  // A zone 13 hours ahead: the Sun's transit must stay on the local day.
  ['Auckland, 2 Dec 2026 (tz 13)', auckland, '2026-12-02'],
  // A zone far from its longitude (Samoa keeps UTC+13 at 171.76W): the transit must be the local
  // day's own, not the next one's.
  ['Apia, 2 Dec 2026 (tz 13, lon -171.76)', apia, '2026-12-02'],
  // A boundary: First Quarter falls later that day, illumination is 49%, USNO says Waxing Crescent.
  ['Chicago, 15 Jan 2027 (49%, quarter later that day)', chicagoJan, '2027-01-15'],
] as const

describe('computeSunMoon against pinned USNO answers', () => {
  it.each(CASES)('%s: every Sun time is within two minutes', (_name, raw, date) => {
    const { got, want } = run(raw, date)
    expectWithin('sun rise', got.sun.rise, usnoTime(want.sundata, 'Rise'))
    expectWithin('sun set', got.sun.set, usnoTime(want.sundata, 'Set'))
    expectWithin('sun transit', got.sun.transit, usnoTime(want.sundata, 'Upper Transit'))
    expectWithin('civil begin', got.sun.civilBegin, usnoTime(want.sundata, 'Begin Civil Twilight'))
    expectWithin('civil end', got.sun.civilEnd, usnoTime(want.sundata, 'End Civil Twilight'))
  })

  it.each(CASES)('%s: Moon rise and set are within two minutes', (_name, raw, date) => {
    const { got, want } = run(raw, date)
    expectWithin('moon rise', got.moon.rise, usnoTime(want.moondata, 'Rise'))
    expectWithin('moon set', got.moon.set, usnoTime(want.moondata, 'Set'))
  })

  it.each(CASES)('%s: illuminated percentage is within 2 points', (_name, raw, date) => {
    const { got, want } = run(raw, date)
    expect(Math.abs(got.fracIllum - parseInt(want.fracillum, 10))).toBeLessThanOrEqual(2)
  })

  it.each(CASES)('%s: the phase name matches USNO', (_name, raw, date) => {
    const { got, want } = run(raw, date)
    expect(got.curPhase).toBe(want.curphase)
  })

  it('answers in the endpoint schema and says it was computed', () => {
    const { got } = run(chicago, '2026-12-02')
    expect(SunMoonSchema.parse(got).computed).toBe(true)
  })

  it('names the closest principal phase and its local date and time', () => {
    const { got } = run(chicago, '2026-12-02')
    expect(got.closestPhase?.phase).toBe('Last Quarter')
    expect(got.closestPhase?.date).toBe('2026-12-01')
    expect(gap(got.closestPhase?.time ?? '', '00:08')).toBeLessThanOrEqual(TOLERANCE_MIN)
  })
})

describe('computeSunMoon where the Sun does not rise or set', () => {
  it('midnight sun at 70N in June: no Sun rise or set or civil twilight, a transit', () => {
    const { got, want } = run(arcticJun, '2026-06-21')
    expect(got.sun.rise).toBeNull()
    expect(got.sun.set).toBeNull()
    expect(got.sun.civilBegin).toBeNull()
    expect(got.sun.civilEnd).toBeNull()
    expectWithin('sun transit', got.sun.transit, usnoTime(want.sundata, 'Upper Transit'))
  })

  it('midnight sun at 70N in June: the Moon still rises and sets', () => {
    const { got, want } = run(arcticJun, '2026-06-21')
    // USNO lists two sets that day; the endpoint (and so this) reports the first.
    expectWithin('moon set', got.moon.set, usnoTime(want.moondata, 'Set'))
    expectWithin('moon rise', got.moon.rise, usnoTime(want.moondata, 'Rise'))
  })

  it('polar night at 70N in December: no Sun rise or set, civil twilight still comes and goes', () => {
    const { got, want } = run(arcticDec, '2026-12-21')
    expect(got.sun.rise).toBeNull()
    expect(got.sun.set).toBeNull()
    expectWithin('civil begin', got.sun.civilBegin, usnoTime(want.sundata, 'Begin Civil Twilight'))
    expectWithin('civil end', got.sun.civilEnd, usnoTime(want.sundata, 'End Civil Twilight'))
  })

  it('the Moon above the horizon all day at 70N has no rise or set', () => {
    const { got } = run(arcticDec, '2026-12-21')
    expect(got.moon.rise).toBeNull()
    expect(got.moon.set).toBeNull()
  })
})

describe('computeSunMoon edges', () => {
  it('a time at 23:59:40 stays on its own day: 23:59, never 00:00 of the computed day', () => {
    expect(formatLocal(Date.UTC(2026, 11, 2, 23, 59, 40), 0)).toBe('23:59')
    expect(formatLocal(Date.UTC(2026, 11, 2, 10, 59, 40), 0)).toBe('11:00')
  })

  it('the phase walk ends on a NaN date (the hang behind a bad input)', () => {
    // Before the fix this call never returned. A synchronous loop cannot be timed out by
    // vitest, so the guard is this bounded answer, not a per-test timeout.
    expect(nextPhases(Number.NaN, 8)).toEqual([])
  })

  it('the 70N answers carry USNO phase names too, so all 15 pinned answers are compared', () => {
    expect(run(arcticJun, '2026-06-21').got.curPhase).toBe('Waxing Crescent')
    expect(run(arcticDec, '2026-12-21').got.curPhase).toBe('Waxing Gibbous')
  })

  it('finds the transit inside the local day where the zone is far from the longitude', () => {
    // HH:MM cannot show the day, so check the instant: Samoa, UTC+13 at 171.76W.
    const startMs = Date.UTC(2026, 11, 2) - 13 * 3_600_000
    const transit = localSunTransit(startMs, 13, -171.76)
    expect(transit).toBeGreaterThanOrEqual(startMs)
    expect(transit).toBeLessThan(startMs + 86_400_000)
  })

  it('keeps the Sun transit on the local day in a zone 13 hours ahead', () => {
    const got = computeSunMoon({ lat: -36.85, lon: 174.76, tz: 13, date: '2026-12-02' })
    // Local solar noon in Auckland in early December is about 13:10 NZDT.
    const [h = 0, m = 0] = (got.sun.transit ?? '').split(':').map(Number)
    expect(h * 60 + m).toBeGreaterThan(12 * 60 + 40)
    expect(h * 60 + m).toBeLessThan(13 * 60 + 40)
  })

  it.each([
    ['a malformed date', { lat: 0, lon: 0, tz: 0, date: 'tomorrow' }],
    ['an impossible date', { lat: 0, lon: 0, tz: 0, date: '2026-13-45' }],
    ['a zone past +14', { lat: 0, lon: 0, tz: 99, date: '2026-12-02' }],
    ['a latitude past the pole', { lat: 123, lon: 0, tz: 0, date: '2026-12-02' }],
    ['a NaN longitude', { lat: 0, lon: Number.NaN, tz: 0, date: '2026-12-02' }],
  ])(
    'throws rather than answering NaN, or spinning, for %s',
    (_name, query) => {
      // A bad input once hung the run: nextPhases looped on a NaN date for ever (#381). The
      // timeout keeps a regression a failure, not an hour of CPU holding the shared test lock.
      expect(() => computeSunMoon(query)).toThrow(RangeError)
    },
    5000,
  )
})

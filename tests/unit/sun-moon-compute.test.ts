/**
 * The browser's own Sun and Moon times (#381) against real USNO answers, pinned in
 * tests/unit/fixtures/usno-*.json (fetched 2026-12-02 from aa.usno.navy.mil/api/rstt/oneday).
 * Tolerance: 2 minutes on every time, 2 points on the illuminated percentage. Runs under any
 * TZ: the compute takes the offset as an argument and never reads the machine's zone.
 */
import { describe, expect, it } from 'vitest'

import { computeSunMoon } from '@/lib/sunMoonCompute'
import { SunMoonSchema } from '@/schemas/sunMoon'

import arcticJun from './fixtures/usno-70n-2026-06-21.json'
import arcticDec from './fixtures/usno-70n-2026-12-21.json'
import chicago from './fixtures/usno-chi-2026-12-02.json'
import greenwich from './fixtures/usno-greenwich-2026-12-02.json'
import nyc from './fixtures/usno-nyc-2026-06-21.json'
import sydney from './fixtures/usno-sydney-2026-12-07.json'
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

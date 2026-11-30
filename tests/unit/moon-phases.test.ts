/**
 * The Moon stop's next phases (#286): Meeus, Astronomical Algorithms ch. 49 (the principal terms),
 * not a feed. USNO's one-day service names only the closest phase, and it was not answering when
 * this was written, so the list does not depend on it.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { formatPhaseTime, nextPhases, phaseJde, type PhaseName } from '@/lib/moonPhases'

const MIN = 60_000

describe('phaseJde', () => {
  it("matches Meeus's worked example: the new moon of 1977 Feb 18, 03:37:42 TD", () => {
    // Meeus example 49.a: k = -283, JDE 2443192.65118. The terms left out (the planetary ones and the smallest periodic ones) came to 61 s here.
    expect(Math.abs(phaseJde(-283) - 2443192.65118)).toBeLessThan(90 / 86_400)
  })
})

describe('nextPhases', () => {
  const from = Date.UTC(2026, 10, 29, 12) // 2026-11-29 12:00 UTC

  it('lists the next phases in order, each after the date given', () => {
    const phases = nextPhases(from, 6)
    expect(phases).toHaveLength(6)
    for (const p of phases) expect(p.ms).toBeGreaterThan(from)
    const times = phases.map((p) => p.ms)
    expect(times).toEqual([...times].sort((a, b) => a - b))
  })

  it('runs through the four phases in their order', () => {
    const names = nextPhases(from, 8).map((p) => p.phase)
    const order = ['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter']
    const start = order.indexOf(names[0] ?? '')
    expect(start).toBeGreaterThanOrEqual(0)
    names.forEach((n, i) => {
      expect(n).toBe(order[(start + i) % 4])
    })
  })

  it('spaces them a week apart, give or take a day', () => {
    const t = nextPhases(from, 9).map((p) => p.ms)
    for (let i = 1; i < t.length; i += 1) {
      const days = ((t[i] ?? 0) - (t[i - 1] ?? 0)) / 86_400_000
      expect(days).toBeGreaterThan(6.4)
      expect(days).toBeLessThan(8.6)
    }
  })

  // Reference times: NASA GSFC, Fred Espenak, "Phases of the Moon: 2026 to 2030", UT, to the minute
  // (https://eclipse.gsfc.nasa.gov/phase/phases2001.html, read 2026-11-29). The source rounds to a
  // minute and these are the principal terms only, so two minutes is what is asserted.
  const NASA: readonly (readonly [PhaseName, number[]])[] = [
    ['Full Moon', [2026, 0, 3, 10, 3]],
    ['Last Quarter', [2026, 0, 10, 15, 48]],
    ['New Moon', [2026, 0, 18, 19, 52]],
    ['First Quarter', [2026, 0, 26, 4, 47]],
    ['Full Moon', [2026, 5, 29, 23, 57]],
    ['New Moon', [2026, 8, 11, 3, 27]],
    ['Full Moon', [2026, 10, 24, 14, 53]],
    ['Last Quarter', [2026, 11, 1, 6, 9]],
    ['New Moon', [2026, 11, 9, 0, 52]],
    ['First Quarter', [2026, 11, 17, 5, 43]],
    ['Full Moon', [2026, 11, 24, 1, 28]],
    ['Last Quarter', [2026, 11, 30, 18, 59]],
  ]

  it.each(NASA)('finds the %s of %j within two minutes of NASA’s table', (phase, at) => {
    const [y = 0, mo = 0, d = 1, h = 0, mi = 0] = at
    const want = Date.UTC(y, mo, d, h, mi)
    // Ask from two days before: the next phase listed after that must be this one.
    const found = nextPhases(want - 2 * 86_400_000, 1)[0]
    expect(found?.phase).toBe(phase)
    expect(Math.abs((found?.ms ?? 0) - want)).toBeLessThan(2 * MIN)
  })

  it('does not list a phase that has already begun', () => {
    const phases = nextPhases(from, 1)
    const again = nextPhases((phases[0]?.ms ?? 0) - 1, 1)
    expect(again[0]?.ms).toBe(phases[0]?.ms)
    expect(nextPhases(phases[0]?.ms ?? 0, 1)[0]?.ms).toBeGreaterThan(phases[0]?.ms ?? 0)
  })
})

describe.each([
  ['America/Chicago', 'Tue 24 Nov, 08:53'],
  ['Pacific/Auckland', 'Wed 25 Nov, 03:53'],
])('formatPhaseTime in %s', (zone, expected) => {
  const was = process.env['TZ']
  beforeEach(() => {
    process.env['TZ'] = zone
  })
  afterEach(() => {
    if (was === undefined) delete process.env['TZ']
    else process.env['TZ'] = was
  })

  it('writes the visitor local day and time, not UTC', () => {
    expect(new Date(0).getTimezoneOffset()).not.toBe(0)
    expect(formatPhaseTime(Date.UTC(2026, 10, 24, 14, 53))).toBe(expected)
  })
})

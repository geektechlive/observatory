import { describe, expect, it } from 'vitest'

import { createSweepClock, type SweepKey } from '@/next/opening/sweepClock'

const DAY = 86_400_000
const YEAR = 365.25 * DAY
const START_WALL = Date.UTC(2026, 10, 28, 12)
const DUR = 14_000

const KEYS: readonly SweepKey[] = [
  [0, () => Date.UTC(1977, 8, 5)],
  [0.42, () => Date.UTC(1990, 0, 1)],
  [0.7, () => Date.UTC(2016, 0, 1)],
  [0.9, (end) => end - YEAR],
  [1, (end) => end],
]

const clock = () => createSweepClock(KEYS, DUR, START_WALL)

describe('sweepClock', () => {
  it('starts on its first key and ends exactly on the wall clock', () => {
    const c = clock()
    expect(c.sim(0)).toBe(Date.UTC(1977, 8, 5))
    // End moment = the wall clock when the sweep finishes.
    expect(c.endMs).toBe(START_WALL + DUR)
    expect(c.sim(DUR)).toBe(START_WALL + DUR)
  })

  it('passes through every key at its wall fraction', () => {
    const c = clock()
    expect(c.sim(0.42 * DUR)).toBeCloseTo(Date.UTC(1990, 0, 1), -1)
    expect(c.sim(0.7 * DUR)).toBeCloseTo(Date.UTC(2016, 0, 1), -1)
    expect(c.sim(0.9 * DUR)).toBeCloseTo(c.endMs - YEAR, -1)
  })

  it('never goes backwards (monotone Fritsch-Carlson), sampled densely', () => {
    const c = clock()
    let last = -Infinity
    for (let i = 0; i <= 20_000; i += 1) {
      const sim = c.sim((i / 20_000) * DUR)
      expect(sim).toBeGreaterThanOrEqual(last)
      last = sim
    }
  })

  it('never runs past the wall clock, including the last instants', () => {
    const c = clock()
    const samples = [0, 0.5, 0.9, 0.99, 0.999, 0.9999, 1 - 1e-9, 1].map((u) => u * DUR)
    for (let i = 0; i <= 14_000; i += 1) samples.push(i)
    for (let t = DUR - 50; t <= DUR; t += 0.25) samples.push(t)
    for (const t of samples) expect(c.sim(t)).toBeLessThanOrEqual(START_WALL + t)
  })

  it('clamps to the wall clock when its curve would be ahead of it', () => {
    // A key that sits 400 ms ahead of "now" (1 s before the end sim time, 1.4 s before it by the
    // wall): float resolution hides the overshoot of a real plan, this one is large.
    const ahead = createSweepClock(
      [
        [0, () => 0],
        [0.9, (end) => end - 1000],
        [1, (end) => end],
      ],
      DUR,
      START_WALL,
    )
    for (let t = 0; t <= DUR; t += 7) expect(ahead.sim(t)).toBeLessThanOrEqual(START_WALL + t)
    expect(ahead.sim(DUR - 500)).toBe(START_WALL + DUR - 500)
    expect(ahead.rate(DUR - 500)).toBe(1000)
  })

  it('has zero speed at the end of its curve and settles at real time on the clamp', () => {
    const c = clock()
    expect(c.curve(1).slope).toBe(0)
    // The curve slows to a stop; the wall clamp then carries it at exactly one second a second.
    expect(c.rate(DUR)).toBe(1000)
    expect(c.rate(DUR - 1e-6)).toBe(1000)
  })

  it('reports a fast, falling rate through the sweep (sim ms per wall second)', () => {
    const c = clock()
    expect(c.rate(0.2 * DUR)).toBeGreaterThan(1e9)
    expect(c.rate(0.2 * DUR)).toBeGreaterThan(c.rate(0.999 * DUR) - 1)
  })

  it('is done at and after its duration, not before', () => {
    const c = clock()
    expect(c.done(DUR - 1)).toBe(false)
    expect(c.done(DUR)).toBe(true)
    expect(c.done(DUR * 3)).toBe(true)
    expect(c.sim(DUR * 3)).toBe(START_WALL + DUR * 3)
  })

  it('holds the first key before it starts and reads real time after the end', () => {
    const c = clock()
    expect(c.sim(-500)).toBe(Date.UTC(1977, 8, 5))
    expect(c.sim(DUR + 2000)).toBe(START_WALL + DUR + 2000)
  })

  it('refuses malformed keys', () => {
    const k = (u: number): SweepKey => [u, () => u]
    expect(() => createSweepClock([k(0)], DUR, START_WALL)).toThrow()
    expect(() => createSweepClock([k(0.1), k(1)], DUR, START_WALL)).toThrow()
    expect(() => createSweepClock([k(0), k(0.9)], DUR, START_WALL)).toThrow()
    expect(() => createSweepClock([k(0), k(0.5), k(0.5), k(1)], DUR, START_WALL)).toThrow()
    expect(() => createSweepClock(KEYS, 0, START_WALL)).toThrow()
  })
})

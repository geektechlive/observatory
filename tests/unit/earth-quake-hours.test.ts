import { describe, expect, it } from 'vitest'

import { quakesPerHour } from '@/next/earth/quakeLead'
import type { Quake } from '@/schemas/quakes'

const NOW = Date.parse('2026-11-30T12:00:00Z')
const HOUR = 3_600_000

const quake = (id: string, mag: number | null, hoursAgo: number): Quake => ({
  id,
  mag,
  place: `Place ${id}`,
  lat: 0,
  lon: 0,
  depthKm: 10,
  time: NOW - hoursAgo * HOUR,
  tsunami: false,
  url: '',
})

describe('quakesPerHour (#350)', () => {
  it('has 24 hourly bins, the oldest first and the latest hour last', () => {
    const bins = quakesPerHour([], NOW)
    expect(bins).toHaveLength(24)
    expect(bins.every((b) => b.count === 0 && !b.hazard)).toBe(true)
  })

  it('puts a quake in the bin of the hour it happened in', () => {
    const bins = quakesPerHour([quake('a', 3, 0.5), quake('b', 3, 0.9), quake('c', 3, 1.5)], NOW)
    expect(bins[23]?.count).toBe(2)
    expect(bins[22]?.count).toBe(1)
    expect(bins[21]?.count).toBe(0)
  })

  it('marks an hour hazard when a quake the site calls a hazard (M6, lib/severity.ts) fell in it, and only that hour', () => {
    const bins = quakesPerHour([quake('a', 6, 3.5), quake('b', 5.9, 6.5)], NOW)
    expect(bins[20]?.hazard).toBe(true)
    expect(bins[17]?.hazard).toBe(false)
    expect(bins[17]?.count).toBe(1)
  })

  it('leaves out quakes older than a day, from the future, and counts an unrated one', () => {
    const bins = quakesPerHour(
      [quake('old', 7, 25), quake('future', 7, -2), quake('unrated', null, 0.2)],
      NOW,
    )
    expect(bins.reduce((n, b) => n + b.count, 0)).toBe(1)
    expect(bins.some((b) => b.hazard)).toBe(false)
  })

  it('keeps a quake exactly 24 hours old in the oldest bin', () => {
    const bins = quakesPerHour([quake('edge', 6, 24)], NOW)
    expect(bins[0]?.count).toBe(1)
  })
})

/**
 * The Earth stop's small pure parts (#283): the Quakes tab's numbers, the arrival size, and the
 * sub-camera longitude the Climate tab shows.
 */
import { describe, expect, it, vi } from 'vitest'

import { earthArrivalPx } from '@/next/earth/earthArrival'
import { onEarthFacing, setEarthFacing } from '@/next/earth/earthFacing'
import { quakeLead } from '@/next/earth/quakeLead'
import type { Quake } from '@/schemas/quakes'

const NOW = Date.parse('2026-11-28T12:00:00Z')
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

describe('quakeLead', () => {
  it('counts the last 24 hours, the M4.5 and up, and names the strongest', () => {
    const lead = quakeLead(
      [quake('a', 3.1, 1), quake('b', 5.2, 5), quake('c', 4.5, 23), quake('d', 7.9, 25)],
      NOW,
    )
    expect(lead.recent).toBe(3)
    expect(lead.notable).toBe(2)
    expect(lead.strongest?.id).toBe('b')
  })

  it('has no strongest when nothing is rated or nothing is recent', () => {
    expect(quakeLead([], NOW)).toEqual({ recent: 0, notable: 0, strongest: null })
    expect(quakeLead([quake('a', null, 1)], NOW).strongest).toBeNull()
    expect(quakeLead([quake('a', 6, 30)], NOW).recent).toBe(0)
  })
})

describe('earthArrivalPx', () => {
  it('is the spec still on a desktop and on a phone', () => {
    expect(earthArrivalPx(1440)).toBe(200)
    expect(earthArrivalPx(900)).toBe(200)
    expect(earthArrivalPx(899)).toBe(67)
    expect(earthArrivalPx(390)).toBe(67)
  })
})

describe('earthFacing', () => {
  it('tells a late listener where Earth faces now, rounds to a tenth, and skips repeats', () => {
    setEarthFacing(12.34)
    const heard = vi.fn()
    const off = onEarthFacing(heard)
    expect(heard).toHaveBeenLastCalledWith(12.3)
    setEarthFacing(12.31)
    expect(heard).toHaveBeenCalledTimes(1)
    setEarthFacing(40)
    expect(heard).toHaveBeenLastCalledWith(40)
    off()
    setEarthFacing(50)
    expect(heard).toHaveBeenCalledTimes(2)
  })
})

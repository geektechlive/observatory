/**
 * The Earth stop's Quakes tab says each thing once (#350): the strongest quake is named in the
 * table and not again in the lead or in a second list, and the approved hourly chart is there.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useDestination } from '@/next/destination/destinationStore'
import { QuakesTab } from '@/next/earth/tabs/QuakesTab'
import type { QuakesResponse } from '@/schemas/quakes'

const NOW = new Date('2026-11-30T12:00:00Z')
const HOUR = 3_600_000

const quakes = vi.hoisted(() => ({
  data: undefined as QuakesResponse | undefined,
  isLoading: false,
  error: null as Error | null,
}))
vi.mock('@/hooks/useQuakes', () => ({ useQuakes: () => quakes }))
vi.mock('@/hooks/useNow', () => ({ useNow: () => NOW }))
vi.mock('@/hooks/useAftershocks', () => ({
  useAftershocks: () => ({ data: undefined, isLoading: false, error: null }),
}))

afterEach(() => {
  cleanup()
  quakes.data = undefined
  useDestination.setState({ at: null, tab: null, expanded: false })
})

const quake = (id: string, mag: number | null, hoursAgo: number) => ({
  id,
  mag,
  place: `Place ${id}`,
  lat: 0,
  lon: 0,
  depthKm: 12,
  time: NOW.getTime() - hoursAgo * HOUR,
  tsunami: false,
  url: `https://earthquake.usgs.gov/earthquakes/eventpage/${id}`,
})
const answer = (list: QuakesResponse['quakes']) => {
  quakes.data = { updatedAt: NOW.toISOString(), quakes: list }
}

describe('QuakesTab', () => {
  it('names the strongest quake once, in the table, and not in the lead', () => {
    answer([quake('big', 6.8, 2), quake('mid', 5.1, 5), quake('small', 3, 1)])
    render(<QuakesTab />)

    expect(screen.getAllByText(/Place big/)).toHaveLength(1)
    // The lead still gives its magnitude as a number, without the place.
    const lead = document.querySelector<HTMLElement>('[data-lead]')
    expect(lead).not.toBeNull()
    if (lead) expect(within(lead).getByText('M6.8')).toBeTruthy()
  })

  it('draws the hourly chart: 24 bars, an M6 hour marked, with the approved caption', () => {
    answer([quake('big', 6.8, 2.5), quake('small', 3, 1.5), quake('small2', 3, 1.6)])
    render(<QuakesTab />)

    const chart = screen.getByRole('img', { name: /quakes per hour/i })
    const bars = chart.querySelectorAll('[data-hour]')
    expect(bars).toHaveLength(24)
    expect(chart.querySelectorAll('[data-hazard]')).toHaveLength(1)
    expect(
      screen.getByText(/Quakes per hour, last 24 hours\. Red: an M6 or bigger in that hour\./),
    ).toBeTruthy()
  })

  it('marks a zero-count hour as empty so it reads differently from a one-quake hour', () => {
    answer([quake('a', 3, 1.5), quake('b', 3, 5.5), quake('c', 3, 5.6)])
    render(<QuakesTab />)

    const chart = screen.getByRole('img', { name: /quakes per hour/i })
    // Two hours have quakes; the other 22 are empty and are drawn as a hairline, not a bar.
    expect(chart.querySelectorAll('[data-hour]:not([data-empty])')).toHaveLength(2)
    expect(chart.querySelectorAll('[data-empty]')).toHaveLength(22)
  })

  it('does not list the four strongest again above the table', () => {
    answer([quake('big', 6.8, 2), quake('mid', 5.1, 5)])
    render(<QuakesTab />)

    expect(screen.queryByText(/Seismic, 24 h/i)).toBeNull()
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3)
  })

  it('draws no chart when there is no answer yet', () => {
    render(<QuakesTab />)

    expect(screen.queryByRole('img', { name: /quakes per hour/i })).toBeNull()
  })
})

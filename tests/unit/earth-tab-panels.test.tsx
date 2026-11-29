/**
 * What the Earth stop adds to the console's panels (#283). The panels themselves are the
 * console's own, untouched; the tab shows what they leave out beside them: every quake with its
 * depth, tsunami flag and USGS page, the one-day aftershock odds, every US alert, the Sun's transit
 * and civil end, and EPIC's whole caption.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { EpicPanel } from '@/components/panels/EpicPanel'
import { AftershockTable } from '@/next/earth/AftershockTable'
import { NwsAlertTable } from '@/next/earth/NwsAlertTable'
import { QuakeTable } from '@/next/earth/QuakeTable'
import { SunTimesExtra } from '@/next/earth/SunTimesExtra'
import type { AftershocksResponse } from '@/schemas/aftershocks'
import type { EpicResponse } from '@/schemas/epic'
import type { NwsAlerts } from '@/schemas/nws'
import type { QuakesResponse } from '@/schemas/quakes'
import type { SunMoon } from '@/schemas/sunMoon'

const NOW = new Date('2026-10-18T12:00:00Z')
const HOUR = 3_600_000

interface Query<T> {
  data: T | undefined
  isLoading: boolean
  error: Error | null
}
const quakes = vi.hoisted((): Query<QuakesResponse> => ({
  data: undefined,
  isLoading: false,
  error: null,
}))
const nws = vi.hoisted((): Query<NwsAlerts> => ({ data: undefined, isLoading: false, error: null }))
const odds = vi.hoisted((): Query<AftershocksResponse> => ({
  data: undefined,
  isLoading: false,
  error: null,
}))
const sunMoon = vi.hoisted(() => ({ data: undefined as SunMoon | undefined }))
const epic = vi.hoisted((): Query<EpicResponse> => ({
  data: undefined,
  isLoading: false,
  error: null,
}))

vi.mock('@/hooks/useQuakes', () => ({ useQuakes: () => quakes }))
vi.mock('@/hooks/useNwsAlerts', () => ({ useNwsAlerts: () => nws }))
vi.mock('@/hooks/useNow', () => ({ useNow: () => NOW }))
vi.mock('@/hooks/useAftershocks', () => ({ useAftershocks: () => odds }))
vi.mock('@/hooks/useSunMoon', () => ({ useSunMoon: () => sunMoon }))
vi.mock('@/hooks/useEpic', () => ({ useEpic: () => epic }))

afterEach(() => {
  cleanup()
  for (const q of [quakes, nws, odds, epic] as Query<unknown>[]) {
    q.data = undefined
    q.isLoading = false
    q.error = null
  }
  sunMoon.data = undefined
})

const quake = (
  id: string,
  mag: number | null,
  over: Partial<QuakesResponse['quakes'][number]> = {},
) => ({
  id,
  mag,
  place: `Place ${id}`,
  lat: 0,
  lon: 0,
  depthKm: 33.4,
  time: NOW.getTime() - HOUR,
  tsunami: false,
  url: `https://earthquake.usgs.gov/earthquakes/eventpage/${id}`,
  ...over,
})
const feed = (list: QuakesResponse['quakes']): QuakesResponse => ({
  updatedAt: NOW.toISOString(),
  quakes: list,
})

describe('QuakeTable', () => {
  it('shows depth, the USGS page and a tsunami flag as a glyph and words', () => {
    quakes.data = feed([
      quake('a', 7.1, { tsunami: true }),
      quake('b', 5, { depthKm: null, url: 'http://insecure.test/x' }),
    ])
    render(<QuakeTable all />)
    const [, first, second] = screen.getAllByRole('row')
    expect(within(first as HTMLElement).getByText('M7.1')).toBeTruthy()
    expect(within(first as HTMLElement).getByText('33 km')).toBeTruthy()
    const flag = within(first as HTMLElement).getByText(/tsunami flag/i)
    expect(flag.textContent).toContain('◆')
    expect(
      within(first as HTMLElement)
        .getByRole('link', { name: 'Place a' })
        .getAttribute('href'),
    ).toBe('https://earthquake.usgs.gov/earthquakes/eventpage/a')
    // No depth: said so. Not https: the place is text, not a link. No flag: none shown.
    expect(within(second as HTMLElement).getByText('unknown')).toBeTruthy()
    expect(within(second as HTMLElement).queryByRole('link')).toBeNull()
    expect(within(second as HTMLElement).queryByText(/tsunami/i)).toBeNull()
  })

  it('lists six, strongest first, until Expand lists all of the last 24 hours', () => {
    const list = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id, i) => quake(id, 4 + i * 0.1))
    quakes.data = feed([...list, quake('old', 8, { time: NOW.getTime() - 30 * HOUR })])
    const rows = () => screen.getAllByRole('row').slice(1)
    const { unmount } = render(<QuakeTable all={false} />)
    expect(rows()).toHaveLength(6)
    expect(within(rows()[0] as HTMLElement).getByText('M4.7')).toBeTruthy()
    unmount()
    render(<QuakeTable all />)
    // The 30-hour-old M8 is not in the day.
    expect(rows()).toHaveLength(8)
  })

  it('sorts by depth and by time when asked', () => {
    quakes.data = feed([
      quake('shallow', 6, { depthKm: 5, time: NOW.getTime() - 2 * HOUR }),
      quake('deep', 5, { depthKm: 600, time: NOW.getTime() - 5 * HOUR }),
      quake('new', 4, { depthKm: 50, time: NOW.getTime() - 10 * 60_000 }),
    ])
    render(<QuakeTable all />)
    const first = () => within(screen.getAllByRole('row')[1] as HTMLElement).getAllByRole('cell')[1]
    expect(first()?.textContent).toBe('Place shallow')
    fireEvent.click(screen.getByRole('button', { name: 'Depth' }))
    expect(first()?.textContent).toBe('Place deep')
    fireEvent.click(screen.getByRole('button', { name: 'Newest' }))
    expect(first()?.textContent).toBe('Place new')
  })

  it('says so when the feed fails or has nothing in the day', () => {
    quakes.error = new Error('down')
    const { unmount } = render(<QuakeTable all />)
    expect(screen.getByText(/did not answer/i)).toBeTruthy()
    unmount()
    quakes.error = null
    quakes.data = feed([])
    render(<QuakeTable all />)
    expect(screen.getByText(/no quakes in the last 24 hours/i)).toBeTruthy()
  })
})

describe('AftershockTable', () => {
  const forecast = (id: string) => ({
    id,
    mag: 6.2,
    place: `Forecast ${id}`,
    time: NOW.getTime(),
    url: 'https://earthquake.usgs.gov/x',
    day: { m5: 0.12, m6: 0.011 },
    week: { m5: 0.31, m6: 0.004 },
  })

  const cellsOf = (row: number) =>
    within(screen.getAllByRole('row')[row] as HTMLElement)
      .getAllByRole('cell')
      .map((c) => c.textContent)

  it('shows the one-day odds beside the week’s, as percents', () => {
    odds.data = { updatedAt: NOW.toISOString(), forecasts: [forecast('1')] }
    render(<AftershockTable all />)
    expect(cellsOf(1)).toEqual(['M6.2 Forecast 1', '12%', '1%', '31%', '<1%'])
  })

  it('marks a high chance with a diamond (USGS: 10% of an M6+ is hazard), never by colour alone', () => {
    odds.data = {
      updatedAt: NOW.toISOString(),
      forecasts: [{ ...forecast('1'), day: { m5: 0.4, m6: 0.12 }, week: { m5: 0.6, m6: 0.2 } }],
    }
    render(<AftershockTable all />)
    expect(cellsOf(1)).toEqual(['M6.2 Forecast 1', '◆ 40%', '12%', '◆ 60%', '20%'])
  })

  it('lists three, then all', () => {
    odds.data = { updatedAt: NOW.toISOString(), forecasts: ['1', '2', '3', '4'].map(forecast) }
    const { unmount } = render(<AftershockTable all={false} />)
    expect(screen.getAllByRole('row')).toHaveLength(4)
    unmount()
    render(<AftershockTable all />)
    expect(screen.getAllByRole('row')).toHaveLength(5)
  })

  it('explains an empty list instead of showing nothing', () => {
    odds.data = { updatedAt: NOW.toISOString(), forecasts: [] }
    render(<AftershockTable all />)
    expect(screen.getByText(/only significant quakes get one/i)).toBeTruthy()
  })
})

describe('NwsAlertTable', () => {
  it('lists every alert, strongest first, each with a glyph and the severity in words', () => {
    nws.data = {
      updatedAt: NOW.toISOString(),
      features: [
        { geometry: null, event: 'Frost', severity: 'Minor', headline: 'Frost tonight' },
        { geometry: null, event: 'Tornado', severity: 'Extreme', headline: 'Tornado warning' },
        { geometry: null, event: 'Wind', severity: 'Moderate', headline: 'Wind advisory' },
        { geometry: null, event: 'Fog', severity: 'Minor', headline: 'Dense fog' },
        { geometry: null, event: 'Heat', severity: 'Severe', headline: 'Heat warning' },
        { geometry: null, event: 'Surf', severity: 'Minor', headline: 'High surf' },
      ],
    }
    render(<NwsAlertTable />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(6)
    expect(items[0]?.textContent).toContain('Tornado')
    expect(items[0]?.textContent).toContain('◆')
    expect(items[0]?.textContent).toContain('Extreme')
    expect(items.at(-1)?.textContent).toContain('▲')
  })
})

describe('SunTimesExtra', () => {
  it('adds the Sun’s transit and the end of civil twilight, and nothing without data', () => {
    const { container, unmount } = render(<SunTimesExtra />)
    expect(container.textContent).toBe('')
    unmount()
    sunMoon.data = {
      date: '2026-11-28',
      tz: 0,
      lat: 51.5,
      lon: 0,
      curPhase: 'Waxing Gibbous',
      fracIllum: 80,
      closestPhase: null,
      sun: {
        rise: '07:30',
        set: '16:05',
        transit: '11:47',
        civilBegin: '06:50',
        civilEnd: '16:45',
      },
      moon: { rise: '13:00', set: '23:00' },
      updatedAt: NOW.toISOString(),
    }
    render(<SunTimesExtra />)
    expect(screen.getByText('11:47')).toBeTruthy()
    expect(screen.getByText('16:45')).toBeTruthy()
  })
})

describe('EpicPanel fullCaption', () => {
  const caption = `${'This image was taken by the EPIC camera onboard the DSCOVR spacecraft. '.repeat(3)}End.`
  const data: EpicResponse = {
    image: 'epic_1b_20261128000000',
    date: '2026-11-28 00:00:00',
    caption,
    centroidLat: 1,
    centroidLon: 2,
    year: '2026',
    month: '11',
    day: '28',
  }

  it('cuts the caption at 120 characters, as the console does, unless asked for all of it', () => {
    epic.data = data
    const { unmount } = render(<EpicPanel />)
    expect(document.body.textContent).toContain('…')
    expect(document.body.textContent).not.toContain('End.')
    unmount()
    render(<EpicPanel fullCaption />)
    expect(document.body.textContent).toContain('End.')
  })
})

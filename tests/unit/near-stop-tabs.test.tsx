/**
 * The Moon, Mars and Near Earth tabs (#286): what each says when its feed answers, is old, or does
 * not answer; and the close-approach list, which the page hands over. Times are checked under zones
 * that are not UTC.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MarsWeather } from '@/schemas/marsWeather'
import type { OrreryApproach } from '@/schemas/orreryNeo'
import type { SunMoon } from '@/schemas/sunMoon'

const hooks = vi.hoisted(() => ({
  useMarsWeather: vi.fn(),
  useSunMoon: vi.fn(),
}))
vi.mock('@/components/consoles/SkyConsoleRest', () => ({
  useMarsWeather: hooks.useMarsWeather,
  MarsWeatherPanel: () => <div data-testid="mars-panel" />,
  AsteroidTable: () => null,
  FireballList: () => null,
  ExoplanetPanel: () => null,
}))
vi.mock('@/hooks/useSunMoon', () => ({ useSunMoon: hooks.useSunMoon }))

const { WeatherTab } = await import('@/next/mars/tabs/WeatherTab')
const { MoonNowTab } = await import('@/next/moon/tabs/MoonNowTab')
const { PhasesTab } = await import('@/next/moon/tabs/PhasesTab')
const { ApproachList } = await import('@/next/near/ApproachList')
const { useNear } = await import('@/next/near/nearStore')
const { useDestination } = await import('@/next/destination/destinationStore')

const was = process.env['TZ']
// 2026-11-29 23:39 UTC: already the 30th in Auckland, still the 29th in Chicago.
const NOW = Date.UTC(2026, 10, 29, 23, 39)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(NOW)
  useDestination.setState({ at: null, tab: null, expanded: false })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  if (was === undefined) delete process.env['TZ']
  else process.env['TZ'] = was
})

const mars = (over: Partial<MarsWeather> = {}): MarsWeather => ({
  sol: 4995,
  terrestrialDate: '2026-08-25',
  minTemp: -71,
  maxTemp: -5,
  pressure: 777,
  opacity: 'Sunny',
  season: 'Month 12',
  sunrise: '06:46',
  sunset: '18:51',
  uv: 'Moderate',
  updatedAt: '2026-11-29T23:39:09.471Z',
  ...over,
})
const answerMars = (data: MarsWeather | undefined, isPending = false) =>
  hooks.useMarsWeather.mockReturnValue({ data, isPending })

describe.each(['America/Chicago', 'Pacific/Auckland'])('Mars Weather tab in %s', (zone) => {
  beforeEach(() => {
    process.env['TZ'] = zone
  })

  it('says which sol and Earth date the reading is from, and how old it is', () => {
    answerMars(mars())
    render(<WeatherTab />)
    expect(screen.getByText(/Sol 4,995, 25 Aug 2026 \(96 days ago\)/)).toBeTruthy()
    expect(screen.getByText(/not today.s weather/)).toBeTruthy()
  })

  it('does not repeat the high and low the Mars Weather panel below already shows (#350)', () => {
    answerMars(mars())
    render(<WeatherTab />)
    // The panel is mocked here, so any temperature on the page came from the tab's own lead.
    expect(screen.queryByText(/°C/)).toBeNull()
    expect(screen.queryByText('high')).toBeNull()
    expect(screen.queryByText('low')).toBeNull()
  })

  it('shows sunrise and sunset as Mars local solar time, as the feed wrote them', () => {
    answerMars(mars())
    render(<WeatherTab />)
    const lead = document.querySelector<HTMLElement>('[data-lead]')
    expect(lead).not.toBeNull()
    if (!lead) return
    expect(within(lead).getByText('06:46')).toBeTruthy()
    expect(within(lead).getByText('18:51')).toBeTruthy()
    expect(within(lead).getByText(/sunrise/i)).toBeTruthy()
    expect(within(lead).getByText(/sunset/i)).toBeTruthy()
    expect(
      screen.getByText(/Mars local solar time at Gale Crater, not a clock on Earth/),
    ).toBeTruthy()
  })

  it('does not call a reading from the same day old', () => {
    answerMars(mars({ terrestrialDate: '2026-11-29' }))
    render(<WeatherTab />)
    expect(screen.getByText(/\(today\)/)).toBeTruthy()
    expect(screen.queryByText(/not today.s weather/)).toBeNull()
  })
})

describe('Mars Weather tab, with a date it cannot read', () => {
  it.each(['', 'yesterday', '25/08/2026'])(
    'says the date could not be read and the reading may be old (%j)',
    (date) => {
      answerMars(mars({ terrestrialDate: date }))
      render(<WeatherTab />)
      expect(screen.getByText(/date could not be read, so it may be old/)).toBeTruthy()
      expect(screen.queryByText(/ago\)/)).toBeNull()
    },
  )
})

describe('Mars Weather tab, with no reading', () => {
  it('says the feed is not answering and shows no numbers', () => {
    answerMars(undefined)
    render(<WeatherTab />)
    expect(screen.getByRole('status').textContent).toMatch(/not answering, so there is no reading/)
    expect(screen.queryByText(/sunrise/i)).toBeNull()
    expect(screen.queryByText(/°C/)).toBeNull()
  })

  it('says it is loading while the first answer is awaited', () => {
    answerMars(undefined, true)
    render(<WeatherTab />)
    expect(screen.getByRole('status').textContent).toMatch(/Loading/)
  })
})

const sunMoon = (over: Partial<SunMoon> = {}): SunMoon => ({
  date: '2026-11-29',
  tz: -6,
  lat: 51.5,
  lon: 0,
  curPhase: 'Waning Gibbous',
  fracIllum: 87,
  closestPhase: null,
  sun: { rise: '07:00', set: '16:00', transit: '11:30', civilBegin: '06:30', civilEnd: '16:30' },
  moon: { rise: '20:12', set: null },
  updatedAt: '2026-11-29T23:00:00Z',
  ...over,
})
const answerMoon = (over: Record<string, unknown>) =>
  hooks.useSunMoon.mockReturnValue({
    data: sunMoon(),
    isPending: false,
    isFallbackLocation: true,
    geoStatus: 'idle',
    requestLocation: vi.fn(),
    ...over,
  })

describe.each(['America/Chicago', 'Pacific/Auckland'])('Moon tabs in %s', (zone) => {
  beforeEach(() => {
    process.env['TZ'] = zone
  })

  it('shows the phase, illumination, rise and set, and says whose they are', () => {
    answerMoon({})
    render(<MoonNowTab objectKey="naif:301">{null}</MoonNowTab>)
    expect(screen.getByText('87%')).toBeTruthy()
    expect(screen.getByText(/Waning Gibbous\./)).toBeTruthy()
    const facts = screen.getByLabelText('Moonrise and moonset')
    expect(within(facts).getByText('20:12')).toBeTruthy()
    expect(within(facts).getByText('none today')).toBeTruthy()
    expect(screen.getByText(/at Greenwich, in your time zone/)).toBeTruthy()
  })

  it('writes the next phase in the visitor’s own day and time', () => {
    answerMoon({})
    render(<MoonNowTab objectKey="naif:301">{null}</MoonNowTab>)
    // The next phase after 29 Nov 2026 is the last quarter; its day depends on the zone.
    const text = screen.getByText(/Next: /).textContent
    expect(text).toMatch(
      /Next: (New Moon|First Quarter|Full Moon|Last Quarter), [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}, \d{2}:\d{2}\./,
    )
  })

  it('lists four phases beside the panel and twelve in Expand', () => {
    render(<PhasesTab />)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    cleanup()
    useDestination.setState({ at: 'naif:301', tab: 'phases', expanded: true })
    render(<PhasesTab />)
    expect(screen.getAllByRole('listitem')).toHaveLength(12)
  })
})

describe('Moon Now tab, with no answer from USNO', () => {
  it('says so, and still gives the next phase, which it works out itself', () => {
    answerMoon({ data: undefined })
    render(<MoonNowTab objectKey="naif:301">{<p>the card</p>}</MoonNowTab>)
    expect(screen.getByRole('status').textContent).toMatch(/USNO service is not answering/)
    expect(screen.getByRole('status').textContent).toMatch(/The next phase is /)
    expect(screen.getByText('the card')).toBeTruthy()
  })

  it('offers to use the visitor’s location until it is granted', () => {
    const requestLocation = vi.fn()
    answerMoon({ requestLocation })
    render(<MoonNowTab objectKey="naif:301">{null}</MoonNowTab>)
    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(requestLocation).toHaveBeenCalledTimes(1)
    cleanup()
    answerMoon({ geoStatus: 'granted', isFallbackLocation: false })
    render(<MoonNowTab objectKey="naif:301">{null}</MoonNowTab>)
    expect(screen.queryByRole('button', { name: 'Use my location' })).toBeNull()
    expect(screen.getByText(/at 51\.5°, 0\.0°, in your time zone/)).toBeTruthy()
  })
})

const approach = (id: string, distAu: number, fine = true): OrreryApproach =>
  ({
    id,
    des: id,
    name: `(${id.slice(3)})`,
    orbitId: '1',
    pha: false,
    riskListed: false,
    h: 25,
    diameterKm: null,
    closeApproach: {
      jd: 2461000,
      date: '2026-11-30T04:12:00.000Z',
      distAu,
      distMinAu: distAu,
      distMaxAu: distAu,
      vRelKms: 10,
      vInfKms: null,
      tSigma: '< 00:01',
    },
    target: null,
    fine: fine ? { start: 0, step: 1, samples: [] } : null,
    close: null,
  }) as unknown as OrreryApproach

describe('the orrery close-approach list', () => {
  const list = Array.from({ length: 9 }, (_, i) =>
    approach(`sb:2026 A${String(i)}`, 0.01 * (9 - i)),
  )

  it('shows the six closest, closest first, and every one in Expand', () => {
    const select = vi.fn()
    act(() => {
      useNear.getState().set({ approaches: list, select })
    })
    render(<ApproachList all={false} />)
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(6)
    expect(rows[0]?.textContent).toContain('2026 A8')
    expect(screen.getByText(/3 more in Expand/)).toBeTruthy()
    cleanup()
    render(<ApproachList all />)
    expect(screen.getAllByRole('listitem')).toHaveLength(9)
  })

  it('flies to the object a row names, and cannot to one Horizons has not placed', () => {
    const select = vi.fn()
    act(() => {
      useNear.getState().set({
        approaches: [approach('sb:2026 B1', 0.02), approach('sb:2026 B2', 0.03, false)],
        select,
      })
    })
    render(<ApproachList all />)
    fireEvent.click(screen.getByRole('button', { name: '2026 B1' }))
    expect(select).toHaveBeenCalledWith('sb:2026 B1')
    expect(screen.getByRole('button', { name: '2026 B2' }).hasAttribute('disabled')).toBe(true)
  })

  it('writes the time of closest approach in UTC, as CAD gave it, in any zone', () => {
    for (const zone of ['America/Chicago', 'Pacific/Auckland']) {
      process.env['TZ'] = zone
      act(() => {
        useNear.getState().set({ approaches: [approach('sb:2026 C1', 0.02)], select: vi.fn() })
      })
      render(<ApproachList all />)
      expect(screen.getByText('2026-11-30 04:12 UTC')).toBeTruthy()
      cleanup()
    }
  })

  it('renders nothing while the page has handed over no approaches', () => {
    act(() => {
      useNear.getState().set({ approaches: [], select: null })
    })
    const { container } = render(<ApproachList all={false} />)
    expect(container.innerHTML).toBe('')
  })
})

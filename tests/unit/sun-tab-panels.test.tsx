/**
 * What the Sun stop adds to the console's panels (#285). The panels are the console's own: a
 * Rest panel takes one optional prop to show its whole list in Expand (the default render is what
 * the classic Sun view draws), and the first-load panels are composed, not edited. The supplements
 * here are the current X-ray flux (fetched, never shown before) and the Kp table shared with the
 * Earth stop's Aurora tab.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DonkiResponse } from '@/schemas/donki'
import type { SolarActivity } from '@/schemas/solarActivity'
import type { SolarRegions } from '@/schemas/solarRegions'
import type { SolarWind } from '@/schemas/solarWind'
import type { SwpcAlerts } from '@/schemas/swpcAlerts'

interface Query<T> {
  data: T | undefined
  isLoading: boolean
  error: Error | null
}
const empty = <T,>(): Query<T> => ({ data: undefined, isLoading: false, error: null })

const alerts = vi.hoisted((): { q: unknown } => ({ q: undefined }))
const donki = vi.hoisted((): { q: unknown } => ({ q: undefined }))
const regions = vi.hoisted((): { q: unknown } => ({ q: undefined }))
const wind = vi.hoisted((): { q: unknown } => ({ q: undefined }))
const activity = vi.hoisted((): { q: unknown } => ({ q: undefined }))

vi.mock('@/hooks/useSwpcAlerts', () => ({ useSwpcAlerts: () => alerts.q }))
vi.mock('@/hooks/useDonki', () => ({ useDonki: () => donki.q }))
vi.mock('@/hooks/useSolarRegions', () => ({ useSolarRegions: () => regions.q }))
vi.mock('@/hooks/useSolarWind', () => ({ useSolarWind: () => wind.q }))
vi.mock('@/hooks/useSolarActivity', () => ({ useSolarActivity: () => activity.q }))

const { SwpcAlertsPanel } = await import('@/components/panels/SwpcAlertsPanel')
const { SpaceWeatherStrip } = await import('@/components/panels/SpaceWeatherStrip')
const { SolarRegionsPanel } = await import('@/components/panels/SolarRegionsPanel')
const { RecentKp } = await import('@/next/shared/RecentKp')
const { SunLead } = await import('@/next/sun/SunLead')
const { fluxParts, fluxSpoken } = await import('@/next/sun/flux')

afterEach(() => {
  cleanup()
  for (const h of [alerts, donki, regions, wind, activity]) h.q = empty()
})

const ok = <T,>(data: T): Query<T> => ({ data, isLoading: false, error: null })
const UPDATED = '2026-11-29T12:00:00Z'

describe('fluxParts', () => {
  it('splits W/m² into a mantissa and a power of ten', () => {
    expect(fluxParts(4.83e-7)).toEqual({ mantissa: '4.8', exponent: -7 })
    expect(fluxParts(1.2e-5)).toEqual({ mantissa: '1.2', exponent: -5 })
    expect(fluxParts(2e-4)).toEqual({ mantissa: '2.0', exponent: -4 })
  })

  it('says nothing for a missing, zero or non-finite flux', () => {
    expect(fluxParts(null)).toBeNull()
    expect(fluxParts(0)).toBeNull()
    expect(fluxParts(Number.NaN)).toBeNull()
  })

  it('reads out in words', () => {
    expect(fluxSpoken({ mantissa: '3.2', exponent: -7 })).toBe(
      '3.2 times ten to the minus 7 watts per square metre',
    )
  })
})

describe('SunLead', () => {
  const activityOf = (xray: Partial<SolarActivity['xray']>): SolarActivity => ({
    xray: { series: [], currentFlux: null, currentClass: null, ...xray },
    scales: [],
    updatedAt: UPDATED,
  })

  it('leads with the current flare class and the flux behind it', () => {
    activity.q = ok(activityOf({ currentFlux: 4.83e-7, currentClass: 'B4.8' }))
    render(<SunLead />)
    expect(screen.getByText('B4.8')).toBeTruthy()
    // A real superscript, and a name a screen reader can say.
    const flux = screen.getByRole('img', {
      name: '4.8 times ten to the minus 7 watts per square metre',
    })
    // The unit is with the number, in a span of its own, not in the upper-case label (W/M² is mega).
    expect(flux.textContent).toBe('4.8 × 10−7 W/m²')
    expect(flux.querySelector('span')?.textContent).toBe(' W/m²')
    expect(screen.getByText('GOES X-ray flux')).toBeTruthy()
    expect(screen.queryByText(/W\/m².*GOES/)).toBeNull()
    expect(flux.querySelector('sup')?.textContent).toBe('−7')
  })

  it('shows nothing while the feed has no flux (the stage and the panel say why)', () => {
    activity.q = ok(activityOf({}))
    const { container } = render(<SunLead />)
    expect(container.querySelector('[data-lead]')).toBeNull()
  })
})

describe('SwpcAlertsPanel', () => {
  const feed = (n: number): SwpcAlerts => ({
    updatedAt: UPDATED,
    alerts: Array.from({ length: n }, (_, i) => ({
      productId: `ALTK0${String(i)}`,
      issued: UPDATED,
      summary: `Alert number ${String(i)}`,
    })),
  })

  it('lists six, as the console does, until `all` lists every one the feed carries', () => {
    alerts.q = ok(feed(10))
    const { unmount } = render(<SwpcAlertsPanel />)
    expect(screen.getAllByRole('listitem')).toHaveLength(6)
    unmount()
    render(<SwpcAlertsPanel all />)
    expect(screen.getAllByRole('listitem')).toHaveLength(10)
  })
})

describe('SpaceWeatherStrip', () => {
  const flare = (i: number) => ({
    flrID: `f${String(i)}`,
    beginTime: `2026-11-${String(10 + i)}T00:00:00Z`,
    classType: `M${String(i)}.0`,
  })
  const feed = (): DonkiResponse => ({
    flares: [1, 2, 3, 4, 5, 6, 7].map(flare),
    cmes: [],
    geomagneticStorms: [],
    seps: [],
  })

  it('lists the four newest events, as the console does, until `all` lists every one', () => {
    donki.q = ok(feed())
    const { unmount, container } = render(<SpaceWeatherStrip />)
    expect(container.textContent).toContain('Class M7.0')
    expect(container.textContent).not.toContain('Class M3.0')
    unmount()
    const all = render(<SpaceWeatherStrip all />)
    expect(all.container.textContent).toContain('Class M1.0')
    expect(all.container.textContent).toContain('Class M7.0')
  })
})

describe('SolarRegionsPanel', () => {
  const data: SolarRegions = {
    updatedAt: UPDATED,
    probabilities: { issued: UPDATED, forDate: '2026-11-29', c: 60, m: 20, x: 5, proton: 1 },
    regions: {
      observedDate: '2026-11-29',
      validAt: '2026-11-29T00:00:00Z',
      preliminary: false,
      items: [
        {
          region: 4566,
          location: 'S07W48',
          latitude: -7,
          longitude: 48,
          area: 280,
          spotClass: 'Dkc',
          magClass: 'Beta-Gamma',
          spots: 12,
          c: 70,
          m: 30,
          x: 7,
          proton: 2,
        },
      ],
    },
  }

  it('keeps the console columns by default', () => {
    regions.q = ok(data)
    render(<SolarRegionsPanel />)
    const table = screen.getByRole('table', { name: /active regions/i })
    expect(within(table).queryByRole('columnheader', { name: 'Spot class' })).toBeNull()
    expect(within(table).queryByRole('columnheader', { name: 'C odds' })).toBeNull()
  })

  it('adds the spot class and the C, X and proton odds of each region when `extended`', () => {
    regions.q = ok(data)
    render(<SolarRegionsPanel extended />)
    const table = screen.getByRole('table', { name: /active regions/i })
    for (const name of ['Spot class', 'C odds', 'M odds', 'X odds', 'Proton odds']) {
      expect(within(table).getByRole('columnheader', { name })).toBeTruthy()
    }
    const row = within(table).getByRole('row', { name: /4566/ })
    expect(row.textContent).toContain('Dkc')
    expect(row.textContent).toContain('70%')
    expect(row.textContent).toContain('7%')
  })

  it('scrolls only the table sideways, in a box a keyboard can reach; the odds and the credit stay put', () => {
    regions.q = ok(data)
    render(<SolarRegionsPanel extended />)
    const box = screen.getByRole('region', { name: /active regions table/i })
    expect(box.getAttribute('tabindex')).toBe('0')
    expect(within(box).getByRole('table', { name: /active regions/i })).toBeTruthy()
    expect(within(box).queryByRole('list', { name: /flare odds/i })).toBeNull()
    expect(within(box).queryByRole('link', { name: 'NOAA SWPC' })).toBeNull()
  })

  it('draws no scroll box for the console, whose markup is unchanged', () => {
    regions.q = ok(data)
    render(<SolarRegionsPanel />)
    expect(screen.queryByRole('region', { name: /active regions table/i })).toBeNull()
  })

  it('writes a missing spot class or odds with an en dash, as the panels beside it do', () => {
    const first = data.regions?.items[0]
    if (!data.regions || !first) throw new Error('fixture')
    regions.q = ok({
      ...data,
      regions: {
        ...data.regions,
        items: [{ ...first, spotClass: null, c: null, x: null, proton: null }],
      },
    })
    render(<SolarRegionsPanel extended />)
    const row = screen.getByRole('row', { name: /4566/ })
    expect(row.textContent).toContain('–')
    expect(row.textContent).not.toContain('—')
  })
})

describe('RecentKp', () => {
  const feed = (n: number): SolarWind => ({
    kpReadings: Array.from({ length: n }, (_, i) => ({
      time: `2026-11-29T${String(i).padStart(2, '0')}:00:00Z`,
      kp: i % 2 === 0 ? 2 : 6,
    })),
    currentKp: 2,
    windSpeed: 400,
    windDensity: 5,
    imfBz: -1,
    windSpeedSeries: [],
    windDensitySeries: [],
    imfBzSeries: [],
    updatedAt: UPDATED,
  })

  it('lists every reading the Function sends (it keeps eight), newest first, a storm with a glyph', () => {
    wind.q = ok(feed(8))
    render(<RecentKp />)
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows).toHaveLength(8)
    expect(rows[0]?.textContent).toContain('2026-11-29 07:00 UTC')
    expect(rows[0]?.textContent).toContain('▲ 6')
    expect(rows[1]?.textContent).not.toContain('▲')
  })

  it('says so when the feed has none', () => {
    wind.q = ok(feed(0))
    render(<RecentKp />)
    expect(screen.getByText('No Kp readings yet')).toBeTruthy()
  })
})

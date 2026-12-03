/**
 * A missing value is announced as "no data", never read as "dash" or skipped (#371): the one
 * shared place is `Readout`, which every readout and formatter string passes through.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { IssPlate } from '@/components/lens/IssPlate'
import { SubsolarPlate, type SubsolarPlateHandle } from '@/components/lens/SubsolarPlate'
import { Readout } from '@/components/ui/Readout'
import { formatKt, formatPalermo } from '@/lib/format'
import { NO_VALUE, NO_VALUE_LABEL } from '@/lib/noValue'

const hooks = vi.hoisted(() => ({
  usePlanets: vi.fn<() => { data: unknown; isLoading: boolean; error: Error | null }>(),
  useSolarActivity: vi.fn<() => { data: unknown; isLoading: boolean; error: Error | null }>(),
}))
vi.mock('@/hooks/usePlanets', () => hooks)
vi.mock('@/hooks/useSolarActivity', () => hooks)

const { PlanetsPanel } = await import('@/components/panels/PlanetsPanel')
const { SolarActivityPanel } = await import('@/components/panels/SolarActivityPanel')

afterEach(cleanup)

describe('a missing readout', () => {
  it('is announced as "no data"', () => {
    render(<Readout value={NO_VALUE} />)
    expect(screen.getByRole('img', { name: NO_VALUE_LABEL })).toBeTruthy()
  })

  it('keeps the unit out of the label when there is one', () => {
    render(<Readout value={NO_VALUE} unit="km/s" />)
    expect(screen.getByRole('img', { name: 'no data' })).toBeTruthy()
    expect(screen.getByText('km/s')).toBeTruthy()
  })

  it('announces a formatter string that came back as the placeholder', () => {
    render(
      <>
        <Readout value={formatKt(null)} />
        <Readout value={formatPalermo(undefined)} />
      </>,
    )
    expect(screen.getAllByRole('img', { name: 'no data' })).toHaveLength(2)
  })

  it('announces the ISS plate before its first fix as "no data" twice', () => {
    render(
      <IssPlate
        lat={undefined}
        lon={undefined}
        altKm={undefined}
        velKmH={undefined}
        intervalMs={5000}
      />,
    )
    expect(screen.getAllByRole('img', { name: 'no data' })).toHaveLength(2)
  })

  it('leaves a real value as plain text', () => {
    render(<Readout value="5.4" />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('5.4')).toBeTruthy()
  })
})

// The panels the new site reuses that wrote the placeholder as plain text (#377, closed at the flip).
describe('the panels on the new site announce a missing value as "no data" (#377)', () => {
  it('Planets Tonight, for a planet with no magnitude', () => {
    hooks.usePlanets.mockReturnValue({
      data: {
        bodies: [
          { name: 'Sun', raHours: 16, decDeg: -22, mag: null, elongation: 0 },
          { name: 'Mars', raHours: 3, decDeg: 15, mag: null, elongation: 120 },
        ],
        updatedAt: '2026-12-03T00:00:00Z',
      },
      isLoading: false,
      error: null,
    })
    render(<PlanetsPanel />)
    expect(screen.getByRole('img', { name: NO_VALUE_LABEL })).toBeTruthy()
  })

  it('Solar activity, for a scale and a forecast chance NOAA left out', () => {
    hooks.useSolarActivity.mockReturnValue({
      data: {
        xray: { series: [], currentFlux: null, currentClass: null },
        scales: [
          {
            offset: 0,
            forecast: false,
            date: '2026-12-03',
            r: null,
            s: null,
            g: null,
            rMinorProb: null,
            rMajorProb: null,
            sProb: null,
          },
          {
            offset: 1,
            forecast: true,
            date: '2026-12-04',
            r: null,
            s: null,
            g: null,
            rMinorProb: null,
            rMajorProb: null,
            sProb: null,
          },
        ],
        updatedAt: '2026-12-03T00:00:00Z',
      },
      isLoading: false,
      error: null,
    })
    render(<SolarActivityPanel />)
    const table = screen.getByRole('table', { name: 'NOAA space weather scales' })
    expect(table.querySelectorAll('[role="cell"] [role="img"][aria-label="no data"]').length).toBe(
      6,
    )
    expect(table.textContent).not.toMatch(/–%/)
  })

  it('the sub-solar plate before the stage has told it a longitude, and after', () => {
    const plate = createRef<SubsolarPlateHandle>()
    render(<SubsolarPlate ref={plate} />)
    expect(screen.getByRole('img', { name: NO_VALUE_LABEL })).toBeTruthy()
    act(() => {
      plate.current?.setFacing(12.3)
    })
    expect(screen.queryByRole('img', { name: NO_VALUE_LABEL })).toBeNull()
    expect(screen.getByText('12.3°E')).toBeTruthy()
  })
})

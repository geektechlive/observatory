/**
 * The Solar activity panel's scales table (#293), fed NOAA's real answer of 2026-11-29
 * through the endpoint's own parser. Columns are labelled from the DateStamp, and forecast
 * days show chances, not a scale derived from a null.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { parseScales } from '../../functions/api/_noaaScales'
import SCALES from './functions/fixtures/noaa-scales.json'

const hooks = vi.hoisted(() => ({
  useSolarActivity: vi.fn<() => { data: unknown; isLoading: boolean; error: Error | null }>(),
}))
vi.mock('@/hooks/useSolarActivity', () => hooks)

const { SolarActivityPanel } = await import('@/components/panels/SolarActivityPanel')

afterEach(cleanup)

function renderPanel() {
  hooks.useSolarActivity.mockReturnValue({
    data: {
      xray: { series: [1e-7, 2e-7], currentFlux: 2e-7, currentClass: 'B2.0' },
      scales: parseScales(SCALES),
      updatedAt: '2026-11-29T22:40:00Z',
    },
    isLoading: false,
    error: null,
  })
  render(<SolarActivityPanel />)
  return screen.getByRole('table', { name: 'NOAA space weather scales' })
}

describe('SolarActivityPanel scales', () => {
  it('heads the columns Now, Today, then the weekday of each later forecast day', () => {
    const table = renderPanel()
    const heads = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent)
    expect(heads).toEqual(['', 'Now', 'Today', 'Mon', 'Tue'])
  })

  it('shows observed R, S, G as scales and forecast R and S as chances', () => {
    const table = renderPanel()
    const rows = within(table).getAllByRole('row').slice(1)
    const text = rows.map((r) =>
      within(r)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    )
    expect(text).toEqual([
      ['R0', '5/1%', '5/1%', '5/1%'],
      ['S0', '1%', '1%', '1%'],
      ['G0', 'G0', 'G0', 'G0'],
    ])
  })
})

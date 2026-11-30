/**
 * The Near Earth stop's lists in full in Expand (#286). The console's panels cut their lists short
 * (close approaches 12, Sentry 8, fireballs 8); each takes an `all` that shows every row, and the
 * console's own render, with no prop, is unchanged. Fireball times are CNEOS's zone-less UTC, read
 * as UTC in the new list under a zone that is not UTC.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Fireball } from '@/schemas/fireball'
import type { NeoObject } from '@/schemas/neo'
import type { SentryObject } from '@/schemas/sentry'

const hooks = vi.hoisted(() => ({
  useNeo: vi.fn(),
  useFireball: vi.fn(),
  useSentry: vi.fn(),
}))
vi.mock('@/hooks/useNeo', () => ({ useNeo: hooks.useNeo }))
vi.mock('@/hooks/useFireball', () => ({ useFireball: hooks.useFireball }))
vi.mock('@/hooks/useSentry', () => ({ useSentry: hooks.useSentry }))

const { AsteroidTable } = await import('@/components/panels/AsteroidTable')
const { FireballList } = await import('@/components/panels/FireballList')
const { SentryPanel } = await import('@/components/panels/SentryPanel')
const { SentryAll } = await import('@/next/near/SentryAll')

const was = process.env['TZ']

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  if (was === undefined) delete process.env['TZ']
  else process.env['TZ'] = was
})

const neo = (n: number): NeoObject => ({
  id: String(n),
  name: `(2026 N${String(n)})`,
  absolute_magnitude_h: 25,
  is_potentially_hazardous_asteroid: false,
  estimated_diameter: {
    kilometers: { estimated_diameter_min: 0.01, estimated_diameter_max: 0.02 },
  },
  close_approach_data: [
    {
      close_approach_date: '2026-11-30',
      miss_distance: { kilometers: String(1_000_000 + n), lunar: '2.6', astronomical: '0.007' },
      relative_velocity: { kilometers_per_second: '10.5' },
    },
  ],
})

describe('AsteroidTable', () => {
  const data = {
    element_count: 15,
    near_earth_objects: { '2026-11-30': Array.from({ length: 15 }, (_, i) => neo(i)) },
  }
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').length - 1

  it('shows twelve in the console, and every one with `all`', () => {
    hooks.useNeo.mockReturnValue({ data, isLoading: false, error: null, dataUpdatedAt: 1 })
    render(<AsteroidTable />)
    expect(rows()).toBe(12)
    cleanup()
    render(<AsteroidTable all />)
    expect(rows()).toBe(15)
  })
})

const fireball = (i: number): Fireball => ({
  date: `2026-10-${String(i + 1).padStart(2, '0')} 03:14:45`,
  energy: '5.4',
  impactE: '0.18',
  lat: '41.8',
  latDir: 'S',
  lon: '173.1',
  lonDir: 'W',
  alt: '26.9',
  vel: '13.8',
})

describe('FireballList', () => {
  const data = { count: '30', data: Array.from({ length: 30 }, (_, i) => fireball(i)) }

  it('shows eight in the console, and all thirty with `all`', () => {
    hooks.useFireball.mockReturnValue({ data, isLoading: false, error: null, dataUpdatedAt: 1 })
    render(<FireballList />)
    expect(screen.getAllByRole('listitem')).toHaveLength(8)
    cleanup()
    render(<FireballList all />)
    expect(screen.getAllByRole('listitem')).toHaveLength(30)
  })

  it.each(['America/Chicago', 'Pacific/Auckland'])(
    'with `all` writes the UTC time the feed gave, in %s',
    (zone) => {
      process.env['TZ'] = zone
      hooks.useFireball.mockReturnValue({
        data: { count: '1', data: [fireball(0)] },
        isLoading: false,
        error: null,
        dataUpdatedAt: 1,
      })
      render(<FireballList all />)
      expect(screen.getByText('2026-10-01 03:14 UTC')).toBeTruthy()
    },
  )
})

const sentry = (i: number): SentryObject => ({
  des: `2026 S${String(i)}`,
  fullname: `(2026 S${String(i)})`,
  ps_cum: String(-3 - i / 10),
  ip: '0.0001',
  n_imp: i + 1,
  range: '2030-2090',
})

describe('Sentry', () => {
  const data = { count: '20', data: Array.from({ length: 20 }, (_, i) => sentry(i)) }

  it('lists the top eight in the console panel, and every object in the Expand table', () => {
    hooks.useSentry.mockReturnValue({ data, isLoading: false, error: null, dataUpdatedAt: 1 })
    render(<SentryPanel />)
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(9)
    cleanup()
    render(<SentryAll />)
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(21)
  })

  it('sorts the Expand table by Palermo, highest first, and keeps an object with none last', () => {
    const list = [
      { des: 'low', ps_cum: '-5' },
      { des: 'none' },
      { des: 'high', ps_cum: '-1' },
    ] satisfies SentryObject[]
    hooks.useSentry.mockReturnValue({
      data: { count: '3', data: list },
      isLoading: false,
      error: null,
      dataUpdatedAt: 1,
    })
    render(<SentryAll />)
    const names = within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((r) => /^[a-z]+/.exec(r.textContent)?.[0])
    expect(names).toEqual(['high', 'low', 'none'])
  })

  it('says so when the list is unavailable', () => {
    hooks.useSentry.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('x'),
      dataUpdatedAt: 0,
    })
    render(<SentryAll />)
    expect(screen.getByText('The Sentry risk list is unavailable right now')).toBeTruthy()
  })
})

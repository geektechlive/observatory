/**
 * The console's fireball list and SWPC alerts read upstream times that name no zone (CNEOS
 * "2026-10-04 03:14:45", SWPC "2026-12-01 05:01:48.073"); both are UTC. `new Date()` alone reads
 * them as local time, so the console printed them hours off (#302). Every case runs under a zone
 * that is not UTC, with the clock fixed.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SwpcAlerts } from '@/schemas/swpcAlerts'

const hooks = vi.hoisted(() => ({ useFireball: vi.fn(), useSwpcAlerts: vi.fn() }))
vi.mock('@/hooks/useFireball', () => ({ useFireball: hooks.useFireball }))
vi.mock('@/hooks/useSwpcAlerts', () => ({ useSwpcAlerts: hooks.useSwpcAlerts }))

const { FireballList } = await import('@/components/panels/FireballList')
const { SwpcAlertsPanel } = await import('@/components/panels/SwpcAlertsPanel')

const ZONES = ['America/Chicago', 'Pacific/Auckland'] as const
const was = process.env['TZ']

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-10-04T09:30:00Z'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  if (was === undefined) delete process.env['TZ']
  else process.env['TZ'] = was
})

const fireball = {
  date: '2026-10-04 03:14:45',
  energy: '1',
  impactE: '0.1',
  lat: '10',
  latDir: 'N',
  lon: '20',
  lonDir: 'E',
  alt: '30',
  vel: '14',
}

describe.each(ZONES)('in %s', (zone) => {
  beforeEach(() => {
    process.env['TZ'] = zone
  })

  it('runs in a zone that is not UTC, where a bare Date.parse reads the time wrong', () => {
    expect(new Date('2026-10-04T09:30:00Z').getTimezoneOffset()).not.toBe(0)
    expect(Date.parse('2026-10-04T03:14:45')).not.toBe(Date.parse('2026-10-04T03:14:45Z'))
  })

  it('the console fireball list shows the UTC time and age the feed gave', () => {
    hooks.useFireball.mockReturnValue({
      data: { count: '1', data: [fireball] },
      isLoading: false,
      error: null,
      dataUpdatedAt: 1,
    })
    render(<FireballList />)
    expect(screen.getByText('2026-10-04 03:14 UTC')).toBeTruthy()
    expect(screen.getByText('6h ago')).toBeTruthy()
  })

  it('the SWPC alert age reads its zone-less issue time as UTC', () => {
    const feed: SwpcAlerts = {
      updatedAt: '2026-10-04T09:30:00Z',
      alerts: [
        {
          productId: 'K05A',
          issued: '2026-10-04 03:30:12.430',
          summary: 'ALERT: Geomagnetic K-index of 5',
        },
      ],
    }
    hooks.useSwpcAlerts.mockReturnValue({
      data: feed,
      isLoading: false,
      error: null,
      dataUpdatedAt: 1,
    })
    render(<SwpcAlertsPanel />)
    expect(screen.getByText('5h ago')).toBeTruthy()
  })
})

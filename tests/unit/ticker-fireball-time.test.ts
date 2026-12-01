/**
 * The ticker's fireball line reads CNEOS's zone-less UTC time ("2026-10-04 03:14:45") as UTC: its
 * sort time and its age (#302). `new Date()` alone read it as local time. Runs under zones that are
 * not UTC, with the clock fixed.
 */
import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const none = { data: undefined, isPending: false, isError: false }
vi.mock('@/hooks/useEvents', () => ({ useEvents: () => none }))
vi.mock('@/hooks/useDonki', () => ({ useDonki: () => none }))
vi.mock('@/hooks/useSentry', () => ({ useSentry: () => none }))
vi.mock('@/hooks/useSpaceTrack', () => ({ useSpaceTrack: () => none }))
vi.mock('@/hooks/useNow', () => ({ useNow: () => new Date('2026-10-04T09:30:00Z') }))
vi.mock('@/hooks/useFireball', () => ({
  useFireball: () => ({
    data: {
      count: '1',
      data: [
        {
          date: '2026-10-04 03:14:45',
          energy: '1',
          impactE: '0.1',
          lat: '10',
          latDir: 'N',
          lon: '20',
          lonDir: 'E',
          alt: '30',
          vel: '14',
        },
      ],
    },
  }),
}))

const { useTicker } = await import('@/hooks/useTicker')

const was = process.env['TZ']

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-10-04T09:30:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  if (was === undefined) delete process.env['TZ']
  else process.env['TZ'] = was
})

describe.each(['America/Chicago', 'Pacific/Auckland'])('useTicker in %s', (zone) => {
  it('runs in a zone that is not UTC, where a bare Date.parse reads the time wrong', () => {
    process.env['TZ'] = zone
    expect(new Date('2026-10-04T09:30:00Z').getTimezoneOffset()).not.toBe(0)
    expect(Date.parse('2026-10-04T03:14:45')).not.toBe(Date.parse('2026-10-04T03:14:45Z'))
  })

  it('dates the fireball at the UTC the feed gave, and ages it from there', () => {
    process.env['TZ'] = zone
    const { result } = renderHook(() => useTicker())
    const fb = result.current.find((i) => i.type === 'fireball')
    expect(fb?.time.toISOString()).toBe('2026-10-04T03:14:45.000Z')
    expect(fb?.description).toContain('6h ago')
  })
})

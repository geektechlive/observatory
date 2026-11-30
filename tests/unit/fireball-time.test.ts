/**
 * CNEOS writes a fireball's time as "2026-10-04 03:14:45" with no zone, and it is UTC. A bare
 * `new Date()` reads that as local time, so a browser at UTC-6 showed it six hours late (#286, found
 * in the classic list; the redesign's list reads it as UTC). Every test runs under a non-UTC zone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fireballDateUtc, fireballMs, fireballRelative } from '@/lib/fireballTime'

const ZONES = ['America/Chicago', 'Asia/Kolkata', 'Pacific/Auckland'] as const
const originalTz = process.env['TZ']

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  if (originalTz === undefined) delete process.env['TZ']
  else process.env['TZ'] = originalTz
})

describe.each(ZONES)('in %s', (zone) => {
  beforeEach(() => {
    process.env['TZ'] = zone
  })

  it('reads a zone-less time as UTC', () => {
    expect(fireballMs('2026-10-04 03:14:45')).toBe(Date.UTC(2026, 9, 4, 3, 14, 45))
  })

  it('writes the same UTC minute it was given, whatever the browser zone', () => {
    expect(fireballDateUtc('2026-10-04 03:14:45')).toBe('2026-10-04 03:14 UTC')
    expect(fireballDateUtc('2026-01-30 23:59:59')).toBe('2026-01-30 23:59 UTC')
  })

  it('counts how long ago from the UTC time', () => {
    vi.setSystemTime(Date.UTC(2026, 9, 4, 9, 14, 45))
    expect(fireballRelative('2026-10-04 03:14:45')).toBe('6h ago')
    vi.setSystemTime(Date.UTC(2026, 9, 6, 3, 14, 45))
    expect(fireballRelative('2026-10-04 03:14:45')).toBe('2d ago')
  })
})

describe('a time that is not one', () => {
  it('is NaN, and is written as it came', () => {
    expect(Number.isNaN(fireballMs('soon'))).toBe(true)
    expect(fireballDateUtc('soon')).toBe('soon')
  })
})

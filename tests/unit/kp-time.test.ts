/**
 * NOAA's Kp times name no zone but are UTC. `Date.parse` alone reads them as local time, which a
 * test on a UTC machine cannot tell from right, so each case sets the process zone first (Node
 * re-reads `process.env.TZ` when it is assigned) and the first checks the zone really took.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { kpTimeUtc } from '@/next/shared/kpTime'

const was = process.env.TZ

describe.each(['America/Chicago', 'Pacific/Auckland'])('kpTimeUtc in %s', (zone) => {
  beforeEach(() => {
    process.env.TZ = zone
  })
  afterEach(() => {
    if (was === undefined) delete process.env.TZ
    else process.env.TZ = was
  })

  it('runs in a zone that is not UTC', () => {
    expect(new Date('2026-11-29T18:00:00Z').getTimezoneOffset()).not.toBe(0)
    // The naive reading is shifted: this is what the helper must not do.
    expect(Date.parse('2026-11-29T18:00:00')).not.toBe(Date.parse('2026-11-29T18:00:00Z'))
  })

  it('reads a zone-less NOAA time as the same hour in UTC', () => {
    expect(kpTimeUtc('2026-11-29T18:00:00')).toBe('2026-11-29 18:00 UTC')
    expect(kpTimeUtc('2026-11-29T00:00:00')).toBe('2026-11-29 00:00 UTC')
  })

  it('keeps a time that names its zone, and returns text it cannot read as it came', () => {
    expect(kpTimeUtc('2026-11-29T18:00:00Z')).toBe('2026-11-29 18:00 UTC')
    expect(kpTimeUtc('2026-11-29T12:00:00-06:00')).toBe('2026-11-29 18:00 UTC')
    expect(kpTimeUtc('not a time')).toBe('not a time')
  })
})

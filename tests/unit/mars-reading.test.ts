/**
 * The Mars tab states how old the last reading is (#286). Curiosity's REMS feed answers, but its
 * newest sol can be months old, and the feed's own `updatedAt` is the moment we fetched it, so the
 * age comes from the reading's date. The date is a calendar date in UTC: it must read the same, and
 * count the same days, in any browser zone. Sunrise and sunset are Gale Crater's local solar time,
 * never a clock time on Earth, so they are shown as the text the feed sent.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { readingAge, readingDate, solarTime } from '@/next/mars/marsReading'

const was = process.env['TZ']

describe.each(['America/Chicago', 'Pacific/Auckland', 'UTC'])('in %s', (zone) => {
  beforeEach(() => {
    process.env['TZ'] = zone
  })
  afterEach(() => {
    if (was === undefined) delete process.env['TZ']
    else process.env['TZ'] = was
  })

  it('counts whole days from the reading date to now, the same in every zone', () => {
    // 2026-11-29 23:39 UTC is 2026-11-30 in Auckland and still the 29th in Chicago.
    const now = Date.UTC(2026, 10, 29, 23, 39)
    expect(readingAge('2026-08-25', now)).toBe(96)
    expect(readingAge('2026-11-29', now)).toBe(0)
    expect(readingAge('2026-11-28', now)).toBe(1)
  })

  it('writes the date as the calendar date it names', () => {
    expect(readingDate('2026-08-25')).toBe('25 Aug 2026')
    expect(readingDate('2026-01-01')).toBe('1 Jan 2026')
  })
})

describe('readingAge and readingDate on bad input', () => {
  it('give null and the text as it came', () => {
    expect(readingAge('', Date.now())).toBeNull()
    expect(readingAge('yesterday', Date.now())).toBeNull()
    expect(readingDate('yesterday')).toBe('yesterday')
  })

  it('never gives a negative age for a date that is ahead', () => {
    expect(readingAge('2030-01-01', Date.UTC(2026, 0, 1))).toBe(0)
  })
})

describe('solarTime', () => {
  it('keeps the feed text, which is Mars local solar time', () => {
    expect(solarTime('06:46')).toBe('06:46')
  })

  it('is null for nothing, an empty string or a placeholder', () => {
    expect(solarTime(null)).toBeNull()
    expect(solarTime('')).toBeNull()
    expect(solarTime('--')).toBeNull()
  })
})

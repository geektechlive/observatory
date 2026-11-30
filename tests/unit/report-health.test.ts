/**
 * A plain `useQuery` feed that reports its health to the store (#308). `useSunMoon` and
 * `useMarsWeather` did not, so the LIVE light could not judge them: a feed nobody reports stays
 * `unknown` and holds the light on SYNCING (#178).
 */
import { describe, expect, it } from 'vitest'

import { marsReadingAgeSeconds } from '@/hooks/useMarsWeather'
import { sourceStateOf } from '@/hooks/useReportedHealth'

describe('sourceStateOf', () => {
  it('is error when the query failed, even with older data in hand', () => {
    expect(sourceStateOf('sun-moon', { date: '2026-11-30' }, new Error('503'))).toBe('error')
  })

  it('is unknown while nothing has arrived and nothing has failed', () => {
    expect(sourceStateOf('sun-moon', undefined, null)).toBe('unknown')
  })

  it('is ok for an answer that has content', () => {
    expect(sourceStateOf('mars-weather', { sol: 4100, temp: -60 }, null)).toBe('ok')
  })

  it('is error for an answer with no content, which is what the contracts exist to catch', () => {
    expect(sourceStateOf('mars-weather', {}, null)).toBe('error')
  })
})

describe('a feed with an age', () => {
  const DAY_S = 86_400
  const reading = { sol: 4100, temp: -60 }

  it('is degraded when the answer is older than the source allows (mars-weather: 7 days)', () => {
    expect(sourceStateOf('mars-weather', reading, null, () => 8 * DAY_S)).toBe('degraded')
  })

  it('is ok when the answer is inside the limit', () => {
    expect(sourceStateOf('mars-weather', reading, null, () => 2 * DAY_S)).toBe('ok')
  })

  it('is ok when the age cannot be read, as before', () => {
    expect(sourceStateOf('mars-weather', reading, null, () => null)).toBe('ok')
  })
})

describe('marsReadingAgeSeconds', () => {
  const now = Date.UTC(2026, 10, 30, 12)

  it('counts from the reading date, not from when the feed was fetched', () => {
    const age = marsReadingAgeSeconds({ terrestrialDate: '2026-08-25' }, now)
    expect(age).toBeGreaterThan(90 * 86_400)
  })

  it('is null for a date it cannot read', () => {
    expect(marsReadingAgeSeconds({ terrestrialDate: 'soon' }, now)).toBeNull()
  })
})

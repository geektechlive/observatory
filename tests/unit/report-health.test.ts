/**
 * A plain `useQuery` feed that reports its health to the store (#308). `useSunMoon` did not, so the
 * LIVE light could not judge it: a feed nobody reports stays `unknown` and holds the light on
 * SYNCING (#178).
 */
import { describe, expect, it } from 'vitest'

import { sourceStateOf } from '@/hooks/useReportedHealth'

describe('sourceStateOf', () => {
  it('is error when the query failed, even with older data in hand', () => {
    expect(sourceStateOf('sun-moon', { date: '2026-11-30' }, new Error('503'))).toBe('error')
  })

  it('is unknown while nothing has arrived and nothing has failed', () => {
    expect(sourceStateOf('sun-moon', undefined, null)).toBe('unknown')
  })

  it('is ok for an answer that has content', () => {
    expect(sourceStateOf('nws', { features: [1] }, null)).toBe('ok')
  })

  it('is error for an answer with no content, which is what the contracts exist to catch', () => {
    expect(sourceStateOf('nws', {}, null)).toBe('error')
  })
})

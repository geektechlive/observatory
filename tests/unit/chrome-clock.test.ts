/**
 * The corner clock (#288): a smaller date and time than the mockup's, with one word that says
 * whether it is the real moment. The LIVE box beside it is feed health (ADR 0018), a separate
 * signal, so a visitor who scrubs the clock still sees a degraded feed.
 */
import { describe, expect, it } from 'vitest'

import { describeClock } from '@/next/chrome/clockLine'

describe('describeClock', () => {
  const NOON = Date.UTC(2026, 10, 26, 14, 32, 7)

  it('writes the date and the UTC time of the moment', () => {
    expect(describeClock(NOON, true)).toMatchObject({ date: '26 NOV 2026', time: '14:32:07' })
  })

  it('says real time when the clock is on the real moment, and simulated when it is not', () => {
    expect(describeClock(NOON, true).label).toBe('Real time')
    expect(describeClock(NOON, false).label).toBe('Simulated')
  })

  it('pads a single-digit day and keeps BC years readable', () => {
    expect(describeClock(Date.UTC(2031, 2, 4, 1, 2, 3), true).date).toBe('4 MAR 2031')
    expect(describeClock(Date.UTC(-43, 2, 15, 0, 0, 0), false).date).toBe('15 MAR -0043')
  })
})

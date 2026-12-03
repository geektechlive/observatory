/**
 * While the times are computed in the browser (#381), the panel and the Moon's Now tab say so and
 * drop the USNO credit; when USNO answered, nothing changes.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SunMoon } from '@/schemas/sunMoon'

const hooks = vi.hoisted(() => ({ useSunMoon: vi.fn() }))
vi.mock('@/hooks/useSunMoon', () => ({ useSunMoon: hooks.useSunMoon }))

const { SunMoonPanel } = await import('@/components/panels/SunMoonPanel')
const { MoonNowTab } = await import('@/next/moon/tabs/MoonNowTab')

afterEach(cleanup)

const sunMoon = (over: Partial<SunMoon> = {}): SunMoon => ({
  date: '2026-12-02',
  tz: -6,
  lat: 41.9,
  lon: -87.6,
  curPhase: 'Waning Crescent',
  fracIllum: 34,
  closestPhase: null,
  sun: { rise: '07:00', set: '16:20', transit: '11:40', civilBegin: '06:29', civilEnd: '16:51' },
  moon: { rise: '00:33', set: '12:47' },
  updatedAt: new Date().toISOString(),
  ...over,
})

const answer = (data: SunMoon) =>
  hooks.useSunMoon.mockReturnValue({
    data,
    error: null,
    isPending: false,
    isError: false,
    dataUpdatedAt: Date.now(),
    isFallbackLocation: true,
    geoStatus: 'idle',
    requestLocation: vi.fn(),
  })

const NOTE = /computed in your browser/i

describe('computed-locally note', () => {
  it('SunMoonPanel says the times were computed when they were', () => {
    answer(sunMoon({ computed: true }))
    render(<SunMoonPanel />)
    expect(screen.getByText(NOTE)).toBeTruthy()
  })

  it('SunMoonPanel stays quiet when USNO answered', () => {
    answer(sunMoon())
    render(<SunMoonPanel />)
    expect(screen.queryByText(NOTE)).toBeNull()
  })

  it('the Moon Now tab swaps the USNO credit for the note while computed', () => {
    answer(sunMoon({ computed: true }))
    render(<MoonNowTab objectKey="naif:301">{null}</MoonNowTab>)
    expect(screen.getByText(NOTE)).toBeTruthy()
    expect(screen.queryByText(/US Naval Observatory/)).toBeNull()
    expect(screen.getByText(/JPL Horizons/)).toBeTruthy()
  })

  it('the Moon Now tab still says so when USNO fails and the compute cannot load either', () => {
    hooks.useSunMoon.mockReturnValue({
      data: undefined,
      error: new Error('Sun/Moon fetch failed: 503'),
      isPending: false,
      isError: true,
      isFallbackLocation: true,
      geoStatus: 'idle',
      requestLocation: vi.fn(),
    })
    render(<MoonNowTab objectKey="naif:301">{null}</MoonNowTab>)
    expect(screen.getByText(/USNO service is not answering/)).toBeTruthy()
    expect(screen.queryByText(NOTE)).toBeNull()
  })

  it('the Moon Now tab keeps the USNO credit when USNO answered', () => {
    answer(sunMoon())
    render(<MoonNowTab objectKey="naif:301">{null}</MoonNowTab>)
    expect(screen.getByText(/US Naval Observatory/)).toBeTruthy()
    expect(screen.queryByText(NOTE)).toBeNull()
  })
})

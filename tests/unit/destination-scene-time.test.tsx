/**
 * The scene time in the home's address (#382): an old `/orrery/#t=…&focus=Mars` link arrives at
 * that date, paused; a hand-typed `t` applies; the clock is written back while it is not live
 * (settled, every few seconds while playing, #246) and `t` goes when it is live again.
 */
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { navigate, readLocation, urlWithHash } from '@/lib/viewRoute'
import { parseSceneTime, withSceneTime } from '@/next/destination/address'
import { useSceneTime } from '@/next/destination/useSceneTime'
import { simTimeAt, useOrreryClock } from '@/store/orreryClock'

const T0 = Date.parse('2026-11-14T00:00:00Z')
const MARS_DAY = Date.parse('2012-08-25T00:00:00Z')

const params = () => readLocation().params
const timeInAddress = () => /(?:^|&)t=([^&]*)/.exec(params())?.[1] ?? null

beforeEach(() => {
  vi.useFakeTimers({ now: T0 })
  window.history.replaceState(null, '', '/')
  useOrreryClock.getState().resetToNow()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.history.replaceState(null, '', '/')
})

describe('parseSceneTime and withSceneTime (#382)', () => {
  it('reads t as UTC, a bare date as midnight, clamped to the clock range', () => {
    expect(parseSceneTime('t=2012-08-25&place=mars')).toBe(MARS_DAY)
    expect(parseSceneTime('place=mars&t=2012-08-25T00:00:00Z')).toBe(MARS_DAY)
    expect(parseSceneTime('t=2012-08-25T06:30')).toBe(MARS_DAY + 6.5 * 3_600_000)
    expect(parseSceneTime('t=+009000-01-01T00:00:00Z')).toBe(Date.parse('3000-12-31T23:59:59.999Z'))
  })

  it('reads nothing from a missing, empty or unreadable t, and never the sky time', () => {
    expect(parseSceneTime('')).toBeNull()
    expect(parseSceneTime('place=mars')).toBeNull()
    expect(parseSceneTime('t=')).toBeNull()
    expect(parseSceneTime('t=garbage')).toBeNull()
    expect(parseSceneTime('t=%E0%A4%A')).toBeNull()
    expect(parseSceneTime('skyat=2012-08-25')).toBeNull()
  })

  it('replaces t where it is, appends it when absent, and drops it for null', () => {
    expect(withSceneTime('t=2012-08-25&place=mars', MARS_DAY + 86_400_000)).toBe(
      't=2012-08-26T00:00:00Z&place=mars',
    )
    expect(withSceneTime('place=mars&tab=now', MARS_DAY)).toBe(
      'place=mars&tab=now&t=2012-08-25T00:00:00Z',
    )
    expect(withSceneTime('t=2012-08-25&place=mars&skyat=2026-01-01', null)).toBe(
      'place=mars&skyat=2026-01-01',
    )
    expect(withSceneTime('', null)).toBe('')
  })

  it('keeps every other part byte for byte', () => {
    expect(withSceneTime('place=scout:2024+AB&skyat=%2B2026', MARS_DAY)).toBe(
      'place=scout:2024+AB&skyat=%2B2026&t=2012-08-25T00:00:00Z',
    )
  })
})

describe('the scene time in the address (#382)', () => {
  it('opens an old dated link at that date, paused', () => {
    window.history.replaceState(null, '', '/#t=2012-08-25T00:00:00Z&place=mars')
    renderHook(() => {
      useSceneTime()
    })
    const clock = useOrreryClock.getState()
    expect(clock.playing).toBe(false)
    expect(simTimeAt(clock, Date.now())).toBe(MARS_DAY)
  })

  it('leaves a link with no t on the live clock and writes nothing', () => {
    window.history.replaceState(null, '', '/#place=mars')
    renderHook(() => {
      useSceneTime()
    })
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(useOrreryClock.getState().playing).toBe(true)
    expect(params()).toBe('place=mars')
  })

  it('follows a hand-typed change of t, paused', () => {
    window.history.replaceState(null, '', '/#t=2012-08-25&place=mars')
    renderHook(() => {
      useSceneTime()
    })
    act(() => {
      navigate(urlWithHash('#t=2020-01-02T03:04:05Z&place=mars'), { replace: true })
    })
    const clock = useOrreryClock.getState()
    expect(clock.playing).toBe(false)
    expect(simTimeAt(clock, Date.now())).toBe(Date.parse('2020-01-02T03:04:05Z'))
  })

  it('writes the settled clock into the address in place, keeping the rest', () => {
    window.history.replaceState(null, '', '/#place=mars&tab=now')
    renderHook(() => {
      useSceneTime()
    })
    const entries = window.history.length
    act(() => {
      const clock = useOrreryClock.getState()
      clock.pause()
      clock.setSimTime(MARS_DAY)
      clock.step(86_400_000)
      clock.step(86_400_000)
    })
    // A scrub is many changes: nothing is written until it settles.
    expect(timeInAddress()).toBeNull()
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(params()).toBe('place=mars&tab=now&t=2012-08-27T00:00:00Z')
    expect(window.history.length).toBe(entries)
  })

  it('drops t when the clock is back on live', () => {
    window.history.replaceState(null, '', '/#t=2012-08-25&place=mars')
    renderHook(() => {
      useSceneTime()
    })
    act(() => {
      useOrreryClock.getState().resetToNow()
      vi.advanceTimersByTime(500)
    })
    expect(params()).toBe('place=mars')
  })

  it('keeps the address current every few seconds while playing, not per frame (#246)', () => {
    window.history.replaceState(null, '', '/#place=mars')
    renderHook(() => {
      useSceneTime()
    })
    act(() => {
      const clock = useOrreryClock.getState()
      clock.setRate(86_400)
      clock.setSimTime(MARS_DAY)
      clock.play()
    })
    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    const atStart = timeInAddress()
    expect(atStart).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    // Ten seconds at a day a second: the address has moved on by days.
    expect(timeInAddress()).not.toBe(atStart)
  })

  it('does not pause or jump a playing clock when a place change keeps the same t', () => {
    window.history.replaceState(null, '', '/#place=mars')
    renderHook(() => {
      useSceneTime()
    })
    act(() => {
      const clock = useOrreryClock.getState()
      clock.setRate(86_400)
      clock.setSimTime(MARS_DAY)
      clock.play()
      vi.advanceTimersByTime(1_000)
    })
    const written = timeInAddress()
    expect(written).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(3_000)
      // What a pick does: a new entry with the address's other parts as they are.
      navigate(urlWithHash(`#t=${written}&place=jupiter`))
    })
    expect(useOrreryClock.getState().playing).toBe(true)
    expect(simTimeAt(useOrreryClock.getState(), Date.now())).toBeGreaterThan(
      MARS_DAY + 3 * 86_400_000,
    )
  })
})

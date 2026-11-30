/**
 * How the preview frames each stop on arrival (#286, ADR 0040): one per-key setting on the renderer
 * instead of one seam per body. A number is the body's radius on screen in px (Earth, the Sun, Mars),
 * a preset name is a frame (the Moon is the Earth-Moon frame, the Beyond craft are the heliosphere).
 * The settings are put on the renderer while the preview is up, follow the window's width, and are
 * all cleared when it goes, so the classic orrery keeps its own framing.
 */
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import { arrivalTable } from '@/next/destination/arrivals'
import { useArrivals } from '@/next/destination/useArrivals'

const WIDTH = window.innerWidth

afterEach(() => {
  cleanup()
  Object.defineProperty(window, 'innerWidth', { value: WIDTH, configurable: true })
})

const fake = () => {
  const setArrival = vi.fn()
  const clearArrivals = vi.fn()
  return {
    renderer: { setArrival, clearArrivals } as unknown as OrreryRenderer,
    setArrival,
    clearArrivals,
  }
}

function setWidth(px: number) {
  Object.defineProperty(window, 'innerWidth', { value: px, configurable: true })
}

describe('arrivalTable', () => {
  it('frames Earth, the Sun and Mars at the same size, 200 px wide and 67 px on a phone', () => {
    for (const key of ['Earth', 'Sun', 'Mars']) {
      expect(arrivalTable(1440).get(key)).toBe(200)
      expect(arrivalTable(900).get(key)).toBe(200)
      expect(arrivalTable(899).get(key)).toBe(67)
      expect(arrivalTable(390).get(key)).toBe(67)
    }
  })

  it('frames the Moon as the Earth-Moon frame, not a body', () => {
    expect(arrivalTable(1440).get('naif:301')).toBe('earth')
  })

  it('frames the deep-space craft as the heliosphere, where the heliopause is', () => {
    for (const key of ['naif:-31', 'naif:-32', 'naif:-98']) {
      expect(arrivalTable(1440).get(key)).toBe('heliosphere')
    }
  })

  it('leaves every other object to the classic framing', () => {
    const table = arrivalTable(1440)
    for (const key of ['Jupiter', 'Mercury', 'L1', 'sat:25544', 'sbc:1000001', 'naif:-170']) {
      expect(table.has(key)).toBe(false)
    }
  })
})

describe('useArrivals', () => {
  it('puts every setting on the renderer, and follows a resize', () => {
    setWidth(1440)
    const { renderer, setArrival } = fake()
    renderHook(() => {
      useArrivals(renderer)
    })
    expect(setArrival).toHaveBeenCalledWith('Earth', 200)
    expect(setArrival).toHaveBeenCalledWith('Sun', 200)
    expect(setArrival).toHaveBeenCalledWith('Mars', 200)
    expect(setArrival).toHaveBeenCalledWith('naif:301', 'earth')
    expect(setArrival).toHaveBeenCalledWith('naif:-31', 'heliosphere')
    setWidth(390)
    window.dispatchEvent(new Event('resize'))
    // After the resize every key is set again, with the phone's value for the bodies and the
    // same frames; read from the calls made since the resize, not the first set.
    const calls = setArrival.mock.calls.slice(-arrivalTable(390).size) as [
      string,
      number | string,
    ][]
    expect(Object.fromEntries(calls)).toEqual({
      Earth: 67,
      Sun: 67,
      Mars: 67,
      'naif:301': 'earth',
      'naif:-31': 'heliosphere',
      'naif:-32': 'heliosphere',
      'naif:-98': 'heliosphere',
    })
  })

  it('clears every setting when the preview goes, and hears no resize after that', () => {
    setWidth(1440)
    const { renderer, setArrival, clearArrivals } = fake()
    const { unmount } = renderHook(() => {
      useArrivals(renderer)
    })
    unmount()
    expect(clearArrivals).toHaveBeenCalledTimes(1)
    setArrival.mockClear()
    window.dispatchEvent(new Event('resize'))
    expect(setArrival).not.toHaveBeenCalled()
  })

  it('does nothing without a renderer', () => {
    expect(() => {
      renderHook(() => {
        useArrivals(null)
      })
    }).not.toThrow()
  })
})

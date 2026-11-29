/**
 * The Earth stop's host (#283): the arrival size is set on the renderer while the preview is up
 * (before any flight to Earth, since the flight's distance is worked out at the pick), follows the
 * window's width, and is cleared when the preview goes. Nothing renders until Earth is chosen.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import { EarthStopHost } from '@/next/earth/EarthStopHost'

afterEach(cleanup)

const fake = () => {
  const setEarthArrivalPx = vi.fn()
  const setSunArrivalPx = vi.fn()
  return {
    renderer: { setEarthArrivalPx, setSunArrivalPx } as unknown as OrreryRenderer,
    setEarthArrivalPx,
    setSunArrivalPx,
  }
}

function setWidth(px: number) {
  Object.defineProperty(window, 'innerWidth', { value: px, configurable: true })
}

describe('EarthStopHost', () => {
  it('sets the arrival size for a wide window and a phone, and follows a resize', () => {
    setWidth(1440)
    const { renderer, setEarthArrivalPx } = fake()
    render(<EarthStopHost renderer={renderer} selected={null} tab={null} />)
    expect(setEarthArrivalPx).toHaveBeenLastCalledWith(200)
    setWidth(390)
    window.dispatchEvent(new Event('resize'))
    expect(setEarthArrivalPx).toHaveBeenLastCalledWith(67)
  })

  it('gives the Sun the same arrival size as Earth, and clears it with it (#285)', () => {
    setWidth(1440)
    const { renderer, setSunArrivalPx } = fake()
    const { unmount } = render(<EarthStopHost renderer={renderer} selected={null} tab={null} />)
    expect(setSunArrivalPx).toHaveBeenLastCalledWith(200)
    setWidth(390)
    window.dispatchEvent(new Event('resize'))
    expect(setSunArrivalPx).toHaveBeenLastCalledWith(67)
    unmount()
    expect(setSunArrivalPx).toHaveBeenLastCalledWith(0)
  })

  it('clears the arrival size when the preview goes, so the classic framing is back', () => {
    setWidth(1440)
    const { renderer, setEarthArrivalPx } = fake()
    const { unmount } = render(<EarthStopHost renderer={renderer} selected={null} tab={null} />)
    unmount()
    expect(setEarthArrivalPx).toHaveBeenLastCalledWith(0)
    // And a resize after that is not heard.
    setEarthArrivalPx.mockClear()
    window.dispatchEvent(new Event('resize'))
    expect(setEarthArrivalPx).not.toHaveBeenCalled()
  })

  it('renders nothing, and touches nothing, without a renderer or for another object', () => {
    setWidth(1440)
    const none = render(<EarthStopHost renderer={null} selected="Earth" tab={null} />)
    expect(none.container.innerHTML).toBe('')
    none.unmount()
    const { renderer } = fake()
    const other = render(<EarthStopHost renderer={renderer} selected="Mars" tab="quakes" />)
    expect(other.container.innerHTML).toBe('')
  })
})

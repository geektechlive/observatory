/**
 * A wheel over an orrery label is handed to the canvas, so it zooms as it would over the
 * canvas itself (#272). The copy carries everything OrbitControls and the zoom gates read, and
 * the page scrolls or not exactly as it would over the canvas.
 */
import { describe, expect, it } from 'vitest'

import { forwardWheel } from '@/lib/orrery/forwardWheel'

const init: WheelEventInit = {
  deltaX: 3,
  deltaY: -120,
  deltaZ: 0,
  deltaMode: 1,
  clientX: 210,
  clientY: 340,
  screenX: 1210,
  screenY: 1340,
  ctrlKey: true,
  metaKey: false,
  shiftKey: true,
  altKey: false,
  bubbles: true,
  cancelable: true,
}

describe('forwardWheel (#272)', () => {
  it('dispatches a copy on the canvas with the same deltas, mode, position and keys', () => {
    const canvas = document.createElement('canvas')
    const seen: WheelEvent[] = []
    canvas.addEventListener('wheel', (e) => {
      seen.push(e)
    })
    const original = new WheelEvent('wheel', init)

    forwardWheel(original, canvas)

    expect(seen).toHaveLength(1)
    const copy = seen[0]
    expect(copy).not.toBe(original)
    expect(copy?.target).toBe(canvas)
    for (const k of [
      'deltaX',
      'deltaY',
      'deltaZ',
      'deltaMode',
      'clientX',
      'clientY',
      'screenX',
      'screenY',
      'ctrlKey',
      'metaKey',
      'shiftKey',
      'altKey',
    ] as const) {
      expect(copy?.[k], k).toBe(original[k])
    }
  })

  it('does not bubble the copy, so bubble-phase listeners above the canvas see only the original', () => {
    const parent = document.createElement('div')
    const canvas = document.createElement('canvas')
    parent.append(canvas)
    let bubbled = 0
    parent.addEventListener('wheel', () => {
      bubbled += 1
    })

    forwardWheel(new WheelEvent('wheel', init), canvas)

    expect(bubbled).toBe(0)
  })

  it('cancels the original when the canvas cancels the copy (the controls zoomed)', () => {
    const canvas = document.createElement('canvas')
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault()
    })
    const original = new WheelEvent('wheel', init)

    forwardWheel(original, canvas)

    expect(original.defaultPrevented).toBe(true)
  })

  it('leaves the original alone when the canvas lets the copy through (the page scrolls)', () => {
    const canvas = document.createElement('canvas')
    const original = new WheelEvent('wheel', init)

    forwardWheel(original, canvas)

    expect(original.defaultPrevented).toBe(false)
  })
})

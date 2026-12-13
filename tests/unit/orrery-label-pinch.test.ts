/**
 * A pinch that starts on an orrery label is handed to the canvas (#393). A touch belongs to the
 * element it lands on, so a finger on a label button never reached OrbitControls. Once two fingers
 * are down, the canvas takes every finger that is on a label; one finger stays the label's, so a
 * tap still opens it. The camera moving is pinned by `orrery-label-pinch.spec.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { handPinchToCanvas } from '@/lib/orrery/labelPinch'

const touch = (type: string, pointerId: number, x: number, y: number, isPrimary = false) =>
  new PointerEvent(type, {
    pointerId,
    pointerType: 'touch',
    isPrimary,
    clientX: x,
    clientY: y,
    bubbles: true,
    cancelable: true,
  })

describe('handPinchToCanvas (#393)', () => {
  let layer: HTMLDivElement
  let label: HTMLButtonElement
  let canvas: HTMLCanvasElement
  let downs: { id: number; x: number; y: number; type: string }[]
  let capture: ReturnType<typeof vi.fn<(id: number) => void>>
  let detach: () => void

  beforeEach(() => {
    layer = document.createElement('div')
    label = document.createElement('button')
    layer.append(label)
    canvas = document.createElement('canvas')
    capture = vi.fn<(id: number) => void>()
    canvas.setPointerCapture = capture
    downs = []
    canvas.addEventListener('pointerdown', (e) => {
      downs.push({ id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType })
    })
    detach = handPinchToCanvas(layer, canvas)
  })

  it('leaves one finger on a label alone, so a tap is still a tap', () => {
    label.dispatchEvent(touch('pointerdown', 1, 10, 10, true))
    label.dispatchEvent(touch('pointerup', 1, 10, 10, true))
    expect(downs).toEqual([])
    expect(capture).not.toHaveBeenCalled()
  })

  it('hands both fingers over when both are on labels, the first from where it is now', () => {
    label.dispatchEvent(touch('pointerdown', 1, 10, 10, true))
    label.dispatchEvent(touch('pointermove', 1, 14, 12, true))
    label.dispatchEvent(touch('pointerdown', 2, 60, 10))
    expect(downs).toEqual([
      { id: 1, x: 14, y: 12, type: 'touch' },
      { id: 2, x: 60, y: 10, type: 'touch' },
    ])
    expect(capture.mock.calls).toEqual([[1], [2]])
  })

  it('hands over the label finger when the other lands on the canvas, in either order', () => {
    label.dispatchEvent(touch('pointerdown', 1, 10, 10, true))
    canvas.dispatchEvent(touch('pointerdown', 2, 200, 10))
    expect(capture.mock.calls).toEqual([[1]])
    expect(downs.map((d) => d.id)).toEqual([2, 1])

    canvas.dispatchEvent(touch('pointerup', 1, 10, 10))
    canvas.dispatchEvent(touch('pointerup', 2, 200, 10))
    capture.mockClear()
    canvas.dispatchEvent(touch('pointerdown', 3, 200, 10, true))
    label.dispatchEvent(touch('pointerdown', 4, 10, 10))
    expect(capture.mock.calls).toEqual([[4]])
  })

  it('counts only fingers that are still down', () => {
    canvas.dispatchEvent(touch('pointerdown', 1, 200, 10, true))
    canvas.dispatchEvent(touch('pointercancel', 1, 200, 10, true))
    label.dispatchEvent(touch('pointerdown', 2, 10, 10, true))
    expect(capture).not.toHaveBeenCalled()
  })

  it('starts afresh on the first finger of a gesture, even if a lift was never seen', () => {
    canvas.dispatchEvent(touch('pointerdown', 1, 200, 10, true))
    label.dispatchEvent(touch('pointerdown', 2, 10, 10, true))
    expect(capture).not.toHaveBeenCalled()
  })

  it('skips a finger the browser no longer knows', () => {
    capture.mockImplementation((id) => {
      if (id === 1) throw new DOMException('gone', 'NotFoundError')
    })
    label.dispatchEvent(touch('pointerdown', 1, 10, 10, true))
    label.dispatchEvent(touch('pointerdown', 2, 60, 10))
    expect(downs.map((d) => d.id)).toEqual([2])
  })

  it('ignores a mouse, and stops when detached', () => {
    const mouse = { pointerId: 9, pointerType: 'mouse', isPrimary: true, bubbles: true }
    canvas.dispatchEvent(new PointerEvent('pointerdown', mouse))
    label.dispatchEvent(touch('pointerdown', 1, 10, 10))
    expect(capture).not.toHaveBeenCalled()

    detach()
    label.dispatchEvent(touch('pointerdown', 2, 60, 10))
    expect(capture).not.toHaveBeenCalled()
  })
})

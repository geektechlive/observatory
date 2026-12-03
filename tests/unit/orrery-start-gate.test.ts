import { describe, expect, it, vi } from 'vitest'

import { createStartGate } from '@/components/orrery/three/startGate'

// #333: the live Sun image is not needed for the first frame, so on the preview home it starts
// only once the poster has lifted. The gate holds a start that was asked for, and runs it when
// the hold ends; with no hold it is a plain call.
describe('createStartGate', () => {
  it('starts at once when nothing holds it', () => {
    const start = vi.fn()
    createStartGate(start).request()
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('does not start while held, and starts when the hold ends', () => {
    const start = vi.fn()
    const gate = createStartGate(start)
    gate.hold(true)
    gate.request()
    expect(start).not.toHaveBeenCalled()
    gate.hold(false)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('does not start on release if nobody asked, or the ask was cancelled', () => {
    const start = vi.fn()
    const gate = createStartGate(start)
    gate.hold(true)
    gate.hold(false)
    gate.hold(true)
    gate.request()
    gate.cancel()
    gate.hold(false)
    expect(start).not.toHaveBeenCalled()
  })
})

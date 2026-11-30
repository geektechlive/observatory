/**
 * The Earth stop's host (#283): nothing renders until Earth is chosen. (The arrival size it used to
 * set is every stop's now: `destination-arrivals.test.tsx`.)
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import { EarthStopHost } from '@/next/earth/EarthStopHost'

afterEach(cleanup)

describe('EarthStopHost', () => {
  it('renders nothing, and touches nothing, without a renderer or for another object', () => {
    const none = render(<EarthStopHost renderer={null} selected="Earth" tab={null} />)
    expect(none.container.innerHTML).toBe('')
    none.unmount()
    const touched = vi.fn()
    const renderer = new Proxy({}, { get: touched }) as unknown as OrreryRenderer
    const other = render(<EarthStopHost renderer={renderer} selected="Mars" tab="quakes" />)
    expect(other.container.innerHTML).toBe('')
    expect(touched).not.toHaveBeenCalled()
  })
})

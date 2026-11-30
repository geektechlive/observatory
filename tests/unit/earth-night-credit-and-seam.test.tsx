/**
 * #296: the night map's credit shows where the imagery credit shows (a licence term), only
 * while the night side is drawn; and the preview turns the night side on and, when it goes,
 * off again.
 */
import { cleanup, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ImageryFacts } from '@/components/orrery/ImageryFacts'
import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import { BODY_IMAGERY } from '@/lib/orrery/imagery'
import { useSkinNight } from '@/next/earth/useSkinNight'

afterEach(cleanup)

describe('the night map credit (#296)', () => {
  const night = BODY_IMAGERY.Earth.night

  it('is on Earth, and names the file the orrery loads', () => {
    // The orrery loads exactly the imagery table's file, and only the 2048 tier.
    expect(night?.texture).toBe('/textures/night-2048.webp')
    expect(night?.credit.length).toBeGreaterThan(0)
  })

  it('shows beside the day map credit when the night side is drawn', () => {
    render(<ImageryFacts body="Earth" nightSide />)
    expect(screen.getByText(new RegExp(night?.credit ?? 'x'))).toBeTruthy()
    expect(screen.getByText(BODY_IMAGERY.Earth.credit)).toBeTruthy()
    expect(screen.getByText((text) => text.includes(night?.mission ?? 'x'))).toBeTruthy()
  })

  it('is absent where the night side is not drawn (the classic inspector)', () => {
    render(<ImageryFacts body="Earth" />)
    expect(screen.queryByText(new RegExp(night?.credit ?? 'x'))).toBeNull()
  })

  it('never appears on another body', () => {
    render(<ImageryFacts body="Mars" nightSide />)
    expect(screen.queryByText(new RegExp(night?.credit ?? 'x'))).toBeNull()
  })
})

describe('useSkinNight (#296)', () => {
  const fake = () => {
    const setSkinNight = vi.fn()
    return { setSkinNight, renderer: { setSkinNight } as unknown as OrreryRenderer }
  }

  it('turns the night side on, and off when the preview goes', () => {
    const { setSkinNight, renderer } = fake()
    const { unmount } = renderHook(() => {
      useSkinNight(renderer)
    })
    expect(setSkinNight.mock.calls).toEqual([[true]])
    unmount()
    expect(setSkinNight.mock.calls).toEqual([[true], [false]])
  })

  it('does nothing without a renderer', () => {
    expect(() =>
      renderHook(() => {
        useSkinNight(null)
      }),
    ).not.toThrow()
  })
})

/**
 * The corner clock ticks every second and is essential (WCAG 2.2.2: it is the time the scene
 * shows, ADR 0040's 2026-12-02 addendum, #370). A screen reader must never announce each tick, and
 * must find the clock under a stable name that does not change with the time.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Chrome } from '@/next/chrome/Chrome'

afterEach(cleanup)

const LIVE_ANCESTOR =
  '[aria-live]:not([aria-live="off"]),[role="status"],[role="alert"],[role="log"],[role="timer"],[role="marquee"]'

function renderAt(simMs: number) {
  return render(
    <div>
      <Chrome
        find={<input aria-label="Find a body" />}
        actions={<button type="button">Controls</button>}
        items={[]}
        simMs={simMs}
        realTime
        selected={null}
        renderer={null}
      />
    </div>,
  )
}

describe('the corner clock and screen readers', () => {
  it('is not in a live region, itself or through an ancestor', () => {
    const { container } = renderAt(Date.UTC(2026, 11, 2, 18, 0, 7))
    const clock = container.querySelector('[data-clock]')
    expect(clock).not.toBeNull()
    expect(clock?.closest(LIVE_ANCESTOR)).toBeNull()
  })

  it('has a name that does not change when the time does', () => {
    const { container, rerender } = renderAt(Date.UTC(2026, 11, 2, 18, 0, 7))
    const first = screen.getByRole('group', { name: 'Scene date and time, UTC' })
    expect(first.hasAttribute('data-clock')).toBe(true)
    rerender(
      <div>
        <Chrome
          find={<input aria-label="Find a body" />}
          actions={<button type="button">Controls</button>}
          items={[]}
          simMs={Date.UTC(2026, 11, 2, 18, 0, 8)}
          realTime
          selected={null}
          renderer={null}
        />
      </div>,
    )
    expect(screen.getByRole('group', { name: 'Scene date and time, UTC' })).toBe(first)
    expect(container.querySelector('[data-clock]')?.textContent).toContain('18:00:08')
  })

  it('keeps the LIVE light, which changes rarely, as the only status in the corner', () => {
    renderAt(Date.UTC(2026, 11, 2, 18, 0, 7))
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status').hasAttribute('data-live-light')).toBe(true)
  })
})

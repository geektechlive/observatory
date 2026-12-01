/** The alerts panel paints each product id by `swpcAlertStatus`, never cyan (#298). */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SwpcAlerts } from '@/schemas/swpcAlerts'

const hooks = vi.hoisted(() => ({ useSwpcAlerts: vi.fn() }))
vi.mock('@/hooks/useSwpcAlerts', () => ({ useSwpcAlerts: hooks.useSwpcAlerts }))

const { SwpcAlertsPanel } = await import('@/components/panels/SwpcAlertsPanel')

afterEach(cleanup)

const issued = '2026-12-01 05:01:48.073'
const feed: SwpcAlerts = {
  updatedAt: '2026-12-01T06:00:00Z',
  alerts: [
    { productId: 'K05W', issued, summary: 'WARNING: Geomagnetic K-index of 5 expected' },
    { productId: 'K05A', issued, summary: 'ALERT: Geomagnetic K-index of 5' },
    { productId: 'EF3A', issued, summary: 'CONTINUED ALERT: Electron 2MeV Integral Flux' },
    { productId: 'TIVA', issued, summary: 'ALERT: Type IV Radio Emission' },
  ],
}

describe('SwpcAlertsPanel tone', () => {
  it('shows a warning as hazard, an alert as watch, a continuation as quiet ink, none as cyan', () => {
    hooks.useSwpcAlerts.mockReturnValue({
      data: feed,
      isLoading: false,
      error: null,
      dataUpdatedAt: 1,
    })
    render(<SwpcAlertsPanel />)
    expect(screen.getByText('K05W').style.color).toBe('var(--mcrn)')
    expect(screen.getByText('K05A').style.color).toBe('var(--amber)')
    expect(screen.getByText('TIVA').style.color).toBe('var(--amber)')
    expect(screen.getByText('EF3A').style.color).toBe('var(--bone-dim)')
    for (const el of screen.getAllByText(/^(K05W|K05A|EF3A|TIVA)$/)) {
      expect(el.style.color).not.toContain('signal')
    }
  })

  it('Expand shows the whole message as text; the console keeps the headline (#300)', () => {
    const text =
      'WARNING: Geomagnetic K-index of 5 expected\nValid From: 2026 Dec 01 0500 UTC\n<b>x</b>'
    hooks.useSwpcAlerts.mockReturnValue({
      data: {
        updatedAt: feed.updatedAt,
        alerts: [
          {
            productId: 'K05W',
            issued,
            summary: 'WARNING: Geomagnetic K-index of 5 expected',
            text,
          },
        ],
      },
      isLoading: false,
      error: null,
      dataUpdatedAt: 1,
    })
    const { container, rerender } = render(<SwpcAlertsPanel />)
    expect(screen.queryByText(/Valid From/)).toBeNull()
    rerender(<SwpcAlertsPanel all />)
    expect(container.textContent).toContain('Valid From: 2026 Dec 01 0500 UTC')
    // Untrusted feed text renders as text, never as markup.
    expect(container.querySelector('b')).toBeNull()
    expect(container.textContent).toContain('<b>x</b>')
  })

  it('Expand falls back to the headline when a cached body has no text', () => {
    hooks.useSwpcAlerts.mockReturnValue({
      data: feed,
      isLoading: false,
      error: null,
      dataUpdatedAt: 1,
    })
    render(<SwpcAlertsPanel all />)
    expect(screen.getByText('WARNING: Geomagnetic K-index of 5 expected')).toBeTruthy()
  })
})

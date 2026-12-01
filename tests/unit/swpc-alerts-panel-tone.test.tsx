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
})

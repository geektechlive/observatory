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

  it('lists the newest alert first, by UTC issue time, in the console and in Expand (#373)', () => {
    // Feed order is oldest first, as SWPC sends it; zone-less strings are UTC.
    const alerts: SwpcAlerts['alerts'] = [
      { productId: 'EF3A', issued: '2026-11-02 14:10:05.100', summary: 'CONTINUED ALERT: old' },
      { productId: 'K04W', issued: '2026-12-01 21:03:00.000', summary: 'WARNING: K-index 4' },
      { productId: 'ALTK04', issued: '2026-11-30 09:30:00.000', summary: 'ALERT: K-index 4' },
      { productId: 'NOTIME', issued: '', summary: 'no time sent' },
    ]
    hooks.useSwpcAlerts.mockReturnValue({
      data: { updatedAt: feed.updatedAt, alerts },
      isLoading: false,
      error: null,
      dataUpdatedAt: 1,
    })
    const codes = (c: HTMLElement) =>
      [...c.querySelectorAll('li')].map(
        (li) => li.firstElementChild?.firstElementChild?.textContent,
      )
    const { container, rerender } = render(<SwpcAlertsPanel />)
    expect(codes(container)).toEqual(['K04W', 'ALTK04', 'EF3A', 'NOTIME'])
    rerender(<SwpcAlertsPanel all />)
    expect(codes(container)).toEqual(['K04W', 'ALTK04', 'EF3A', 'NOTIME'])
    // The query's own array is never reordered.
    expect(alerts.map((a) => a.productId)).toEqual(['EF3A', 'K04W', 'ALTK04', 'NOTIME'])
  })

  it('the console keeps the newest six, not the newest of the first six (#373)', () => {
    const alerts: SwpcAlerts['alerts'] = Array.from({ length: 8 }, (_, i) => ({
      productId: `A${String(i)}`,
      issued: `2026-11-0${String(i + 1)} 00:00:00.000`,
      summary: 's',
    }))
    hooks.useSwpcAlerts.mockReturnValue({
      data: { updatedAt: feed.updatedAt, alerts },
      isLoading: false,
      error: null,
      dataUpdatedAt: 1,
    })
    const { container } = render(<SwpcAlertsPanel />)
    const codes = [...container.querySelectorAll('li')].map(
      (li) => li.firstElementChild?.firstElementChild?.textContent,
    )
    expect(codes).toEqual(['A7', 'A6', 'A5', 'A4', 'A3', 'A2'])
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

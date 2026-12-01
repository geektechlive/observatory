/**
 * The corner's LIVE light (#288, ADR 0018's addendum): it judges the stop the chosen object is at,
 * by that stop's own feeds, and the clock's word is a separate signal.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { DestinationChromeProps } from '@/components/orrery/destinationSlot'
import { Chrome } from '@/next/chrome/Chrome'
import { STOP_HEADLINES } from '@/next/chrome/stopHealth'
import { useUiStore } from '@/store/ui'

afterEach(cleanup)
beforeEach(() => {
  useUiStore.setState({ sourceHealth: {} })
})

const NOON = Date.UTC(2026, 10, 26, 14, 32, 7)

function chrome(over: Partial<DestinationChromeProps> = {}) {
  return render(
    <Chrome
      find={<input aria-label="Find a body" />}
      actions={<button type="button">Controls</button>}
      items={[]}
      simMs={NOON}
      realTime
      selected={null}
      renderer={null}
      {...over}
    />,
  )
}

const light = () => screen.getByRole('status')

describe('the LIVE light', () => {
  it('is syncing until the stop’s feeds have reported', () => {
    chrome()
    expect(light().getAttribute('data-status')).toBe('syncing')
    expect(light().textContent).toBe('Syncing')
  })

  it('judges home by home’s feeds, and an object by its own stop’s', () => {
    // Everything on Earth's list is fine, nothing else has reported: Earth is live, home is not.
    useUiStore.setState({
      sourceHealth: Object.fromEntries(STOP_HEADLINES.earth.map((n) => [n, 'ok' as const])),
    })
    const first = chrome({ selected: 'Earth' })
    expect(light().getAttribute('data-status')).toBe('live')
    expect(first.container.querySelector('[data-chrome]')?.getAttribute('data-stop')).toBe('earth')
    cleanup()
    chrome({ selected: null })
    // Home asks for the orrery's close approaches, which Earth's list does not.
    expect(light().getAttribute('data-status')).toBe('syncing')
  })

  it('is degraded when one of the stop’s feeds fails its contract, and ignores other stops’ feeds', () => {
    const health = Object.fromEntries(STOP_HEADLINES.earth.map((n) => [n, 'ok' as const]))
    useUiStore.setState({ sourceHealth: { ...health, quakes: 'error', 'mars-weather': 'error' } })
    chrome({ selected: 'Earth' })
    expect(light().getAttribute('data-status')).toBe('degraded')
    act(() => {
      useUiStore.setState({ sourceHealth: { ...health, 'mars-weather': 'error' } })
    })
    expect(light().getAttribute('data-status')).toBe('live')
  })

  it('keeps the clock’s word apart: scrubbing says Simulated and leaves the light alone', () => {
    const health = Object.fromEntries(STOP_HEADLINES.home.map((n) => [n, 'degraded' as const]))
    useUiStore.setState({ sourceHealth: health })
    chrome({ realTime: false })
    expect(screen.getByText('Simulated')).toBeTruthy()
    expect(light().getAttribute('data-status')).toBe('degraded')
  })
})

/**
 * ADR 0033 at the Earth stop (#283): the sky view's state is the address, and on the Tonight's
 * sky tab the address is the home one (`sky` and `skyat` beside `place` and `tab`), read and
 * written through viewRoute. The panel is the Sky console's own, handed another address.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SkyViewPanel } from '@/components/panels/SkyViewPanel'
import { SkyAddressContext } from '@/lib/sky/skyLink'
import { HOME_SKY_ADDRESS } from '@/next/earth/homeSkyAddress'
import { useUiStore } from '@/store/ui'

import fixture from './fixtures/tonight/c2024t5-kittpeak.json'

const query = vi.hoisted((): { result: { data: unknown; error: Error | null } } => ({
  result: { data: undefined, error: null },
}))
vi.mock('@/hooks/useCometsTonight', () => ({ useCometsTonight: () => query.result }))

const [lonText, latText] = fixture.siteGeodetic.split(',')
const KITT_PEAK = { lat: Number(latText), lon: Number(lonText) - 360, isFallback: false }
const NIGHT_T = '2026-11-08T05:00:00Z'
const HOME = '/?next=1#place=earth&tab=tonight'

const vesta = {
  id: 'sb:20000004',
  spkid: '20000004',
  name: '4 Vesta',
  h: 3.2,
  g: 0.32,
  gAssumed: false,
  elements: { epochJd: null, e: 0.09, q: 2.15, tp: 2458247.8, om: 103.8, w: 150.8, i: 7.14 },
  fine: fixture.comet.fine,
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition: vi.fn() },
    configurable: true,
  })
  useUiStore.setState({ observer: KITT_PEAK, geoStatus: 'granted' })
  query.result = {
    data: { comets: [], asteroids: [vesta], window: { fromJd: 2461321.5, toJd: 2461381.5 } },
    error: null,
  }
})

afterEach(() => {
  cleanup()
  query.result = { data: undefined, error: null }
  window.history.replaceState(null, '', '/')
})

function open(url: string, state: unknown = null) {
  window.history.replaceState(state, '', url)
  return render(
    <SkyAddressContext.Provider value={HOME_SKY_ADDRESS}>
      <SkyViewPanel />
    </SkyAddressContext.Provider>,
  )
}

describe('the sky view at the Earth stop', () => {
  it('draws nothing without a sky target in the home address', () => {
    const { container } = open(HOME)
    expect(container.textContent).toBe('')
  })

  it('draws the view for `sky` and `skyat` in the home hash', () => {
    open(`${HOME}&sky=sbc:20000004&skyat=${NIGHT_T}`)
    expect(screen.getByRole('img', { name: /4 Vesta/ })).toBeTruthy()
  })

  it('does not read the Sky console names: `t` here is the orrery clock', () => {
    const { container } = open(`${HOME}&target=sbc:20000004&t=${NIGHT_T}`)
    expect(container.textContent).toBe('')
  })

  it('"Now" drops the moment, and keeps the target, the stop, the tab and the query', () => {
    open(`${HOME}&sky=sbc:20000004&skyat=${NIGHT_T}`)
    fireEvent.click(screen.getByRole('button', { name: /^now$/i }))
    expect(window.location.search).toBe('?next=1')
    expect(window.location.hash).toBe('#place=earth&tab=tonight&sky=sbc:20000004')
  })

  it('Close removes the link and stays on the tab, as a new history entry', () => {
    open(`${HOME}&sky=sbc:20000004&skyat=${NIGHT_T}`)
    const before = window.history.length
    fireEvent.click(screen.getByRole('button', { name: /close/i }))
    expect(window.location.hash).toBe('#place=earth&tab=tonight')
    expect(window.history.length).toBe(before + 1)
  })

  it('says the sky was drawn for the orrery’s time when the orrery opened it', () => {
    open(`${HOME}&sky=sbc:20000004&skyat=${NIGHT_T}`, { skyFrom: 'orrery' })
    expect(screen.getByTestId('sky-when').textContent).toMatch(/orrery’s time/i)
  })

  it('leaves the Sky console on its own address by default', () => {
    // No provider: the panel reads `/sky/#target=`, as before.
    window.history.replaceState(null, '', `/sky/#target=sbc:20000004&t=${NIGHT_T}`)
    render(<SkyViewPanel />)
    expect(screen.getByRole('img', { name: /4 Vesta/ })).toBeTruthy()
  })
})

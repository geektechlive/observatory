import { act, cleanup, render, type RenderResult, screen } from '@testing-library/react'
import { lazy, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SatPanelInputs } from '@/components/orrery/destinationSlot'
import type { FocusStep } from '@/components/orrery/linkFocus'
import { DEFAULT_SAT_TOGGLES } from '@/components/orrery/satToggles'
import { DestinationAddress } from '@/next/destination/DestinationAddress'
import { useDestination } from '@/next/destination/destinationStore'

// The Today hub and its scene layer (#287, `TodayHome`) read live feeds; this file is about the address only.
vi.mock('@/next/today/TodayHome', () => ({ TodayHome: () => null }))

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

beforeEach(() => {
  home.mockClear()
  useDestination.setState({ at: null, tab: null, expanded: false })
})

const KEYS: Record<string, string> = {
  jupiter: 'Jupiter',
  saturn: 'Saturn',
  'naif:-31': 'naif:-31',
  'sat:25544': 'sat:25544',
}
const SATS: SatPanelInputs = {
  state: null,
  toggles: DEFAULT_SAT_TOGGLES,
  onToggles: () => undefined,
  reentries: [],
  reentryNames: {},
  reentriesAvailable: false,
  select: () => undefined,
  openOrbit: () => undefined,
  Browser: lazy(() =>
    import('@/components/orrery/SatBrowser').then((m) => ({ default: m.SatBrowser })),
  ),
}
const known = (place: string): FocusStep => ({ done: true, key: KEYS[place.toLowerCase()] ?? null })

const home = vi.fn()

function Harness({
  step = known,
  start = null,
}: {
  step?: (place: string) => FocusStep
  start?: string | null
}) {
  const [selected, setSelected] = useState<string | null>(start)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSelected('Saturn')
        }}
      >
        pick Saturn
      </button>
      <output data-testid="selected">{selected ?? 'none'}</output>
      <DestinationAddress
        selected={selected}
        select={setSelected}
        clear={() => {
          setSelected(null)
        }}
        home={home}
        step={step}
        ready
        renderer={null}
        sats={SATS}
        approaches={[]}
      />
    </>
  )
}

const selectedText = () => screen.getByTestId('selected').textContent

/** Applying an address finishes in a microtask (after the page's effects), so settle it. */
const settle = () =>
  act(async () => {
    await Promise.resolve()
  })

async function open(url: string) {
  window.history.replaceState(null, '', url)
  const length = window.history.length
  let view: RenderResult | undefined
  await act(async () => {
    view = render(<Harness />)
    await Promise.resolve()
  })
  if (!view) throw new Error('not rendered')
  return { length, view }
}

describe('DestinationAddress and the history (#281)', () => {
  it('the frame words open their stop, and the address is rewritten in place (#286)', async () => {
    // `beyond` is Voyager 1, the craft whose pick arrives at the heliosphere frame; its tab stays.
    const { length } = await open('/?next=1#place=beyond&tab=exoplanets')
    expect(selectedText()).toBe('naif:-31')
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe('#place=naif:-31&tab=exoplanets')
  })

  it('loading an address with a place opens it without adding a history entry', async () => {
    const { length } = await open('/?next=1#place=jupiter&tab=now')
    expect(selectedText()).toBe('Jupiter')
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe('#place=jupiter&tab=now')
    expect(window.location.search).toBe('?next=1')
  })

  it('the Earth orbit words open the ISS, and the address is rewritten in place (#284)', async () => {
    const { length } = await open('/?next=1#place=earth-orbit&tab=altitude')
    expect(selectedText()).toBe('sat:25544')
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe('#place=sat:25544&tab=altitude')
  })

  it('a satellite with no tab is left as it is: the first tab, Now, is implied (#284)', async () => {
    await open('/?next=1#place=sat:25544')
    expect(selectedText()).toBe('sat:25544')
    expect(window.location.hash).toBe('#place=sat:25544')
  })

  it('a junk tab is replaced in place, not pushed', async () => {
    const { length } = await open('/?next=1#place=jupiter&tab=junk')
    expect(selectedText()).toBe('Jupiter')
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe('#place=jupiter&tab=now')
  })

  it('an orrery link focus opens its object, and the route map rewrites it to its place in place (#289)', async () => {
    const { length } = await open('/?next=1#focus=Jupiter')
    expect(selectedText()).toBe('Jupiter')
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe('#place=jupiter')
  })

  it('a re-render changes neither the address nor the history', async () => {
    const { length, view } = await open('/?next=1#place=jupiter&tab=junk')
    const hash = window.location.hash
    view.rerender(<Harness />)
    view.rerender(<Harness />)
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe(hash)
  })

  it("the visitor's own pick is one new history entry", async () => {
    const { length } = await open('/?next=1')
    await act(async () => {
      screen.getByRole('button', { name: 'pick Saturn' }).click()
      await Promise.resolve()
    })
    expect(window.location.hash).toBe('#place=saturn&tab=now')
    expect(window.history.length).toBe(length + 1)
  })

  it('Back to an address with no place closes the panel and adds no entry', async () => {
    const { length } = await open('/?next=1#place=jupiter&tab=now')
    expect(selectedText()).toBe('Jupiter')
    await act(async () => {
      window.history.replaceState(null, '', '/?next=1')
      window.dispatchEvent(new PopStateEvent('popstate'))
      await Promise.resolve()
    })
    expect(selectedText()).toBe('none')
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe('')
  })

  it('leaving a stop for home takes the camera home, once (#304)', async () => {
    await open('/?next=1#place=jupiter&tab=now')
    expect(home).not.toHaveBeenCalled()
    await act(async () => {
      window.history.replaceState(null, '', '/?next=1')
      window.dispatchEvent(new PopStateEvent('popstate'))
      await Promise.resolve()
    })
    expect(selectedText()).toBe('none')
    expect(home).toHaveBeenCalledTimes(1)
  })

  it('a pick, and a load at home, do not take the camera home (#304)', async () => {
    await open('/?next=1')
    await act(async () => {
      screen.getByRole('button', { name: 'pick Saturn' }).click()
      await Promise.resolve()
    })
    expect(selectedText()).toBe('Saturn')
    expect(home).not.toHaveBeenCalled()
  })

  it('an unknown place is replaced by what is shown, without a new entry', async () => {
    const { length } = await open('/?next=1#place=not-a-place&tab=now')
    expect(selectedText()).toBe('none')
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe('')
    expect(window.location.search).toBe('?next=1')
  })

  it('an unknown place beside an open object leaves the address saying that object', async () => {
    window.history.replaceState(null, '', '/?next=1#place=nowhere')
    const length = window.history.length
    await act(async () => {
      render(<Harness start="Jupiter" />)
      await Promise.resolve()
    })
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe('#place=jupiter&tab=now')
  })

  it('waits for a place whose data has not arrived, then opens it (a dwarf, a comet, a satellite)', async () => {
    let arrived = false
    const step = (place: string): FocusStep =>
      arrived && place === 'sbc:20134340' ? { done: true, key: 'sbc:20134340' } : { done: false }
    window.history.replaceState(null, '', '/?next=1#place=sbc:20134340&tab=now')
    const length = window.history.length
    let view: RenderResult | undefined
    await act(async () => {
      view = render(<Harness step={step} />)
      await Promise.resolve()
    })
    expect(selectedText()).toBe('none')
    // Nothing is written over the address while it waits.
    expect(window.location.hash).toBe('#place=sbc:20134340&tab=now')
    arrived = true
    await act(async () => {
      view?.rerender(<Harness step={(p) => step(p)} />)
      await Promise.resolve()
    })
    await settle()
    expect(selectedText()).toBe('sbc:20134340')
    expect(window.history.length).toBe(length)
    expect(window.location.hash).toBe('#place=sbc:20134340&tab=now')
  })
})

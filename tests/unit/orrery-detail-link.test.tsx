import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { parseOrreryLink } from '@/components/orrery/orreryLink'
import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import { useOrreryLink } from '@/components/orrery/useOrreryLink'
import { useOrreryView } from '@/store/orreryView'

// The detail link (#203), applied through the guide's path (`apply`), the only way a link reaches
// the scene since the flip (#292): the address is the home's `place=` and `tab=` and is not read here.

const CATALOG = [
  { key: 'Mars', label: 'Mars' },
  { key: 'naif:-31', label: 'Voyager 1' },
]
const RENDERER = {} as unknown as OrreryRenderer

interface Props {
  hasModel: (key: string) => boolean
  satFound: boolean
  satSettled: boolean
  satVersion: number
}

const base: Props = {
  hasModel: () => true,
  satFound: false,
  satSettled: false,
  satVersion: 0,
}

function mount(initial: Partial<Props> = {}) {
  return renderHook(
    (p: Props) => {
      const selected = useOrreryView((s) => s.selected)
      const preset = useOrreryView((s) => s.preset)
      return useOrreryLink({
        renderer: RENDERER,
        catalog: CATALOG,
        settled: true,
        selected,
        preset,
        select: useOrreryView.getState().setSelected,
        applyPreset: useOrreryView.getState().setPreset,
        requestLookup: vi.fn(),
        lookupFailed: false,
        sats: {
          has: () => p.satFound,
          settled: p.satSettled,
          allOn: true,
          version: p.satVersion,
          openOrbit: vi.fn(),
          widen: vi.fn(),
          restore: vi.fn(),
        },
        clearSelection: () => {
          useOrreryView.getState().setSelected(null)
        },
        hasModel: p.hasModel,
      })
    },
    { initialProps: { ...base, ...initial } },
  )
}

const detail = () => useOrreryView.getState().detail
const selected = () => useOrreryView.getState().selected

type Hook = ReturnType<typeof mount>

/** Applies a link written in the old hash form, as a guide lesson applies its link. */
function apply(hook: Hook, hash: string) {
  act(() => {
    hook.result.current(parseOrreryLink(hash))
  })
}

beforeEach(() => {
  useOrreryView.setState({ selected: null, preset: null, detail: null })
})
afterEach(cleanup)

describe('the detail link (#203)', () => {
  it('openDetail does nothing unless the key is the selection', () => {
    useOrreryView.setState({ selected: 'Mars', detail: null })
    act(() => {
      useOrreryView.getState().openDetail('naif:-31')
    })
    expect(detail()).toBeNull()
    expect(selected()).toBe('Mars')
    act(() => {
      useOrreryView.getState().openDetail('Mars')
    })
    expect(detail()).toBe('Mars')
  })

  it('a visitor opening the detail while a link waits keeps it open (A)', () => {
    useOrreryView.setState({ selected: 'sat:25544' })
    const hook = mount()
    apply(hook, '#focus=sat:25544')
    // The object is already selected; the visitor opens its detail before the link resolves.
    act(() => {
      useOrreryView.getState().openDetail('sat:25544')
    })
    hook.rerender({ ...base, satFound: true, satSettled: true, satVersion: 1 })
    expect(detail()).toBe('sat:25544')
  })

  it('a visitor closing the detail while a link waits keeps it closed (B)', () => {
    useOrreryView.setState({ selected: 'sat:25544', detail: 'sat:25544' })
    const hook = mount()
    apply(hook, '#focus=sat:25544&detail=1')
    act(() => {
      useOrreryView.getState().closeDetail()
    })
    hook.rerender({ ...base, satFound: true, satSettled: true, satVersion: 1 })
    expect(detail()).toBeNull()
  })

  it('a link with detail and a focus that resolves at once opens the detail', () => {
    const hook = mount()
    apply(hook, '#focus=Mars&detail=1')
    expect(selected()).toBe('Mars')
    expect(detail()).toBe('Mars')
  })

  it('opens only after a late focus resolves (a satellite group still loading)', () => {
    const hook = mount()
    apply(hook, '#focus=sat:25544&detail=1')
    expect(detail()).toBeNull()
    expect(selected()).toBeNull()
    hook.rerender({ ...base, satFound: true, satSettled: true, satVersion: 1 })
    expect(selected()).toBe('sat:25544')
    expect(detail()).toBe('sat:25544')
  })

  it('a focus that never resolves selects nothing and opens no detail', () => {
    const hook = mount()
    apply(hook, '#focus=sat:99999&detail=1')
    hook.rerender({ ...base, satFound: false, satSettled: true, satVersion: 1 })
    expect(selected()).toBeNull()
    expect(detail()).toBeNull()
  })

  it('an object with no model keeps the focus, opens the inspector and opens no detail', () => {
    const hook = mount({ hasModel: () => false })
    apply(hook, '#focus=Mars&detail=1')
    expect(selected()).toBe('Mars')
    expect(detail()).toBeNull()
  })

  it('a detail with no focus is ignored', () => {
    const hook = mount()
    apply(hook, '#detail=1')
    expect(selected()).toBeNull()
    expect(detail()).toBeNull()
  })

  it('choosing another object closes the detail', () => {
    const hook = mount()
    apply(hook, '#focus=Mars&detail=1')
    expect(detail()).toBe('Mars')
    act(() => {
      useOrreryView.getState().setSelected('naif:-31')
    })
    expect(detail()).toBeNull()
  })

  it('does not touch the address', () => {
    window.history.replaceState(null, '', '/#place=earth&tab=now')
    const hook = mount()
    apply(hook, '#focus=Mars&detail=1')
    act(() => {
      useOrreryView.getState().closeDetail()
    })
    expect(window.location.pathname + window.location.hash).toBe('/#place=earth&tab=now')
  })
})

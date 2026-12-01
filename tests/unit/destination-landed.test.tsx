import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useLanded } from '@/next/destination/useLanded'

/**
 * The destination panel opens once the flight lands (#349): `useLanded` reads the orrery canvas's
 * `data-orrery-landed` mark through a MutationObserver (no polling).
 */

afterEach(cleanup)

let reduced = false

beforeEach(() => {
  reduced = false
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion') && reduced,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

function Probe({ objectKey }: { objectKey: string }) {
  return <p>{useLanded(objectKey) ? 'open' : 'waiting'}</p>
}

/** The page's canvas host: the stage mode, and (once WebGL is up) the canvas. */
function host(mode: 'loading' | 'webgl' | 'unavailable', landed?: string): HTMLElement | null {
  const el = document.createElement('div')
  el.dataset['orreryMode'] = mode
  if (mode === 'webgl') {
    const canvas = document.createElement('canvas')
    canvas.dataset['orreryWebgl'] = ''
    if (landed !== undefined) canvas.dataset['orreryLanded'] = landed
    el.append(canvas)
  }
  document.body.append(el)
  return el
}

const canvasOf = (el: HTMLElement) => el.querySelector('canvas') as HTMLCanvasElement
const flush = () => act(() => new Promise((r) => setTimeout(r, 0)))

describe('useLanded', () => {
  it('waits while the flight is on and opens when the canvas says the pick has landed', async () => {
    const el = host('webgl') as HTMLElement
    render(<Probe objectKey="Earth" />)
    expect(screen.getByText('waiting')).toBeTruthy()

    canvasOf(el).dataset['orreryLanded'] = 'Earth'
    await flush()

    expect(screen.getByText('open')).toBeTruthy()
  })

  it('keeps waiting while the mark names another object', async () => {
    const el = host('webgl', 'Mars') as HTMLElement
    render(<Probe objectKey="Earth" />)

    expect(screen.getByText('waiting')).toBeTruthy()
    canvasOf(el).dataset['orreryLanded'] = 'Jupiter'
    await flush()
    expect(screen.getByText('waiting')).toBeTruthy()
  })

  it('opens at once when the pick has already landed', () => {
    host('webgl', 'Earth')
    render(<Probe objectKey="Earth" />)
    expect(screen.getByText('open')).toBeTruthy()
  })

  it('waits for the canvas while the renderer is still loading, then for the mark', async () => {
    const el = host('loading') as HTMLElement
    render(<Probe objectKey="Earth" />)
    expect(screen.getByText('waiting')).toBeTruthy()

    el.dataset['orreryMode'] = 'webgl'
    const canvas = document.createElement('canvas')
    canvas.dataset['orreryWebgl'] = ''
    el.append(canvas)
    await flush()
    expect(screen.getByText('waiting')).toBeTruthy()

    canvas.dataset['orreryLanded'] = 'Earth'
    await flush()
    expect(screen.getByText('open')).toBeTruthy()
  })

  it('opens at once when WebGL failed', () => {
    host('unavailable')
    render(<Probe objectKey="Earth" />)
    expect(screen.getByText('open')).toBeTruthy()
  })

  it('opens at once when there is no orrery stage at all', () => {
    render(<Probe objectKey="Earth" />)
    expect(screen.getByText('open')).toBeTruthy()
  })

  it('opens at once under reduced motion', () => {
    reduced = true
    host('webgl')
    render(<Probe objectKey="Earth" />)
    expect(screen.getByText('open')).toBeTruthy()
  })

  it('stays open once landed, when the visitor then moves the camera and the mark goes', async () => {
    const el = host('webgl', 'Earth') as HTMLElement
    render(<Probe objectKey="Earth" />)
    expect(screen.getByText('open')).toBeTruthy()

    // A preset chosen with the panel up clears the mark; the panel is not a flight's to close.
    delete canvasOf(el).dataset['orreryLanded']
    await flush()
    expect(screen.getByText('open')).toBeTruthy()
  })

  it('waits again for another object, even when the first had landed', async () => {
    const el = host('webgl', 'Earth') as HTMLElement
    const view = render(<Probe objectKey="Earth" />)
    expect(screen.getByText('open')).toBeTruthy()

    delete canvasOf(el).dataset['orreryLanded']
    view.rerender(<Probe objectKey="Mars" />)
    await flush()
    expect(screen.getByText('waiting')).toBeTruthy()

    canvasOf(el).dataset['orreryLanded'] = 'Mars'
    await flush()
    expect(screen.getByText('open')).toBeTruthy()
  })

  it('sees a canvas host added to the stage after it subscribed', async () => {
    const stage = document.createElement('section')
    stage.dataset['orreryStage'] = ''
    document.body.append(stage)
    render(<Probe objectKey="Earth" />)
    // The stage has no canvas host yet: it is still being drawn, so the panel waits.
    const el = document.createElement('div')
    el.dataset['orreryMode'] = 'webgl'
    const canvas = document.createElement('canvas')
    canvas.dataset['orreryWebgl'] = ''
    el.append(canvas)

    stage.append(el)
    await flush()
    expect(screen.getByText('waiting')).toBeTruthy()

    canvas.dataset['orreryLanded'] = 'Earth'
    await flush()
    expect(screen.getByText('open')).toBeTruthy()
  })

  it('disconnects its observer on unmount', () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect')
    host('webgl')
    const { unmount } = render(<Probe objectKey="Earth" />)
    unmount()
    expect(disconnect).toHaveBeenCalled()
    disconnect.mockRestore()
  })
})

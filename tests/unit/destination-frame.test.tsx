import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Inspector } from '@/components/orrery/Inspector'
import { DestinationFrame } from '@/next/destination/DestinationFrame'
import { useDestination } from '@/next/destination/destinationStore'
import { FOLLOW_KEY, useFollow } from '@/next/destination/followStore'

afterEach(cleanup)

const BACK_OUT = 'Back out to the solar system'

beforeEach(() => {
  window.localStorage.clear()
  useFollow.setState({ keys: [] })
  useDestination.setState({ at: null, tab: null, expanded: false })
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function mount(onClose = vi.fn()) {
  return render(
    <Inspector
      body="Jupiter"
      simMs={Date.UTC(2026, 10, 28)}
      onClose={onClose}
      frame={DestinationFrame}
    />,
  )
}

describe('the destination panel (#281)', () => {
  it('shows the title, a Follow star, Expand, Close and a Now tab holding the Inspector card', async () => {
    mount()
    expect(screen.getByRole('heading', { name: 'Jupiter' })).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Follow Jupiter' }).getAttribute('aria-pressed'),
    ).toBe('false')
    expect(screen.getByRole('button', { name: 'Expand' })).toBeTruthy()
    expect(screen.getByRole('button', { name: BACK_OUT })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Now' }).getAttribute('aria-selected')).toBe('true')
    // The card of live numbers is the same component the classic drawer shows.
    // The Now tab loads with its first show (#345): the card is there once it has.
    await screen.findByRole('button', { name: 'Details and sources' })
    expect(screen.getByRole('tabpanel', { name: 'Now' }).textContent).toContain('From the Sun')
  })

  it('Follow toggles aria-pressed and is kept in localStorage', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Follow Jupiter' }))
    expect(
      screen.getByRole('button', { name: 'Follow Jupiter' }).getAttribute('aria-pressed'),
    ).toBe('true')
    expect(JSON.parse(window.localStorage.getItem(FOLLOW_KEY) ?? '[]')).toEqual(['Jupiter'])
  })

  it('Expand sets aria-expanded, moves focus to the title, and Collapse returns it to the control', () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
    const aside = screen.getByRole('complementary')
    expect(aside.hasAttribute('data-expanded')).toBe(true)
    expect(aside.getAttribute('data-side')).toBe('right')
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Jupiter' }))
    fireEvent.click(screen.getByRole('button', { name: 'Collapse' }))
    expect(aside.hasAttribute('data-expanded')).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Expand' }))
  })

  it('Esc collapses and takes the key, so the page does not also deselect; with nothing expanded it is left alone', () => {
    mount()
    expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
    let notPrevented = true
    act(() => {
      notPrevented = fireEvent.keyDown(document.body, { key: 'Escape' })
    })
    expect(notPrevented).toBe(false)
    expect(screen.getByRole('complementary').hasAttribute('data-expanded')).toBe(false)
  })

  it('forgets the expansion when the panel closes, and does not move focus when it opens again', () => {
    const first = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
    expect(screen.getByRole('complementary').hasAttribute('data-expanded')).toBe(true)
    first.unmount()
    mount()
    expect(screen.getByRole('complementary').hasAttribute('data-expanded')).toBe(false)
    expect(document.activeElement).toBe(document.body)
  })

  it('does not move focus on a mount, even when the store still says expanded', () => {
    useDestination.setState({ at: 'Jupiter', tab: null, expanded: true })
    mount()
    expect(document.activeElement).toBe(document.body)
  })

  it('Expand does not claim to control anything (aria-expanded is enough)', () => {
    mount()
    expect(screen.getByRole('button', { name: 'Expand' }).hasAttribute('aria-controls')).toBe(false)
  })

  it('Back out to the solar system calls onClose', () => {
    const onClose = vi.fn()
    mount(onClose)
    fireEvent.click(screen.getByRole('button', { name: BACK_OUT }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('shows one line of context under the name, from the data the card has', () => {
    mount()
    const line = screen.getByTestId('destination-context')
    expect(line.textContent).toMatch(/^Gas giant, \d+\.\d au from the Sun$/)
    expect(screen.getByRole('complementary').getAttribute('aria-describedby')).toBe(line.id)
  })

  it('titles the Near Earth stop with its own name and keeps the object in the context line', () => {
    render(
      <Inspector
        body="L1"
        simMs={Date.UTC(2026, 10, 28)}
        onClose={vi.fn()}
        frame={DestinationFrame}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Near Earth' })).toBeTruthy()
    expect(screen.getByTestId('destination-context').textContent).toBe(
      'L1: Sun-Earth Lagrange point, 1.5 million km sunward of Earth',
    )
  })

  it('titles the Beyond stop with its own name and keeps the craft in the context line', () => {
    render(
      <DestinationFrame
        title="Voyager 1"
        headingId="h"
        bodyId="b"
        factsButton={null}
        factsState={undefined}
        objectKey="naif:-31"
        classes={{ inspector: '', head: '', title: '', body: '', button: '' }}
        context="Spacecraft, 170 au from the Sun"
        onClose={vi.fn()}
      >
        <p>card</p>
      </DestinationFrame>,
    )
    expect(screen.getByRole('heading', { name: 'Beyond' })).toBeTruthy()
    expect(screen.getByTestId('destination-context').textContent).toBe(
      'Voyager 1: Spacecraft, 170 au from the Sun',
    )
    // Follow still names the object, not the stop.
    expect(screen.getByRole('button', { name: 'Follow Voyager 1' })).toBeTruthy()
  })

  it('on a phone the button reads Back out but keeps its full accessible name', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    mount()
    const button = screen.getByRole('button', { name: BACK_OUT })
    expect(button.textContent).toBe('Back out')
  })

  it('an object with no stop of its own gets the fallback stop and its one tab, whatever the address says', () => {
    useDestination.getState().setTab('Jupiter', 'nonsense')
    mount()
    expect(screen.getByRole('tab', { name: 'Now' }).getAttribute('aria-selected')).toBe('true')
  })

  it('the classic Inspector, with no frame, has no tabs, Follow or Expand', () => {
    render(<Inspector body="Jupiter" simMs={Date.UTC(2026, 10, 28)} onClose={vi.fn()} />)
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.queryByRole('button', { name: /Follow|Expand/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })
})

import { readFileSync } from 'node:fs'

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Inspector } from '@/components/orrery/Inspector'
import { DestinationFrame } from '@/next/destination/DestinationFrame'
import { useDestination } from '@/next/destination/destinationStore'

afterEach(cleanup)

beforeEach(() => {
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

const SIM_MS = Date.UTC(2026, 10, 28)

describe('the minor-object card in the Now tab (#345)', () => {
  it('shows Jupiter’s big numbers and sentence, with the Inspector’s card behind a closed disclosure', async () => {
    render(<Inspector body="Jupiter" simMs={SIM_MS} onClose={() => {}} frame={DestinationFrame} />)

    const toggle = await screen.findByRole('button', { name: 'Details and sources' })
    const lead = document.querySelector('[data-lead]')
    expect(lead?.textContent).toContain('From the Sun')
    expect(lead?.textContent).toMatch(/Jupiter is .+ from the Sun/)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    // The Inspector's own rows are all still in the card, behind the disclosure.
    const detail = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(detail?.getAttribute('data-open')).toBe('false')
    expect(detail?.textContent).toContain('Scientific data')
    expect(detail?.textContent).toContain('Position type')
    expect(detail?.textContent).toContain('Credit')
  })

  it('opens the details on the toggle', async () => {
    render(<Inspector body="Jupiter" simMs={SIM_MS} onClose={() => {}} frame={DestinationFrame} />)

    const toggle = await screen.findByRole('button', { name: 'Details and sources' })
    fireEvent.click(toggle)

    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')?.dataset.open).toBe(
      'true',
    )
  })

  it('keeps the lead whole while a glossary note is open on one of its terms', async () => {
    render(<Inspector body="Jupiter" simMs={SIM_MS} onClose={() => {}} frame={DestinationFrame} />)
    await screen.findByRole('button', { name: 'Details and sources' })
    const lead = () => document.querySelector('[data-lead]')?.textContent ?? ''
    const before = lead()

    fireEvent.click(screen.getByRole('button', { name: 'Light time' }))
    await screen.findByRole('note')

    expect(lead()).toBe(before)
    expect(lead()).toContain('light takes')
  })

  it('leaves what a closed disclosure hides out of the Look closer and Remove actions', () => {
    const css = readFileSync('src/next/destination/minor/minor.module.css', 'utf8')
    const kept = /\[data-open='false'\] > (:not\([^{]*\)) \{/.exec(css)?.[1] ?? ''
    const detail = document.createElement('div')
    detail.innerHTML = `
      <button id="look">Look closer</button>
      <p id="gone">Kind line</p>
      <dl id="facts"><dt>From the Sun</dt><dd>1</dd></dl>
      <p id="remove"><button>Remove from orrery</button></p>
      <p id="status" role="status">Loading</p>`

    const hidden = Array.from(detail.querySelectorAll(`:scope > ${kept}`)).map((el) => el.id)

    expect(hidden).toEqual(['gone', 'facts'])
  })

  it('closes the details again when another object is chosen', async () => {
    const view = render(
      <Inspector body="Jupiter" simMs={SIM_MS} onClose={() => {}} frame={DestinationFrame} />,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Details and sources' }))

    view.rerender(
      <Inspector body="Saturn" simMs={SIM_MS} onClose={() => {}} frame={DestinationFrame} />,
    )

    const toggle = await screen.findByRole('button', { name: 'Details and sources' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('keeps a button inside a paragraph (a lookup’s Remove) out of what the closed disclosure hides', () => {
    const css = readFileSync('src/next/destination/minor/minor.module.css', 'utf8')

    expect(css).toMatch(/\[data-open='false'\] > :not\([^)]*p:has\(> button\)/)
  })

  it('shows the Inspector’s card open, with no lead, for an object it has no numbers for', async () => {
    render(<Inspector body="naif:-1" simMs={SIM_MS} onClose={() => {}} frame={DestinationFrame} />)

    await screen.findByText('Not in the current data.')
    expect(document.querySelector('[data-lead]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Details and sources' })).toBeNull()
    expect(document.querySelector('[data-open="true"]')?.textContent).toContain(
      'Not in the current data.',
    )
  })
})

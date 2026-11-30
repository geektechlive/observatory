/**
 * Following (#288): the starred places, named from what Find can find, and a pick flies there
 * through the address, exactly as a pick in the Today hub does (`pickItem`, ADR 0036).
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { CatalogItem } from '@/components/orrery/catalog'
import { Following } from '@/next/chrome/Following'
import { followLabel } from '@/next/chrome/followLabel'
import { useFollow } from '@/next/destination/followStore'

afterEach(cleanup)

const ITEMS: CatalogItem[] = [
  { key: 'Earth', label: 'Earth', kind: 'planet', group: 'Solar system', available: true },
  { key: 'naif:-31', label: 'Voyager 1', kind: 'craft', group: 'Deep space', available: true },
]

beforeEach(() => {
  window.location.hash = ''
  useFollow.setState({ keys: [] })
})

describe('followLabel', () => {
  it('names a key from the catalog, and falls back to something readable', () => {
    expect(followLabel('naif:-31', ITEMS)).toBe('Voyager 1')
    expect(followLabel('sat:25544', ITEMS)).toBe('Satellite 25544')
    expect(followLabel('sb:2012XM145', [])).toBe('Asteroid 2012XM145')
    expect(followLabel('sbc:50788063', [])).toBe('Small body 50788063')
    expect(followLabel('Pluto', [])).toBe('Pluto')
  })
})

describe('Following', () => {
  it('shows the count, and says what to do when nothing is followed', () => {
    render(<Following items={ITEMS} />)
    const button = screen.getByRole('button', { name: /Following/ })
    expect(button.textContent).toContain('0')
    fireEvent.click(button)
    expect(screen.getByRole('region', { name: 'Following' }).textContent).toContain(
      'Press a place’s star to add it',
    )
  })

  it('lists the starred places by name, in the order followed', () => {
    useFollow.setState({ keys: ['naif:-31', 'Earth'] })
    render(<Following items={ITEMS} />)
    fireEvent.click(screen.getByRole('button', { name: /Following/ }))
    const list = within(screen.getByRole('region', { name: 'Following' }))
    expect(list.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Voyager 1★',
      'Earth★',
    ])
  })

  it('flies to a pick by writing its place to the address, and closes', () => {
    useFollow.setState({ keys: ['naif:-31'] })
    render(<Following items={ITEMS} />)
    fireEvent.click(screen.getByRole('button', { name: /Following/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Voyager 1' }))
    expect(window.location.hash).toContain('place=naif:-31')
    expect(screen.queryByRole('region', { name: 'Following' })).toBeNull()
  })

  it('stops following from the list', () => {
    useFollow.setState({ keys: ['Earth'] })
    render(<Following items={ITEMS} />)
    fireEvent.click(screen.getByRole('button', { name: /Following/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Stop following Earth' }))
    expect(useFollow.getState().keys).toEqual([])
  })

  it('Escape closes it, takes the key, and returns focus to the button', () => {
    useFollow.setState({ keys: ['Earth'] })
    render(<Following items={ITEMS} />)
    const button = screen.getByRole('button', { name: /Following/ })
    fireEvent.click(button)
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => {
      document.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
    expect(screen.queryByRole('region', { name: 'Following' })).toBeNull()
    expect(document.activeElement).toBe(button)
  })
})

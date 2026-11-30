/**
 * The Today hub's list and its pick (#287): feed text is untrusted and renders as text only, a
 * hazard says so in words as well as colour, a pick writes the place and tab into the address
 * through viewRoute (keeping the address's other keys), and the list says what it is when empty.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { pickItem } from '@/next/today/pickItem'
import { TodayTab } from '@/next/today/tabs/TodayTab'
import { TodayContext } from '@/next/today/todayContext'
import type { FeedItem } from '@/next/today/todayFeed'

afterEach(cleanup)

const item = (over: Partial<FeedItem>): FeedItem => ({
  id: 'x',
  kind: 'event',
  tag: 'EVENT',
  lead: null,
  title: 'A title',
  detail: 'A detail',
  timeMs: null,
  key: 'Earth',
  tab: 'hazards',
  hazard: false,
  pulse: false,
  rank: 10,
  followed: false,
  ...over,
})

function show(
  items: FeedItem[],
  ready = true,
  pick = vi.fn(),
  { all = items, expanded = false }: { all?: FeedItem[]; expanded?: boolean } = {},
) {
  render(
    <TodayContext.Provider value={{ items, all, ready, pick, expanded }}>
      <TodayTab />
    </TodayContext.Provider>,
  )
  return pick
}

describe('the Today list', () => {
  it('renders an untrusted title and detail as plain text, never as markup', () => {
    show([
      item({
        title: '<img src=x onerror=alert(1)> fire',
        detail: '<script>alert(1)</script>',
      }),
    ])
    expect(document.querySelector('img')).toBeNull()
    expect(document.querySelector('script')).toBeNull()
    expect(screen.getByText('<img src=x onerror=alert(1)> fire')).toBeTruthy()
    expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy()
  })

  it('marks an item about a followed place with a star, and says so to a screen reader', () => {
    show([
      item({ id: 'f', title: 'Followed one', followed: true }),
      item({ id: 'n', title: 'Other' }),
    ])
    expect(screen.getByRole('button', { name: /Followed:\s*Followed one/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Other/ }).textContent).not.toContain('★')
  })

  it('counts the things to look at, in two digits', () => {
    show([item({ id: 'a' }), item({ id: 'b' }), item({ id: 'c' })])
    expect(document.querySelector('[data-today-count]')?.textContent).toBe('03')
    expect(document.body.textContent).toContain('things to look at')
  })

  it('says "thing to look at" for one item', () => {
    show([item({ id: 'a' })])
    expect(document.querySelector('[data-today-count]')?.textContent).toBe('01')
    expect(document.body.textContent).toContain('01thing to look at')
  })

  it('says "Hazard" to a screen reader for a hazard, and marks it for the hazard colour', () => {
    show([
      item({
        id: 'h',
        kind: 'quake',
        hazard: true,
        lead: { value: '6.4', unit: 'M' },
        title: 'Strongest quake',
      }),
      item({ id: 'n', title: 'An event' }),
    ])
    const hazard = screen.getByRole('button', { name: /Hazard:\s*Strongest quake/ })
    expect(hazard.hasAttribute('data-hazard')).toBe(true)
    expect(screen.getByRole('button', { name: /An event/ }).hasAttribute('data-hazard')).toBe(false)
  })

  it('shows the lead figure and its unit, or the tag where an item has none', () => {
    show([
      item({ id: 'a', lead: { value: '5.7', unit: 'M' } }),
      item({ id: 'b', tag: 'NOAA ALERT' }),
    ])
    expect(screen.getByText('5.7')).toBeTruthy()
    expect(screen.getByText('M')).toBeTruthy()
    expect(screen.getByText('NOAA ALERT')).toBeTruthy()
  })

  it('hands the picked item to the hub', () => {
    const picked = item({ id: 'a', title: 'Pick me' })
    const pick = show([picked, item({ id: 'b' })])
    fireEvent.click(screen.getByRole('button', { name: /Pick me/ }))
    expect(pick).toHaveBeenCalledWith(picked)
  })

  it('says it is reading while no source has answered, and that it is quiet once one has', () => {
    show([], false)
    expect(screen.getByRole('status').textContent).toBe('Loading today’s list…')
    cleanup()
    show([], true)
    expect(screen.getByRole('status').textContent).toContain('Nothing new right now')
  })

  it('credits Space-Track.org (re-entry predictions are its data), even when the list is empty', () => {
    show([], true)
    expect(document.body.textContent).toContain('Space-Track.org')
  })
})

describe('picking an item', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/?next=1')
  })

  it('writes the place and tab into the address as a new history entry', () => {
    const before = window.history.length
    pickItem({ key: 'Earth', tab: 'quakes' })
    expect(window.location.hash).toBe('#place=earth&tab=quakes')
    expect(window.location.search).toBe('?next=1')
    expect(window.history.length).toBe(before + 1)
  })

  it('writes a scene key as it is, and no tab when the item names none', () => {
    pickItem({ key: 'sb:524522', tab: null })
    expect(window.location.hash).toBe('#place=sb:524522')
  })

  it('keeps the address’s other keys, and replaces an earlier place', () => {
    window.history.replaceState(null, '', '/?next=1#t=2026-11-01&place=mars&tab=weather')
    pickItem({ key: 'Sun', tab: 'wind' })
    expect(window.location.hash).toBe('#t=2026-11-01&place=sun&tab=wind')
  })

  it('tells the address listeners, so the destination address flies there', () => {
    const heard = vi.fn()
    window.addEventListener('observatory:location', heard)
    pickItem({ key: 'Earth', tab: 'quakes' })
    window.removeEventListener('observatory:location', heard)
    expect(heard).toHaveBeenCalledTimes(1)
  })
})

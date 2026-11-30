/**
 * The Today handle and sheet on a phone (#288): the stage is the whole screen, so the hub is a
 * handle at its foot (above the time bar) that a tap, a key or a drag up raises as a sheet, and a
 * tap on the handle again, a drag down or Escape lowers. Focus goes into the sheet and back to the
 * handle; nothing loops; reduced motion cuts the rise.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { FeedItem } from '@/next/today/todayFeed'
import { TodaySheet } from '@/next/today/TodaySheet'

afterEach(cleanup)

const item: FeedItem = {
  id: 'q',
  kind: 'event',
  tag: 'QUAKE',
  lead: null,
  title: 'Strongest quake',
  detail: 'Somewhere',
  timeMs: null,
  key: 'Earth',
  tab: 'quakes',
  hazard: false,
  pulse: false,
  rank: 10,
  followed: false,
}

const feed = { items: [item], all: [item], ready: true }
const handle = () => screen.getByRole('button', { name: /^Today/ })
const hub = () => document.querySelector('[data-today-hub]')

describe('the handle', () => {
  it('is a button that says what it opens, with the hub not drawn until it is raised', () => {
    render(<TodaySheet feed={feed} />)
    expect(handle().getAttribute('aria-expanded')).toBe('false')
    expect(handle().textContent).toContain('1')
    expect(hub()).toBeNull()
  })

  it('a tap raises the hub as a sheet and moves focus into it; a second tap lowers it', () => {
    render(<TodaySheet feed={feed} />)
    fireEvent.click(handle())
    expect(handle().getAttribute('aria-expanded')).toBe('true')
    expect(hub()?.getAttribute('data-placement')).toBe('sheet')
    expect(document.querySelector('[data-today-sheet]')?.hasAttribute('data-raised')).toBe(true)
    expect(hub()?.contains(document.activeElement)).toBe(true)
    fireEvent.click(handle())
    expect(hub()).toBeNull()
    expect(handle().getAttribute('aria-expanded')).toBe('false')
  })

  it('Escape lowers it, takes the key, and puts focus back on the handle', () => {
    render(<TodaySheet feed={feed} />)
    fireEvent.click(handle())
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => {
      document.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
    expect(hub()).toBeNull()
    expect(document.activeElement).toBe(handle())
  })

  it('a drag up raises it and a drag down lowers it, and the click that ends a drag does nothing', () => {
    render(<TodaySheet feed={feed} />)
    fireEvent.pointerDown(handle(), { pointerId: 1, clientY: 400 })
    fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 330 })
    fireEvent.click(handle()) // the browser's click after a mouse drag
    expect(hub()).not.toBeNull()
    fireEvent.pointerDown(handle(), { pointerId: 1, clientY: 330 })
    fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 410 })
    fireEvent.click(handle())
    expect(hub()).toBeNull()
  })

  it('a small movement is a tap, not a drag', () => {
    render(<TodaySheet feed={feed} />)
    fireEvent.pointerDown(handle(), { pointerId: 1, clientY: 400 })
    fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 396 })
    fireEvent.click(handle())
    expect(hub()).not.toBeNull()
  })

  it('keeps the hub’s tabs, whose arrow keys are the roving tabindex', () => {
    render(<TodaySheet feed={feed} />)
    fireEvent.click(handle())
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Today',
      'Launches',
      'News',
      'Picture of the day',
    ])
    expect(tabs.filter((t) => t.getAttribute('tabindex') === '0')).toHaveLength(1)
  })
})

describe('motion', () => {
  const css = readFileSync(
    join(import.meta.dirname, '../../src/next/today/today.module.css'),
    'utf8',
  )

  it('the rise is one animation, not a loop, and reduced motion cuts it', () => {
    expect(css).toMatch(/animation:\s*today-rise [^;]*;/)
    expect(css).not.toMatch(/animation:[^;]*infinite/)
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\{[^}]*animation:\s*none/,
    )
  })
})

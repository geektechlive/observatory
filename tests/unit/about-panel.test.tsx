/**
 * About's dialog behaviour (#288): it is the top layer while it is open. One Escape closes About
 * alone (the Controls panel under it, and the orrery's own Esc, never see the key), and Tab stays in
 * the panel from anywhere, including after a click on its text left focus on the page body.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AboutPanel from '@/next/chrome/AboutPanel'
import { useAbout } from '@/next/chrome/aboutStore'

let lower: ((e: KeyboardEvent) => void) | null = null

beforeEach(() => {
  useAbout.setState({ open: true })
})

afterEach(() => {
  cleanup()
  if (lower) document.removeEventListener('keydown', lower)
  lower = null
})

function key(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

describe('Escape', () => {
  it('closes About and is not seen by a layer below it (the Controls panel, the page)', () => {
    // A layer under About, registered first, as the Controls panel's is (it opened first).
    const seen = vi.fn()
    lower = (e) => {
      seen(e.key)
    }
    document.addEventListener('keydown', lower)
    render(<AboutPanel />)
    const event = key(screen.getByRole('dialog'), { key: 'Escape' })
    expect(useAbout.getState().open).toBe(false)
    expect(event.defaultPrevented).toBe(true)
    expect(seen).not.toHaveBeenCalled()
  })
})

describe('the focus trap', () => {
  it('takes Tab from the page body (after a click on the text) back into the panel', () => {
    render(<AboutPanel />)
    const box = screen.getByRole('dialog')
    // A click on text leaves focus on the body, not on a control.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    expect(document.activeElement).toBe(document.body)
    const event = key(document.body, { key: 'Tab' })
    expect(event.defaultPrevented).toBe(true)
    expect(box.contains(document.activeElement)).toBe(true)
  })

  it('takes Shift+Tab from the body to the last control, and wraps at the ends', () => {
    render(<AboutPanel />)
    const box = screen.getByRole('dialog')
    const controls = box.querySelectorAll<HTMLElement>(
      'a[href], button, [tabindex]:not([tabindex="-1"])',
    )
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    key(document.body, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
    key(last as HTMLElement, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
  })
})

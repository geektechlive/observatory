import { afterEach, describe, expect, it, vi } from 'vitest'

import { PREVIEW_KEY, previewDecision, readPreviewFlag, showsPreview } from '@/lib/previewFlag'
import { currentView } from '@/lib/viewRoute'

// #276: the redesign (#274) lands on main behind a preview switch. `?next=1` turns it on
// and remembers it, `?next=0` turns it off and forgets it; nothing else changes it.
describe('previewDecision', () => {
  it('turns on and remembers with ?next=1', () => {
    expect(previewDecision('?next=1', null)).toEqual({ on: true, store: 'set' })
  })

  it('turns off and forgets with ?next=0', () => {
    expect(previewDecision('?next=0', '1')).toEqual({ on: false, store: 'clear' })
  })

  it('keeps a remembered preview when the address says nothing', () => {
    expect(previewDecision('', '1')).toEqual({ on: true, store: null })
    expect(previewDecision('?utm_source=x', '1')).toEqual({ on: true, store: null })
  })

  it('is off by default', () => {
    expect(previewDecision('', null)).toEqual({ on: false, store: null })
  })

  it('reads next among other params', () => {
    expect(previewDecision('?foo=1&next=0', '1')).toEqual({ on: false, store: 'clear' })
    expect(previewDecision('?utm_source=x&next=1', null)).toEqual({ on: true, store: 'set' })
  })

  it('ignores any other value of next', () => {
    expect(previewDecision('?next=yes', null)).toEqual({ on: false, store: null })
    expect(previewDecision('?next=yes', '1')).toEqual({ on: true, store: null })
  })
})

describe('readPreviewFlag', () => {
  afterEach(() => {
    window.localStorage.clear()
    window.history.replaceState(null, '', '/')
  })

  it('stores the switch and reads it back on a later visit', () => {
    window.history.replaceState(null, '', '/?next=1')
    expect(readPreviewFlag()).toBe(true)
    expect(window.localStorage.getItem(PREVIEW_KEY)).toBe('1')
    window.history.replaceState(null, '', '/')
    expect(readPreviewFlag()).toBe(true)
    window.history.replaceState(null, '', '/?next=0')
    expect(readPreviewFlag()).toBe(false)
    expect(window.localStorage.getItem(PREVIEW_KEY)).toBeNull()
  })

  it('still turns on when storage reads but refuses writes', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    try {
      window.history.replaceState(null, '', '/?next=1')
      expect(readPreviewFlag()).toBe(true)
    } finally {
      setItem.mockRestore()
    }
  })

  it('an old-form link to another view is routed to its stop at home: /?next=1#sun is the Sun stop (#289)', () => {
    window.history.replaceState(null, '', '/?next=1#sun')
    const flag = readPreviewFlag()
    expect(flag).toBe(true)
    expect(showsPreview(flag, currentView())).toBe(true)
    expect(window.location.pathname).toBe('/')
    expect(window.location.hash).toBe('#place=sun')
  })

  it('without the switch an old-form link still goes to its view: /#sun is the Sun console', () => {
    window.history.replaceState(null, '', '/#sun')
    expect(readPreviewFlag()).toBe(false)
    expect(currentView()).toBe('sun')
    expect(window.location.pathname).toBe('/sun/')
  })

  it('shows the preview at home only', () => {
    expect(showsPreview(true, 'earth')).toBe(true)
    expect(showsPreview(true, 'orrery')).toBe(false)
    expect(showsPreview(false, 'earth')).toBe(false)
  })

  it('still answers from the address when storage throws', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked')
      },
    })
    try {
      window.history.replaceState(null, '', '/?next=1')
      expect(readPreviewFlag()).toBe(true)
      window.history.replaceState(null, '', '/')
      expect(readPreviewFlag()).toBe(false)
    } finally {
      if (original) Object.defineProperty(window, 'localStorage', original)
    }
  })
})

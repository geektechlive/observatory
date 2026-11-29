/**
 * The sky view's link in the home address (#283, ADR 0033): `sky` and `skyat` beside `place` and
 * `tab`, kept only on Earth's Tonight's sky tab, written through viewRoute.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { withDestination } from '@/next/destination/address'
import { homeSkyUrl, parseHomeSkyLink, withHomeSkyLink } from '@/next/earth/homeSkyLink'

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('parseHomeSkyLink', () => {
  it('reads the target and the moment from their home names', () => {
    expect(
      parseHomeSkyLink('place=earth&tab=tonight&sky=sbc:20000004&skyat=2026-11-14T22:00:00Z'),
    ).toEqual({ target: 'sbc:20000004', t: Date.parse('2026-11-14T22:00:00Z') })
  })

  it('does not read the Sky console names: `t` is the orrery clock here', () => {
    expect(parseHomeSkyLink('target=sbc:20000004&t=2026-11-14T22:00:00Z')).toEqual({
      target: null,
      t: null,
    })
  })

  it.each(['sky=sb:20000004', 'sky=Mars', 'sky=sbc:', 'skyat=tomorrow', 'sky=%E0%A4%A'])(
    'ignores what it does not understand: %j',
    (params) => {
      expect(parseHomeSkyLink(params)).toEqual({ target: null, t: null })
    },
  )
})

describe('withHomeSkyLink', () => {
  const link = { target: 'sbc:20000004', t: Date.parse('2026-11-14T22:00:00Z') }

  it('adds the link and keeps every other key as it was, byte for byte', () => {
    expect(withHomeSkyLink('place=earth&tab=tonight&t=+009000-01-01T00:00Z', link)).toBe(
      'place=earth&tab=tonight&t=+009000-01-01T00:00Z&sky=sbc:20000004&skyat=2026-11-14T22:00:00Z',
    )
  })

  it('replaces an old link, not adds a second', () => {
    const once = withHomeSkyLink('place=earth&tab=tonight', link)
    expect(withHomeSkyLink(once, { target: 'sbc:2000001', t: null })).toBe(
      'place=earth&tab=tonight&sky=sbc:2000001',
    )
  })

  it('writes no moment for a live view, and clears both with no target', () => {
    expect(withHomeSkyLink('place=earth', { target: 'sbc:20000004', t: null })).toBe(
      'place=earth&sky=sbc:20000004',
    )
    expect(
      withHomeSkyLink('place=earth&sky=sbc:1&skyat=2026-11-14T22:00:00Z', {
        target: null,
        t: null,
      }),
    ).toBe('place=earth')
  })

  it('round-trips what it writes', () => {
    expect(parseHomeSkyLink(withHomeSkyLink('place=earth', link))).toEqual(link)
  })
})

describe('the destination address and the sky link', () => {
  const params = 'place=earth&tab=tonight&sky=sbc:20000004&skyat=2026-11-14T22:00:00Z'

  it('keeps the link on Earth, tab Tonight, so a click on Tonight does not lose it', () => {
    // The codec writes place and tab last; the keys it does not own stay where they were.
    expect(withDestination(params, { place: 'earth', tab: 'tonight' })).toBe(
      'sky=sbc:20000004&skyat=2026-11-14T22:00:00Z&place=earth&tab=tonight',
    )
  })

  it.each([
    { place: 'earth', tab: 'quakes' },
    { place: 'earth', tab: 'now' },
    { place: 'earth', tab: null },
    { place: 'mars', tab: 'tonight' },
    { place: null, tab: null },
  ])('drops it when the address moves to %j', (dest) => {
    expect(withDestination(params, dest)).not.toContain('sky')
  })

  it('still keeps the keys it does not own', () => {
    expect(withDestination(`${params}&layers=iss`, { place: 'earth', tab: 'quakes' })).toBe(
      'layers=iss&place=earth&tab=quakes',
    )
  })
})

describe('homeSkyUrl', () => {
  it('writes on the current path and query, keeping ?next=1 and the stop and tab', () => {
    window.history.replaceState(null, '', '/?next=1#place=earth&tab=tonight')
    expect(homeSkyUrl({ target: 'sbc:20000004', t: null })).toBe(
      '/?next=1#place=earth&tab=tonight&sky=sbc:20000004',
    )
  })

  it('clears the link and leaves the rest', () => {
    window.history.replaceState(null, '', '/?next=1#place=earth&tab=tonight&sky=sbc:20000004')
    expect(homeSkyUrl({ target: null, t: null })).toBe('/?next=1#place=earth&tab=tonight')
  })
})

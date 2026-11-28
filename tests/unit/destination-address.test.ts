import { afterEach, describe, expect, it } from 'vitest'

import { navigate, paramsOf, readLocation } from '@/lib/viewRoute'
import {
  destinationHash,
  parseDestination,
  placeFromKey,
  withDestination,
} from '@/next/destination/address'

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('parseDestination (#281)', () => {
  it('reads place and tab', () => {
    expect(parseDestination('place=earth&tab=now')).toEqual({ place: 'earth', tab: 'now' })
  })

  it('reads nothing from an empty or unrelated hash', () => {
    expect(parseDestination('')).toEqual({ place: null, tab: null })
    expect(parseDestination('layers=iss,quakes')).toEqual({ place: null, tab: null })
  })

  it('takes the orrery link focus as the place when there is no place', () => {
    expect(parseDestination('t=2026-01-01&focus=Mars')).toEqual({ place: 'Mars', tab: null })
    expect(parseDestination('focus=Mars&place=earth')).toEqual({ place: 'earth', tab: null })
  })

  it('decodes a key and keeps the colon, a plus as a space', () => {
    expect(parseDestination('place=naif%3A-31').place).toBe('naif:-31')
    expect(parseDestination('place=scout:2024+AB').place).toBe('scout:2024 AB')
    expect(parseDestination('place=scout%3A2024%20AB').place).toBe('scout:2024 AB')
  })

  it('ignores an empty value, a bad escape and an over-long place', () => {
    expect(parseDestination('place=&tab=')).toEqual({ place: null, tab: null })
    expect(parseDestination('place=%E0%A4%A').place).toBeNull()
    expect(parseDestination(`place=${'x'.repeat(200)}`).place).toBeNull()
  })

  it('accepts only a plain word as a tab', () => {
    expect(parseDestination('place=earth&tab=Quakes-2').tab).toBe('quakes-2')
    expect(parseDestination('place=earth&tab=a b').tab).toBeNull()
    expect(parseDestination('place=earth&tab=%3Cb%3E').tab).toBeNull()
  })
})

describe('placeFromKey', () => {
  it('lowercases a plain body name and keeps other keys as they are', () => {
    expect(placeFromKey('Earth')).toBe('earth')
    expect(placeFromKey('Jupiter')).toBe('jupiter')
    expect(placeFromKey('naif:-31')).toBe('naif:-31')
    expect(placeFromKey('sat:25544')).toBe('sat:25544')
  })

  it('round-trips through the address', () => {
    for (const key of ['naif:-31', 'sat:25544', 'scout:2024 AB', 'sbc:2000001', 'Earth']) {
      const hash = withDestination('', { place: placeFromKey(key), tab: 'now' })
      const parsed = parseDestination(hash)
      expect(parsed.place?.toLowerCase()).toBe(key.toLowerCase())
    }
  })
})

describe('withDestination', () => {
  it('writes place and tab', () => {
    expect(withDestination('', { place: 'earth', tab: 'now' })).toBe('place=earth&tab=now')
  })

  it('keeps every other key, in place, and puts its own at the end', () => {
    expect(withDestination('t=2026-01-01&layers=iss', { place: 'mars', tab: 'now' })).toBe(
      't=2026-01-01&layers=iss&place=mars&tab=now',
    )
  })

  it('drops an orrery link focus, which the place supersedes', () => {
    expect(withDestination('t=2026-01-01&focus=Mars', { place: 'earth', tab: 'now' })).toBe(
      't=2026-01-01&place=earth&tab=now',
    )
    expect(withDestination('focus=Mars', { place: null, tab: null })).toBe('')
  })

  it('replaces the old values rather than adding to them', () => {
    expect(withDestination('place=earth&tab=now&t=2026-01-01', { place: 'mars', tab: 'now' })).toBe(
      't=2026-01-01&place=mars&tab=now',
    )
  })

  it('removes both when there is no place, tab included', () => {
    expect(withDestination('place=earth&tab=now&x=1', { place: null, tab: 'now' })).toBe('x=1')
    expect(withDestination('place=earth&tab=now', { place: null, tab: null })).toBe('')
  })

  it('does not turn a plus in a year into a space', () => {
    expect(withDestination('t=+009000-01-01', { place: 'earth', tab: 'now' })).toBe(
      't=+009000-01-01&place=earth&tab=now',
    )
  })

  it('encodes a key but leaves the colon readable', () => {
    expect(withDestination('', { place: 'scout:2024 AB', tab: 'now' })).toBe(
      'place=scout:2024%20AB&tab=now',
    )
  })
})

describe('destinationHash', () => {
  it('is the hash with its #, or nothing', () => {
    expect(destinationHash('', { place: 'earth', tab: 'now' })).toBe('#place=earth&tab=now')
    expect(destinationHash('place=earth', { place: null, tab: null })).toBe('')
  })
})

describe('the address through viewRoute (ADR 0036)', () => {
  it('a pushed place is read back by readLocation, and the old hash form is still read', () => {
    navigate(`/?next=1${destinationHash('', { place: 'earth', tab: 'now' })}`)
    const { view, params } = readLocation()
    expect(view).toBe('earth')
    expect(parseDestination(params)).toEqual({ place: 'earth', tab: 'now' })
    expect(paramsOf(window.location.hash)).toBe('place=earth&tab=now')
  })

  it('does not read as the pre-0036 `#view?params` form', () => {
    window.history.replaceState(null, '', '/#place=earth&tab=now')
    expect(readLocation().view).toBe('earth')
    expect(window.location.hash).toBe('#place=earth&tab=now')
  })
})

import { describe, expect, it } from 'vitest'

import { EARTH_STOP, OBJECT_STOP, resolveTab, stopForKey, STOPS } from '@/next/destination/registry'
import { saysSame, shownDestination } from '@/next/destination/shown'

describe('the stop registry (#281)', () => {
  it('has the fallback stop with one tab, "Now"', () => {
    expect(OBJECT_STOP.tabs.map((t) => t.id)).toEqual(['now'])
    expect(OBJECT_STOP.tabs[0]?.label).toBe('Now')
  })

  it('gives every object a stop, the fallback when no row claims it', () => {
    for (const key of ['Mars', 'naif:-31', 'sat:25544', 'scout:2024 AB', 'whatever']) {
      expect(stopForKey(key)).toBe(OBJECT_STOP)
    }
  })

  it('gives Earth its own stop (#283): six tabs of its data, then Now', () => {
    expect(stopForKey('Earth')).toBe(EARTH_STOP)
    expect(stopForKey('earth')).toBe(OBJECT_STOP)
    expect(EARTH_STOP.tabs.map((t) => t.id)).toEqual([
      'quakes',
      'hazards',
      'aurora',
      'climate',
      'tonight',
      'dsn',
      'now',
    ])
    expect(EARTH_STOP.tabs.map((t) => t.label)).toEqual([
      'Quakes',
      'Hazards and weather',
      'Aurora and Kp',
      'Climate',
      "Tonight's sky",
      'Deep Space Network',
      'Now',
    ])
  })

  it('keeps the Now tab last, and an old `tab=now` link on it', () => {
    expect(resolveTab(EARTH_STOP, 'now').id).toBe('now')
    expect(EARTH_STOP.tabs.at(-1)).toBe(OBJECT_STOP.tabs[0])
    expect(resolveTab(EARTH_STOP, null).id).toBe('quakes')
    expect(resolveTab(EARTH_STOP, 'nonsense').id).toBe('quakes')
  })

  it('has unique stop ids, and unique tab ids inside each stop', () => {
    expect(new Set(STOPS.map((s) => s.id)).size).toBe(STOPS.length)
    for (const stop of STOPS) {
      expect(new Set(stop.tabs.map((t) => t.id)).size).toBe(stop.tabs.length)
      expect(stop.tabs.length).toBeGreaterThan(0)
    }
  })

  it('has ids that are safe in an address (lowercase words)', () => {
    for (const stop of STOPS) {
      expect(stop.id).toMatch(/^[a-z][a-z0-9-]*$/)
      for (const tab of stop.tabs) expect(tab.id).toMatch(/^[a-z][a-z0-9-]*$/)
    }
  })

  it('resolves a tab by id, and falls back to the first for a missing or unknown one', () => {
    expect(resolveTab(OBJECT_STOP, 'now').id).toBe('now')
    expect(resolveTab(OBJECT_STOP, null).id).toBe('now')
    expect(resolveTab(OBJECT_STOP, 'nonsense').id).toBe('now')
  })

  it('is plain data a later unit adds rows to: a stop that matches a key wins over the fallback', () => {
    const tab = OBJECT_STOP.tabs[0]
    if (!tab) throw new Error('no tab')
    const earth = {
      id: 'earth',
      label: 'Earth',
      matches: (k: string) => k === 'Earth',
      tabs: [tab],
    }
    expect(stopForKey('Earth', [earth, OBJECT_STOP])).toBe(earth)
    expect(stopForKey('Mars', [earth, OBJECT_STOP])).toBe(OBJECT_STOP)
  })

  describe('a stop that matches a scene key (the address says it in lower case)', () => {
    const now = OBJECT_STOP.tabs[0]
    if (!now) throw new Error('no tab')
    const earth = {
      id: 'earth',
      label: 'Earth',
      matches: (k: string) => k === 'Earth',
      tabs: [
        { ...now, id: 'quakes', label: 'Quakes' },
        { ...now, id: 'climate', label: 'Climate' },
      ],
    }
    const stops = [earth, OBJECT_STOP]

    it('shows the stop first tab for the scene key, though the address says earth', () => {
      expect(shownDestination('Earth', null, stops)).toEqual({ place: 'earth', tab: 'quakes' })
      expect(shownDestination('Earth', 'climate', stops)).toEqual({
        place: 'earth',
        tab: 'climate',
      })
    })

    it('reads an address with no tab as that first tab, so nothing is rewritten', () => {
      const shown = shownDestination('Earth', null, stops)
      expect(saysSame({ place: 'earth', tab: null }, 'Earth', shown, stops)).toBe(true)
      expect(saysSame({ place: 'earth', tab: 'quakes' }, 'Earth', shown, stops)).toBe(true)
      expect(saysSame({ place: 'earth', tab: 'climate' }, 'Earth', shown, stops)).toBe(false)
    })

    it('reads a different place, or none, as different', () => {
      const shown = shownDestination('Earth', null, stops)
      expect(saysSame({ place: 'mars', tab: null }, 'Earth', shown, stops)).toBe(false)
      expect(saysSame({ place: null, tab: null }, 'Earth', shown, stops)).toBe(false)
      expect(
        saysSame({ place: null, tab: null }, null, shownDestination(null, null, stops), stops),
      ).toBe(true)
    })
  })
})

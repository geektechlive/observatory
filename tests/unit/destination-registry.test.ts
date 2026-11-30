import { describe, expect, it } from 'vitest'

import { ISS_NORAD_ID, isSatKey, SAT_KEY_PREFIX, satKey } from '@/lib/orrery/satView'
import {
  BEYOND_STOP,
  EARTH_ORBIT_STOP,
  EARTH_STOP,
  MARS_STOP,
  MOON_STOP,
  NEAR_EARTH_STOP,
  OBJECT_STOP,
  resolveTab,
  stopForKey,
  STOPS,
  SUN_STOP,
  TODAY_HUB,
} from '@/next/destination/registry'
import { saysSame, shownDestination } from '@/next/destination/shown'
import {
  ISS_NORAD,
  ISS_PLACE,
  isSatPlace,
  placeAlias,
  SAT_PLACE_PREFIX,
} from '@/next/orbit/orbitPlace'

describe('the stop registry (#281)', () => {
  it('has the fallback stop with one tab, "Now"', () => {
    expect(OBJECT_STOP.tabs.map((t) => t.id)).toEqual(['now'])
    expect(OBJECT_STOP.tabs[0]?.label).toBe('Now')
  })

  it('gives every object a stop, the fallback when no row claims it', () => {
    for (const key of ['Jupiter', 'Pluto', 'sbc:1000012', 'lookup:2000433', 'whatever']) {
      expect(stopForKey(key)).toBe(OBJECT_STOP)
    }
  })

  it('gives every satellite the Earth orbit stop (#284): Now, Satellites, Launches, then Altitude', () => {
    // Every `sat:<NORAD id>` is something in Earth orbit, so the browser and the box score stay
    // beside whichever one the visitor chose; only the ISS, Hubble and Tiangong have a chart.
    for (const key of ['sat:25544', 'sat:20580', 'sat:48274', 'sat:99999']) {
      expect(stopForKey(key)).toBe(EARTH_ORBIT_STOP)
    }
    expect(stopForKey('Earth')).toBe(EARTH_STOP)
    expect(stopForKey('reentry:25544')).toBe(OBJECT_STOP)
    expect(EARTH_ORBIT_STOP.id).toBe('earth-orbit')
    expect(EARTH_ORBIT_STOP.tabs.map((t) => t.id)).toEqual([
      'now',
      'satellites',
      'launches',
      'altitude',
    ])
    expect(EARTH_ORBIT_STOP.tabs.map((t) => t.label)).toEqual([
      'Now',
      'Satellites',
      'Launches',
      'Altitude',
    ])
    expect(resolveTab(EARTH_ORBIT_STOP, null).id).toBe('now')
  })

  it('spells the satellite key and the ISS as satView does (it is not imported, to keep chunks apart)', () => {
    expect(SAT_PLACE_PREFIX).toBe(SAT_KEY_PREFIX)
    expect(ISS_NORAD).toBe(ISS_NORAD_ID)
    expect(ISS_PLACE).toBe(satKey(ISS_NORAD_ID))
    expect(isSatPlace('sat:1')).toBe(isSatKey('sat:1'))
    expect(isSatPlace('reentry:1')).toBe(isSatKey('reentry:1'))
  })

  it('writes a satellite place as its scene key, and reads the Earth orbit words as the ISS', () => {
    expect(shownDestination('sat:25544', null)).toEqual({ place: 'sat:25544', tab: 'now' })
    expect(shownDestination('sat:25544', 'altitude')).toEqual({
      place: 'sat:25544',
      tab: 'altitude',
    })
    for (const word of ['earth-orbit', 'Earth-Orbit', 'earth orbit', 'iss', 'ISS']) {
      expect(placeAlias(word)).toBe('sat:25544')
    }
    for (const place of ['earth', 'sat:20580', 'mars', 'issue']) {
      expect(placeAlias(place)).toBe(place)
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

  it('gives the Sun its own stop (#285): Now, Wind and storms, Forecast, Imagery', () => {
    expect(stopForKey('Sun')).toBe(SUN_STOP)
    expect(stopForKey('sun')).toBe(OBJECT_STOP)
    expect(SUN_STOP.id).toBe('sun')
    expect(SUN_STOP.tabs.map((t) => t.id)).toEqual(['now', 'wind', 'forecast', 'imagery'])
    expect(SUN_STOP.tabs.map((t) => t.label)).toEqual([
      'Now',
      'Wind and storms',
      'Forecast',
      'Imagery',
    ])
    expect(resolveTab(SUN_STOP, null).id).toBe('now')
    expect(resolveTab(SUN_STOP, 'nonsense').id).toBe('now')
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

describe('the Moon, Mars, Near Earth and Beyond stops (#286)', () => {
  const tabs = (stop: { tabs: readonly { id: string }[] }) => stop.tabs.map((t) => t.id)

  it('puts the Moon stop on the Moon: Now, then the next phases', () => {
    expect(MOON_STOP.id).toBe('moon')
    expect(tabs(MOON_STOP)).toEqual(['now', 'phases'])
    expect(resolveTab(MOON_STOP, null).id).toBe('now')
  })

  it('opens Mars on its weather and keeps the Inspector card as "now", last', () => {
    expect(MARS_STOP.id).toBe('mars')
    expect(tabs(MARS_STOP)).toEqual(['weather', 'now'])
    expect(resolveTab(MARS_STOP, null).id).toBe('weather')
    // An old `tab=now` link still lands on the card.
    expect(resolveTab(MARS_STOP, 'now').id).toBe('now')
  })

  it('gives Near Earth the card, the close approaches, impact risk and fireballs', () => {
    expect(NEAR_EARTH_STOP.id).toBe('near-earth')
    expect(tabs(NEAR_EARTH_STOP)).toEqual(['now', 'approaches', 'risk', 'fireballs'])
  })

  it('gives Beyond the card and the exoplanets', () => {
    expect(BEYOND_STOP.id).toBe('beyond')
    expect(tabs(BEYOND_STOP)).toEqual(['now', 'exoplanets'])
  })

  it('leaves every other object the card of live numbers, with one tab', () => {
    for (const key of ['Jupiter', 'Mercury', 'Pluto', 'naif:501', 'sbc:1000012', 'naif:-82']) {
      expect(stopForKey(key)).toBe(OBJECT_STOP)
    }
    expect(tabs(OBJECT_STOP)).toEqual(['now'])
  })
})

describe('the Today hub (#287)', () => {
  it('has four tabs, in order: Today, Launches, News, Picture of the day', () => {
    expect(TODAY_HUB.id).toBe('today')
    expect(TODAY_HUB.tabs.map((t) => t.id)).toEqual(['today', 'launches', 'news', 'picture'])
    expect(TODAY_HUB.tabs.map((t) => t.label)).toEqual([
      'Today',
      'Launches',
      'News',
      'Picture of the day',
    ])
  })

  it('is not one of the stops: it claims no scene key, so no pick can land on it', () => {
    expect(STOPS).not.toContain(TODAY_HUB)
    for (const key of ['Earth', 'Sun', 'naif:301', 'sat:25544', 'L1', 'sb:1', '', 'today']) {
      expect(TODAY_HUB.matches(key)).toBe(false)
    }
  })

  it('has ids that are safe in an address (lowercase words), unique within the hub', () => {
    const ids = TODAY_HUB.tabs.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]*$/)
  })

  it('reads an unknown or missing tab as the first, Today', () => {
    expect(resolveTab(TODAY_HUB, null).id).toBe('today')
    expect(resolveTab(TODAY_HUB, 'nope').id).toBe('today')
    expect(resolveTab(TODAY_HUB, 'picture').id).toBe('picture')
  })

  it('shares the Launches tab with the Earth orbit stop, as one component', () => {
    const orbit = EARTH_ORBIT_STOP.tabs.find((t) => t.id === 'launches')
    const hub = TODAY_HUB.tabs.find((t) => t.id === 'launches')
    expect(hub?.mounts).toEqual(orbit?.mounts)
  })
})

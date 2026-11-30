/**
 * Per-stop LIVE (#288, ADR 0018's addendum): the light judges the stop on screen by that stop's
 * own headline feeds. The lists live in `src/next/chrome/stopHealth.ts`, not in `health.ts`, so the
 * default site's first load does not carry them; `tests/e2e/stop-headlines.spec.ts` checks a cold
 * load of every stop, tab by tab, really asks for each feed on its list.
 */
import { describe, expect, it } from 'vitest'

import { SOURCE_NAMES } from '@/lib/health'
import {
  deriveStopStatus,
  HOME_STOP,
  STOP_HEADLINES,
  TAB_HEADLINES,
} from '@/next/chrome/stopHealth'
import { stopIdFor } from '@/next/chrome/stopId'
import { STOPS } from '@/next/destination/registry'

describe('the headline list of each stop', () => {
  it('has a list for home and for every stop in the registry', () => {
    const ids = [HOME_STOP, ...STOPS.map((s) => s.id)].sort()
    expect(Object.keys(STOP_HEADLINES).sort()).toEqual(ids)
  })

  it('names only feeds that exist, and gives every stop at least one', () => {
    for (const [stop, names] of Object.entries(STOP_HEADLINES)) {
      expect(names.length, stop).toBeGreaterThan(0)
      for (const name of names) expect(SOURCE_NAMES, `${stop}: ${name}`).toContain(name)
    }
  })
})

describe('stopIdFor', () => {
  it('is home with nothing chosen, and the registry stop for an object', () => {
    expect(stopIdFor(null)).toBe(HOME_STOP)
    expect(stopIdFor('Earth')).toBe('earth')
    expect(stopIdFor('Sun')).toBe('sun')
    expect(stopIdFor('sat:25544')).toBe('earth-orbit')
    expect(stopIdFor('Jupiter')).toBe('object')
  })
})

describe('the open tab of a stop (#308)', () => {
  const stopOk = Object.fromEntries(STOP_HEADLINES.moon.map((n) => [n, 'ok' as const]))

  it('is not live on the Moon Now tab when sun-moon fails', () => {
    expect(deriveStopStatus({ ...stopOk, 'sun-moon': 'error' }, 'moon', 'now')).toBe('degraded')
  })

  it('is syncing on the Moon Now tab until sun-moon has reported', () => {
    expect(deriveStopStatus(stopOk, 'moon', 'now')).toBe('syncing')
  })

  it('is live on the Moon Now tab when sun-moon passes too', () => {
    expect(deriveStopStatus({ ...stopOk, 'sun-moon': 'ok' }, 'moon', 'now')).toBe('live')
  })

  it('does not judge the Now tab feed on another tab of the stop', () => {
    expect(deriveStopStatus({ ...stopOk, 'sun-moon': 'error' }, 'moon', 'phases')).toBe('live')
  })

  it('judges the stop whole when no tab is given, as before', () => {
    expect(deriveStopStatus({ ...stopOk, 'sun-moon': 'error' }, 'moon')).toBe('live')
  })
})

describe('the tab headline lists', () => {
  it('has an entry for every tab of every stop, and no other', () => {
    expect(Object.keys(TAB_HEADLINES).sort()).toEqual(STOPS.map((s) => s.id).sort())
    for (const stop of STOPS) {
      const keys = Object.keys(TAB_HEADLINES[stop.id as keyof typeof TAB_HEADLINES])
      expect(keys.sort(), stop.id).toEqual(stop.tabs.map((t) => t.id).sort())
    }
  })

  it('names only feeds that exist', () => {
    for (const [stop, tabs] of Object.entries(TAB_HEADLINES)) {
      for (const [tab, names] of Object.entries(tabs)) {
        for (const name of names) expect(SOURCE_NAMES, `${stop}/${tab}: ${name}`).toContain(name)
      }
    }
  })
})

describe('deriveStopStatus', () => {
  const [first, second] = STOP_HEADLINES.earth
  if (!first || !second) throw new Error('earth needs two headline feeds')

  it('is syncing until every feed of the stop has reported', () => {
    expect(deriveStopStatus({ [first]: 'ok' }, 'earth')).toBe('syncing')
    expect(deriveStopStatus({}, 'earth')).toBe('syncing')
  })

  it('is live when every one passes, degraded when one does not', () => {
    const all = Object.fromEntries(STOP_HEADLINES.earth.map((n) => [n, 'ok' as const]))
    expect(deriveStopStatus(all, 'earth')).toBe('live')
    expect(deriveStopStatus({ ...all, [second]: 'error' }, 'earth')).toBe('degraded')
    expect(deriveStopStatus({ ...all, [first]: 'degraded' }, 'earth')).toBe('degraded')
  })

  it('does not judge a feed that is not on the stop list', () => {
    const all = Object.fromEntries(STOP_HEADLINES.earth.map((n) => [n, 'ok' as const]))
    expect(deriveStopStatus({ ...all, 'mars-weather': 'error' }, 'earth')).toBe('live')
  })
})

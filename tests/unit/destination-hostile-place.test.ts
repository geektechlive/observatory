import { describe, expect, it, vi } from 'vitest'

import { type FocusResolver, stepFocus } from '@/components/orrery/linkFocus'
import { parseDestination } from '@/next/destination/address'
import { framePlace } from '@/next/destination/placeKeys'
import { stopForKey } from '@/next/destination/registry'
import { placeAlias } from '@/next/orbit/orbitPlace'

// A place in the address is anyone's text (#289: the route map carries it as inert, capped text).
// What the destination does with a place it does not know must be nothing: no stop, no throw, and
// no request to JPL for it.

const HOSTILE = [
  'constructor',
  '__proto__',
  'toString',
  'hasOwnProperty',
  'javascript:alert(1)',
  '../',
  '../../etc/passwd',
  '<img src=x onerror=alert(1)>',
  'sbc:',
  'sb:',
  'lookup:',
  'sat:',
  'naif:',
  '%',
]

function resolver() {
  const requestLookup = vi.fn()
  const request = vi.fn()
  const o: FocusResolver = {
    catalog: [{ key: 'Mars', label: 'Mars', available: true }],
    settled: true,
    requestLookup,
    lookupFailed: false,
    smallBodies: { request, settled: true },
    sats: {
      has: () => false,
      settled: true,
      allOn: true,
      version: 0,
      openOrbit: vi.fn(),
      widen: vi.fn(),
      restore: vi.fn(),
    },
  }
  return { o, requestLookup, request }
}

describe('a place the destination does not know (#289)', () => {
  it.each(HOSTILE)('%j is no stop, with nothing thrown or requested', (place) => {
    const { o, requestLookup } = resolver()
    const satOpened = { current: false }
    const word = framePlace(place) ?? placeAlias(place)
    expect(() => stepFocus(o, word, satOpened)).not.toThrow()
    const step = stepFocus(o, word, satOpened)
    expect(step).toEqual({ done: true, key: null })
    expect(requestLookup).not.toHaveBeenCalled()
  })

  it.each(HOSTILE)('%j reads from the address without throwing', (place) => {
    expect(() => parseDestination(`place=${encodeURIComponent(place)}`)).not.toThrow()
    expect(() => parseDestination(`place=${place}`)).not.toThrow()
  })

  // A scene key with a prefix is claimed by its stop, but only once the step has found it.
  const unprefixed = HOSTILE.filter((p) => !/^(sat|sb|scout|sbc|lookup|naif):/.test(p))
  it.each(unprefixed)('%j is claimed only by the fallback stop, never a named one', (place) => {
    expect(stopForKey(place).id).toBe('object')
  })
})

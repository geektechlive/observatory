/**
 * The keys the Moon, Mars, Near Earth and Beyond stops claim (#286) are written out in the
 * preview's chunk, so a test pins them to the craft table, and says which stop owns which object,
 * including that the stops do not take more than they should.
 */
import { describe, expect, it } from 'vitest'

import { L1_KEY as CATALOG_L1_KEY } from '@/components/orrery/catalog'
import { CRAFT } from '@/lib/orrery/craft'
import { smallBodyKey } from '@/lib/orrery/smallBodyView'
import {
  BEYOND_KEYS,
  framePlace,
  isApproachKey,
  isNearEarthKey,
  L1_CRAFT_KEYS,
  L1_KEY,
  MARS_KEY,
  MOON_KEY,
  VOYAGER_1_KEY,
} from '@/next/destination/placeKeys'
import { OBJECT_STOP, stopForKey } from '@/next/destination/registry'
import { placeAlias } from '@/next/orbit/orbitPlace'

const keysOf = (group: string) =>
  CRAFT.filter((c) => c.group === group)
    .map((c) => `naif:${c.naifId}`)
    .sort()

describe('the stops pinned to the craft table', () => {
  it('Beyond is every deep-space craft', () => {
    expect([...BEYOND_KEYS].sort()).toEqual(keysOf('deep-space'))
  })

  it('Near Earth takes every L1 craft', () => {
    expect([...L1_CRAFT_KEYS].sort()).toEqual(keysOf('l1'))
  })

  it("the Moon is the craft table's moon, and L1 is the catalog's marker", () => {
    expect(keysOf('moon')).toEqual([MOON_KEY])
    expect(L1_KEY).toBe(CATALOG_L1_KEY)
    expect(MARS_KEY).toBe('Mars')
    expect(BEYOND_KEYS).toContain(VOYAGER_1_KEY)
  })
})

describe('which stop an object is in', () => {
  it.each([
    ['naif:301', 'moon'],
    ['Mars', 'object'],
    ['L1', 'near-earth'],
    ['naif:-170', 'near-earth'],
    ['sb:524522', 'near-earth'],
    ['sb:2026 UE2', 'near-earth'],
    ['scout:P22xyz', 'near-earth'],
    ['naif:-31', 'beyond'],
    ['naif:-98', 'beyond'],
    ['Earth', 'earth'],
    ['Sun', 'sun'],
    ['sat:25544', 'earth-orbit'],
  ])('%s is in %s', (key, stop) => {
    expect(stopForKey(key).id).toBe(stop)
  })

  it.each([
    ['Jupiter'],
    ['Pluto'],
    ['naif:501'], // Io, a moon of Jupiter
    ['naif:-82'], // a mission craft
    [smallBodyKey('1000012')], // a comet: `sbc:` is not a close approach (`sb:`)
    ['lookup:2000433'],
  ])('%s is none of them: it gets the card of live numbers', (key) => {
    expect(stopForKey(key)).toBe(OBJECT_STOP)
  })

  it('an `sbc:` small body is not a close approach', () => {
    expect(isApproachKey('sbc:1000012')).toBe(false)
    expect(isNearEarthKey('sbc:1000012')).toBe(false)
    expect(isNearEarthKey('naif:-31')).toBe(false)
  })
})

describe('the close-approach list uses the orrery constants', () => {
  it('has the same au and lunar distance, written out to keep the chunk apart', async () => {
    const units = await import('@/lib/orrery/units')
    const rows = await import('@/next/near/approachRows')
    expect(rows.AU_KM).toBe(units.AU_KM)
    expect(rows.LD_KM).toBe(units.LD_KM)
  })
})

describe('the frame stops in an address', () => {
  it('reads moon, near-earth and beyond as the key of their stop, in any case', () => {
    expect(framePlace('moon')).toBe(MOON_KEY)
    expect(framePlace('Near-Earth')).toBe(L1_KEY)
    expect(framePlace('near earth')).toBe(L1_KEY)
    expect(framePlace('BEYOND')).toBe(VOYAGER_1_KEY)
    expect(framePlace('heliopause')).toBe(VOYAGER_1_KEY)
  })

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'Constructor'])(
    'finds nothing for the inherited name %s',
    (word) => {
      expect(framePlace(word)).toBeUndefined()
    },
  )

  it('leaves the ISS words to placeAlias, which is a Set and has the same safety', () => {
    expect(placeAlias('constructor')).toBe('constructor')
    expect(placeAlias('__proto__')).toBe('__proto__')
  })

  it('leaves every other place to the shared step', () => {
    expect(framePlace('earth')).toBeUndefined()
    expect(framePlace('mars')).toBeUndefined()
    expect(framePlace('naif:-31')).toBeUndefined()
  })
})

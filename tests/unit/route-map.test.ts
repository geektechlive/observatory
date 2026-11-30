import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { PRESETS } from '@/components/orrery/orreryLink'
import { LAYER_VIEWS, OWN_PARAMS } from '@/hooks/useHashView'
import { CLOCK_TIME, LAYERS_KEY, MAX_FOCUS, ORRERY_LINK_KEYS, SKY_LINK_KEYS } from '@/lib/linkKeys'
import {
  ALL_VIEWS_ARE_HOME,
  HOME_KEYS,
  homeParams,
  homeUrl,
  LAYER_STOPS,
  OLD_VIEW_KEYS,
  routesToHome,
} from '@/lib/routeMap'
import { parseSkyLink } from '@/lib/sky/skyLink'
import { CONSOLE_VIEWS } from '@/lib/viewMeta'
import { framePlace } from '@/next/destination/placeKeys'
import { stopForKey } from '@/next/destination/registry'
import { parseHomeSkyLink } from '@/next/earth/homeSkyLink'
import { EARTH_PLACE, HOME_SKY_KEYS, TONIGHT_TAB } from '@/next/earth/skyKeys'
import { placeAlias } from '@/next/orbit/orbitPlace'
import { LAYER_KEYS } from '@/store/ui'

const SRC = join(import.meta.dirname, '..', '..', 'src')

describe('homeParams: every old address has a stop (#289, ADR 0036)', () => {
  it.each([
    // Earth, the home path: its console's layers.
    ['earth', '', ''],
    ['earth', 'layers=quakes', 'place=earth&tab=quakes'],
    ['earth', 'layers=iss,events,quakes,terminator,aurora', 'place=earth&tab=quakes'],
    ['earth', 'layers=aurora', 'place=earth&tab=aurora'],
    ['earth', 'layers=fires', 'place=earth&tab=hazards'],
    ['earth', 'layers=gibs', 'place=earth&tab=climate'],
    ['earth', 'layers=iss', 'place=earth-orbit&tab=now'],
    ['earth', 'layers=satellites', 'place=earth-orbit&tab=satellites'],
    ['earth', 'layers=nope', ''],
    ['earth', 'layers=', ''],
    // The orrery's link.
    ['orrery', '', ''],
    ['orrery', 'focus=Mars', 'place=mars'],
    ['orrery', 'focus=mars', 'place=mars'],
    ['orrery', 'focus=Voyager+1', 'place=Voyager%201'],
    ['orrery', 'focus=naif:-31', 'place=naif:-31'],
    ['orrery', 'focus=naif%3A-31', 'place=naif:-31'],
    ['orrery', 'focus=sat:25544', 'place=sat:25544'],
    ['orrery', 'focus=Earth', 'place=earth'],
    ['orrery', 't=2012-08-25&focus=Mars', 't=2012-08-25&place=mars'],
    ['orrery', 't=+009000-01-01T00:00:00Z', 't=+009000-01-01T00:00:00Z'],
    ['orrery', 'preset=outer&detail=1', 'preset=outer&detail=1'],
    ['orrery', 'preset=nope&detail=2&t=garbage', ''],
    // The other three views.
    ['sun', '', 'place=sun'],
    ['sun', 'anything=else', 'place=sun'],
    ['orbit', '', 'place=earth-orbit'],
    ['orbit', 'layers=satellites', 'place=earth-orbit&tab=satellites'],
    ['orbit', 'layers=launches', 'place=earth-orbit&tab=launches'],
    // The table's order breaks a tie: the ISS comes before launches.
    ['orbit', 'layers=launches,iss', 'place=earth-orbit&tab=now'],
    ['orbit', 'layers=quakes', 'place=earth-orbit'],
    ['sky', '', 'place=earth&tab=tonight'],
    [
      'sky',
      'target=sbc:20000004&t=2026-11-14T22:00:00Z',
      'sky=sbc:20000004&skyat=2026-11-14T22:00:00Z&place=earth&tab=tonight',
    ],
    ['sky', 'target=sbc:20000004', 'sky=sbc:20000004&place=earth&tab=tonight'],
    ['sky', 'target=sb:20000004&t=nonsense', 'place=earth&tab=tonight'],
    // The preview's own address maps to itself, in the order it was written.
    ['earth', 'place=earth&tab=quakes', 'place=earth&tab=quakes'],
    ['earth', 't=2012-08-25&place=jupiter&tab=now', 't=2012-08-25&place=jupiter&tab=now'],
    [
      'earth',
      'place=earth&tab=tonight&sky=sbc:20000004&skyat=2026-11-14T22:00:00Z',
      'place=earth&tab=tonight&sky=sbc:20000004&skyat=2026-11-14T22:00:00Z',
    ],
    // A place wins over an old focus or layers.
    ['earth', 'place=jupiter&focus=Mars&layers=quakes', 'place=jupiter'],
  ])('%s #%j is %j', (view, params, want) => {
    expect(homeParams(view, params)).toBe(want)
  })

  it('applying it twice changes nothing', () => {
    for (const view of CONSOLE_VIEWS) {
      for (const params of [
        '',
        'layers=quakes',
        'focus=Voyager+1&t=2012-08-25',
        'target=sbc:20000004&t=2026-11-14T22:00:00Z',
        'place=earth&tab=aurora',
        'preset=inner&detail=1',
      ]) {
        const once = homeParams(view, params)
        expect(homeParams('earth', once)).toBe(once)
      }
    }
  })

  it('reads the same sky link the Sky console and the home read', () => {
    const params = 'target=sbc:20000004&t=2026-11-14T22:00:00Z'
    const asSky = parseSkyLink(`#${params}`)
    expect(asSky.target).not.toBeNull()
    expect(parseHomeSkyLink(homeParams('sky', params))).toEqual(asSky)
  })

  it('keeps a year sign: a + is never turned into a space', () => {
    expect(homeParams('orrery', 't=+009000-01-01T00:00:00Z&focus=Voyager+1')).toBe(
      't=+009000-01-01T00:00:00Z&place=Voyager%201',
    )
  })
})

describe('homeParams: hostile addresses map to home and never throw', () => {
  const HOSTILE_VIEWS = [null, '', 'constructor', '__proto__', 'toString', 'hasOwnProperty']
  it.each(HOSTILE_VIEWS)('view %j is home', (view) => {
    expect(homeParams(view, 'focus=Mars&layers=quakes&place=earth')).toBe('')
  })

  it.each([
    '__proto__=1',
    'constructor=1&__proto__=2&hasOwnProperty=3',
    'focus=constructor',
    'focus=__proto__',
    'layers=constructor,__proto__,toString',
    'focus=',
    '=',
    '&&&',
    'focus=%E0%A4%A',
    'target=%',
    `focus=${'a'.repeat(81)}`,
    `focus=${'%41'.repeat(500)}`,
    `layers=${'quakes,'.repeat(200)}`,
    `${'a=1&'.repeat(400)}focus=Mars`,
    'place=%00&tab=__proto__&tab=%E0',
  ])('%j does not throw', (params) => {
    for (const view of CONSOLE_VIEWS) {
      expect(() => homeParams(view, params)).not.toThrow()
    }
  })

  it('names no place for a prototype key or an overlong value', () => {
    expect(homeParams('orrery', '__proto__=1&constructor=1')).toBe('')
    expect(homeParams('orrery', `focus=${'a'.repeat(81)}`)).toBe('')
    expect(homeParams('orrery', `${'a=1&'.repeat(400)}focus=Mars`)).toBe('')
    expect(homeParams('earth', 'layers=constructor,__proto__,toString')).toBe('')
    expect(homeParams('earth', `layers=${'quakes,'.repeat(200)}`)).toBe('')
    expect(homeParams('sky', 'target=%')).toBe('place=earth&tab=tonight')
  })

  it('a place of a prototype name is only text the destination then finds nothing for', () => {
    expect(homeParams('orrery', 'focus=constructor')).toBe('place=constructor')
    expect(homeParams('earth', 'tab=__proto__')).toBe('')
  })
})

describe('routesToHome: the flip is one constant', () => {
  it('is off for every path but home while the preview is the only door', () => {
    expect(ALL_VIEWS_ARE_HOME).toBe(false)
    expect(routesToHome('/', true)).toBe(true)
    expect(routesToHome('/index.html', true)).toBe(true)
    expect(routesToHome('/', false)).toBe(false)
    for (const path of ['/orrery/', '/sun/', '/sky/', '/orbit/', '/nope/']) {
      expect(routesToHome(path, true)).toBe(false)
      expect(routesToHome(path, false)).toBe(false)
    }
  })

  it('is on for every path, with the preview or without, once the flip sets it', () => {
    for (const path of ['/', '/orrery/', '/sun/', '/sky/', '/orbit/']) {
      expect(routesToHome(path, false, true)).toBe(true)
      expect(routesToHome(path, true, true)).toBe(true)
    }
  })

  it('writes the home address', () => {
    expect(homeUrl('sun', '')).toBe('/#place=sun')
    expect(homeUrl('earth', '')).toBe('/')
    expect(homeUrl(null, 'focus=Mars')).toBe('/')
  })
})

describe('the map follows what the views read (drift)', () => {
  it('has a row for every view and no other', () => {
    expect(Object.keys(OLD_VIEW_KEYS).sort()).toEqual([...CONSOLE_VIEWS].sort())
  })

  // The parsers read their keys from `linkKeys.ts`, and `OLD_VIEW_KEYS` is the list of what the map
  // handles. A key added to a parser's list without being handled (and listed) in the map fails here.
  it('handles exactly the keys the orrery link parser reads', () => {
    expect([...(OLD_VIEW_KEYS['orrery'] ?? [])].sort()).toEqual([...ORRERY_LINK_KEYS].sort())
  })

  it('handles exactly the keys the sky link parser reads', () => {
    expect([...(OLD_VIEW_KEYS['sky'] ?? [])].sort()).toEqual(Object.values(SKY_LINK_KEYS).sort())
  })

  it('handles the layers key on every view that draws layers', () => {
    for (const view of LAYER_VIEWS) expect(OLD_VIEW_KEYS[view]).toContain(LAYERS_KEY)
  })

  it('keeps the console’s own params in step with those lists (useHashView)', () => {
    expect([...(OWN_PARAMS.orrery ?? [])].sort()).toEqual([...ORRERY_LINK_KEYS].sort())
    expect([...(OWN_PARAMS.sky ?? [])].sort()).toEqual(Object.values(SKY_LINK_KEYS).sort())
  })

  it('has no key in the map for a view that reads none, and no other view with params', () => {
    const own = new Set(['orrery', 'sky', ...LAYER_VIEWS])
    for (const view of CONSOLE_VIEWS) {
      if (!own.has(view)) expect(OLD_VIEW_KEYS[view]).toEqual([])
    }
  })

  it('shares its patterns and limits with the parsers, not copies of them', () => {
    const map = readFileSync(join(SRC, 'lib', 'routeMap.ts'), 'utf8')
    const orrery = readFileSync(join(SRC, 'components', 'orrery', 'orreryLink.ts'), 'utf8')
    const sky = readFileSync(join(SRC, 'lib', 'sky', 'skyLink.ts'), 'utf8')
    for (const source of [map, orrery, sky]) {
      expect(source).not.toMatch(/^const (CLOCK_TIME|SKY_TIME|SKY_TARGET|MAX_FOCUS|ISO|TARGET)\b/m)
    }
    expect(CLOCK_TIME.test('2012-08-25')).toBe(true)
    expect(MAX_FOCUS).toBe(80)
  })

  it('has a stop for every layer the console has', () => {
    const mapped = LAYER_STOPS.map(([layer]) => layer)
    expect([...mapped].sort()).toEqual([...LAYER_KEYS].sort())
  })

  it('lists the presets the orrery link reads', () => {
    for (const preset of Object.keys(PRESETS)) {
      expect(homeParams('orrery', `preset=${preset}`)).toBe(`preset=${preset}`)
    }
    expect(homeParams('orrery', 'preset=constructor')).toBe('')
  })

  it('carries the keys the home writes (place, tab, the sky link) and the orrery clock', () => {
    expect([...HOME_KEYS].sort()).toEqual(
      ['detail', 'place', 'preset', 'sky', 'skyat', 't', 'tab'].sort(),
    )
    expect(HOME_SKY_KEYS).toEqual({ target: 'sky', t: 'skyat' })
    expect(homeParams('sky', '')).toBe(`place=${EARTH_PLACE}&tab=${TONIGHT_TAB}`)
  })

  it('names, for every row, a stop and tab the registry has', () => {
    const rows: Array<[string, string | null]> = [
      ...LAYER_STOPS.map(([, place, tab]) => [place, tab] as [string, string | null]),
      ['sun', null],
      ['earth-orbit', null],
      ['earth', 'tonight'],
    ]
    for (const [place, tab] of rows) {
      const word = framePlace(place) ?? placeAlias(place)
      const key = /^[a-z]+$/.test(word) ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : word
      const stop = stopForKey(key)
      expect(stop.id, `${place} is claimed by a stop, not the fallback`).not.toBe('object')
      if (tab !== null) expect(stop.tabs.map((t) => t.id)).toContain(tab)
    }
  })

  /**
   * Every file that reads the address's params. A new reader may parse a hash key this map does
   * not know: it fails here until its key is handled in `routeMap.ts` and the file is listed.
   */
  const READERS = [
    'components/orrery/orreryLink.ts',
    'components/orrery/useOrreryLink.ts',
    'components/panels/useSkyLink.ts',
    'hooks/useHashView.ts',
    'lib/sky/skyLink.ts',
    'lib/viewRoute.ts',
    'next/NextHome.tsx',
    'next/destination/DestinationAddress.tsx',
    'next/earth/homeSkyAddress.ts',
    'next/earth/homeSkyLink.ts',
    'next/today/pickItem.ts',
    'store/ui.ts',
  ]

  it('knows every file that reads the address', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) =>
      /\.(ts|tsx)$/.test(f),
    )
    const found = files
      .filter((f) =>
        /\b(paramsOf|parseLocation|readLocation)\(/.test(readFileSync(join(SRC, f), 'utf8')),
      )
      .map((f) => f.split('\\').join('/'))
      .sort()
    expect(found).toEqual([...READERS].sort())
  })

  it('imports only the pure shared module, with its extension, so Node can run it', () => {
    for (const file of ['routeMap.ts', 'linkKeys.ts']) {
      const source = readFileSync(join(SRC, 'lib', file), 'utf8')
      const imports = [...source.matchAll(/^\s*import\s[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1])
      expect(imports).toEqual(file === 'routeMap.ts' ? ['./linkKeys.ts'] : [])
      expect(source).not.toMatch(/\brequire\(/)
    }
  })
})

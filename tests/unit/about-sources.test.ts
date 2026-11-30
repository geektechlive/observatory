/**
 * About lists every source (#288). The list is derived from `src/lib/health.ts` (`SOURCE_NAMES`)
 * and from the orrery's own Data sources list, so these tests fail the moment a feed or a source
 * has no entry, or a credit that a source's terms require drifts from the string its surface shows.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { SOURCE_NAMES } from '@/lib/health'
import { SOURCES as ORRERY_SOURCES } from '@/lib/orrery/sources'
import {
  aboutEntries,
  FEED_PROVIDER,
  missingFromAbout,
  PROVIDERS,
} from '@/next/chrome/aboutSources'

const ENTRIES = aboutEntries(SOURCE_NAMES)

describe('About covers every feed in health.ts', () => {
  it('has an entry for every SourceName', () => {
    expect(missingFromAbout(SOURCE_NAMES)).toEqual([])
    const listed = new Set(ENTRIES.flatMap((e) => e.feeds))
    for (const name of SOURCE_NAMES) expect(listed.has(name), name).toBe(true)
  })

  it('reports a feed that has no provider, so a new SourceName cannot be left out', () => {
    expect(missingFromAbout([...SOURCE_NAMES, 'a-new-feed'])).toEqual(['a-new-feed'])
  })

  it('names the providers the issue found missing', () => {
    const names = ENTRIES.map((e) => e.name).join(' | ')
    for (const wanted of [
      'USGS',
      'National Weather Service',
      'Naval Observatory',
      'Open-Meteo',
      'RocketLaunch.Live',
      'Deep Space Network',
      'SDO',
      'Global Monitoring',
      'Curiosity',
      'Exoplanet Archive',
      'Spaceflight News',
      'OpenAQ',
      'adsb.lol',
    ]) {
      expect(names, wanted).toContain(wanted)
    }
  })

  it('lists each provider once, and gives each a link and a plain sentence', () => {
    const ids = ENTRIES.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const e of ENTRIES) {
      expect(e.url, e.id).toMatch(/^https:\/\//)
      expect(e.gives.length, e.id).toBeGreaterThan(10)
    }
  })

  it('uses every provider it defines (none is dead text)', () => {
    const used = new Set(ENTRIES.map((e) => e.id))
    for (const id of Object.keys(PROVIDERS)) expect(used.has(id as never), id).toBe(true)
    for (const provider of Object.values(FEED_PROVIDER))
      expect(Object.hasOwn(PROVIDERS, provider)).toBe(true)
  })
})

describe('About covers every entry of the orrery Data sources list, with its credit', () => {
  it('has a provider for each orrery source id', () => {
    const claimed = new Set<string>(
      Object.values(PROVIDERS).flatMap((p) => ('orrery' in p ? p.orrery : [])),
    )
    for (const s of ORRERY_SOURCES) expect(claimed.has(s.id), s.id).toBe(true)
  })

  it('keeps every credit string the orrery list carries, word for word', () => {
    for (const s of ORRERY_SOURCES) {
      if (!s.credit) continue
      const owner = ENTRIES.find((e) => e.orrery?.includes(s.id))
      expect(owner?.credit, s.id).toBe(s.credit)
    }
  })
})

describe('credits that a source’s terms require', () => {
  const src = (path: string) => readFileSync(join(import.meta.dirname, '../../src', path), 'utf8')
  const credit = (id: string) => ENTRIES.find((e) => e.id === id)?.credit

  it('RocketLaunch.Live: the text its terms ask for, as RocketLaunchCredit prints it', () => {
    expect(src('components/ui/RocketLaunchCredit.tsx')).toContain(
      `>\n        ${credit('rocketlaunch')}\n`,
    )
  })

  it('OpenAQ and adsb.lol: the map’s attribution names, with adsb.lol’s licence', () => {
    const map = src('components/world-map/WorldMap.tsx')
    expect(map).toContain('OpenAQ</a> and its data providers')
    expect(credit('openaq')).toBe('Air quality: OpenAQ and its data providers')
    expect(map).toContain('adsb.lol</a> (ODbL)')
    expect(credit('adsb-lol')).toBe('Aircraft: adsb.lol (ODbL)')
  })

  it('Space-Track.org is credited', () => {
    expect(credit('space-track')).toBe('Data from Space-Track.org')
  })
})

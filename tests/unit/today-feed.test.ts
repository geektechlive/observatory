/**
 * The Today hub's feed model (#287): what each source contributes, the order, de-duplication, the
 * age cut-off, and that every item names a place the destination address can fly to. The cases that
 * read a time run in two zones that are not UTC, because a zone-less CNEOS stamp read as
 * local time is right on a UTC machine and wrong everywhere else.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { framePlace } from '@/next/destination/placeKeys'
import { resolveTab, stopForKey } from '@/next/destination/registry'
import { placeAlias } from '@/next/orbit/orbitPlace'
import {
  ago,
  type ApproachIn,
  buildFeed,
  cleanText,
  type FeedInput,
  type FeedItem,
  MAX_ITEMS,
  pulseKeys,
  utcMs,
} from '@/next/today/todayFeed'
import type { Reentry } from '@/schemas/spaceTrack'

const NOW = Date.parse('2026-11-29T12:00:00Z')
const HOUR = 3_600_000
const DAY = 24 * HOUR
const JD_UNIX = 2_440_587.5
const jdAt = (ms: number) => ms / DAY + JD_UNIX

const EMPTY: FeedInput = {
  nowMs: NOW,
  followed: [],
  quakes: null,
  approaches: null,
  reentries: null,
  wind: null,
  donki: null,
  events: null,
  sentry: null,
  fireballs: null,
  voice: {},
}
const feed = (over: Partial<FeedInput>) => buildFeed({ ...EMPTY, ...over })
const ids = (items: readonly FeedItem[]) => items.map((i) => i.id)

const quake = (id: string, mag: number | null, hoursAgo: number, place = 'Honshu, Japan') => ({
  id,
  mag,
  place,
  depthKm: 10,
  time: NOW - hoursAgo * HOUR,
})
const approach = (
  des: string,
  distAu: number,
  daysAhead: number,
  fine: unknown = {},
): ApproachIn => ({
  id: `sb:${des}`,
  des,
  name: `(${des})`,
  fine,
  closeApproach: {
    jd: jdAt(NOW + daysAhead * DAY),
    date: new Date(NOW + daysAhead * DAY).toISOString(),
    distAu,
  },
})
const reentry = (noradId: string, hoursAhead: number): Reentry => ({
  noradId,
  decayEpoch: new Date(NOW + hoursAhead * HOUR).toISOString(),
  windowMin: 480,
  msgEpoch: new Date(NOW - HOUR).toISOString(),
  lat: null,
  lon: null,
  highInterest: false,
})

describe('what each source contributes', () => {
  it('quakes: the strongest of the last 24 hours, as a hazard from M6 (severity.ts)', () => {
    const items = feed({
      quakes: [quake('a', 4.1, 1), quake('b', 6.4, 5), quake('c', 6.9, 30), quake('d', null, 1)],
    })
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      id: 'quake-b',
      kind: 'quake',
      lead: { value: 'M6.4', unit: null },
      key: 'Earth',
      tab: 'quakes',
      hazard: true,
      pulse: true,
    })
    expect(items[0]?.detail).toContain('Honshu, Japan, 5 h ago, 10 km down')
  })

  it('quakes: M4.5 to M6 is a watch, not a hazard: it pulses while fresh but is not red', () => {
    expect(feed({ quakes: [quake('a', 5.7, 2)] })[0]).toMatchObject({ hazard: false, pulse: true })
  })

  it('quakes: under M4.5 is neither, and a watch older than six hours no longer pulses', () => {
    expect(feed({ quakes: [quake('a', 4.1, 2)] })[0]).toMatchObject({ hazard: false, pulse: false })
    expect(feed({ quakes: [quake('a', 6.1, 9)] })[0]).toMatchObject({ hazard: true, pulse: false })
  })

  it('approaches: the two nearest passes this week, with the miss distance in lunar distances', () => {
    const items = feed({
      approaches: [approach('A', 0.05, 2), approach('B', 0.01, 3), approach('C', 0.02, 1)],
    })
    const rows = items.filter((i) => i.kind === 'approach')
    // The nearest two (B, C), the sooner first; A is third nearest and left out.
    expect(rows.map((r) => r.id)).toEqual(['approach-sb:C', 'approach-sb:B'])
    const b = rows.find((r) => r.id === 'approach-sb:B')
    expect(b?.lead).toEqual({ value: '3.89', unit: 'LD' })
    expect(b?.key).toBe('sb:B')
    expect(b?.tab).toBeNull()
  })

  it('approaches: the title follows the tense of the pass, "passed" once it has happened (#306)', () => {
    const [past] = feed({ approaches: [approach('P', 0.01, -2 / 24)] })
    const [future] = feed({ approaches: [approach('F', 0.01, 2)] })
    expect(past?.title).toBe('Asteroid P passed')
    expect(past?.detail).toContain('ago')
    expect(future?.title).toBe('Asteroid F passes')
  })

  it('approaches: a pass that has happened does not pulse, and ranks below every upcoming one (#306)', () => {
    const passed = approach('P', 0.0001, -2 / 24)
    const items = feed({
      approaches: [passed, approach('Far', 0.02, 6.5)],
      quakes: [quake('q', 4.1, 2)],
    })
    const rows = items.filter((i) => i.kind === 'approach')
    // Still listed while inside the feed's window, worded "passed"...
    expect(rows.map((r) => r.id)).toContain('approach-sb:P')
    expect(rows.find((r) => r.id === 'approach-sb:P')?.title).toBe('Asteroid P passed')
    // ...but last: below the furthest upcoming pass and below an upcoming-news item (the quake).
    expect(ids(items).indexOf('approach-sb:P')).toBeGreaterThan(
      ids(items).indexOf('approach-sb:Far'),
    )
    expect(ids(items).indexOf('approach-sb:P')).toBeGreaterThan(ids(items).indexOf('quake-q'))
    // Not news any more: no ring on the orrery, and no key in the pulse set.
    expect(rows.find((r) => r.id === 'approach-sb:P')?.pulse).toBe(false)
    expect(pulseKeys(items)).not.toContain('sb:P')
  })

  it('approaches: one the orrery has no position for goes to the approaches list, not to a missing object', () => {
    const [item] = feed({ approaches: [approach('Z', 0.01, 2, null)] })
    expect(item).toMatchObject({ key: 'L1', tab: 'approaches', pulse: false })
  })

  it('approaches: a pass within a day and a half of a drawn object pulses; a distant one does not', () => {
    const near = feed({ approaches: [approach('N', 0.01, 1)] })[0]
    const far = feed({ approaches: [approach('F', 0.01, 5)] })[0]
    expect(near?.pulse).toBe(true)
    expect(far?.pulse).toBe(false)
  })

  it('re-entries: counts this week and names the next, crediting nothing it did not read', () => {
    const [item] = feed({
      reentries: {
        list: [reentry('100', 30), reentry('200', 5), reentry('300', 24 * 9)],
        names: { '200': 'STARLINK-1193' },
      },
    })
    expect(item).toMatchObject({
      id: 'reentry-week',
      lead: { value: '2', unit: null },
      key: 'sat:25544',
      tab: 'satellites',
      pulse: false,
    })
    expect(item?.detail).toContain('Next: STARLINK-1193, 29 Nov 17:00 UTC')
    expect(item?.title).toBe('Re-entries due this week')
  })

  it('re-entries: one object reads in the singular, and none this week makes no item', () => {
    expect(feed({ reentries: { list: [reentry('1', 5)], names: {} } })[0]?.title).toBe(
      'Re-entry due this week',
    )
    expect(feed({ reentries: { list: [reentry('1', 24 * 9)], names: {} } })).toEqual([])
  })

  it('space weather: quiet, a watch and a storm, by Kp', () => {
    const quiet = feed({ wind: { kp: 1, speedKmS: 306.4 } })[0]
    expect(quiet).toMatchObject({
      lead: { value: 'Kp 1', unit: null },
      title: 'Space weather is quiet',
      detail: 'Solar wind 306 km/s',
      hazard: false,
      pulse: false,
      key: 'Sun',
      tab: 'wind',
    })
    expect(feed({ wind: { kp: 4, speedKmS: 400 } })[0]).toMatchObject({
      title: 'Aurora may reach lower latitudes',
      hazard: false,
      pulse: false,
    })
    expect(feed({ wind: { kp: 5.33, speedKmS: 700 } })[0]).toMatchObject({
      lead: { value: 'Kp 5.3', unit: null },
      title: 'Geomagnetic storm under way',
      hazard: false,
      pulse: true,
    })
    expect(feed({ wind: { kp: 7, speedKmS: 800 } })[0]).toMatchObject({
      title: 'Strong geomagnetic storm under way',
      hazard: true,
      pulse: true,
    })
  })

  it('space weather: no Kp and no wind speed is no claim', () => {
    expect(feed({ wind: { kp: null, speedKmS: null } })).toEqual([])
  })

  it('flares: the strongest M or X in two days, an X as a hazard; C class is not news', () => {
    const items = feed({
      donki: {
        flares: [
          { flrID: 'c', beginTime: '2026-11-29T10:00Z', classType: 'C9.0' },
          { flrID: 'm', beginTime: '2026-11-29T06:00Z', classType: 'M2.3', activeRegionNum: 4292 },
          { flrID: 'x', beginTime: '2026-11-28T06:00Z', classType: 'X1.1' },
          { flrID: 'old', beginTime: '2026-11-20T06:00Z', classType: 'X9.0' },
        ],
        cmes: [],
      },
    })
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      id: 'flare-x',
      lead: { value: 'X1.1', unit: null },
      hazard: true,
      key: 'Sun',
      tab: 'forecast',
    })
  })

  it('CMEs: the newest within two days with a speed', () => {
    const [item] = feed({
      donki: {
        flares: [],
        cmes: [
          { activityID: 'old', startTime: '2026-11-20T06:00Z', speed: 900 },
          { activityID: 'no-speed', startTime: '2026-11-29T06:00Z', speed: null },
          { activityID: 'new', startTime: '2026-11-29T01:30Z', speed: 1240.4, type: 'C' },
        ],
      },
    })
    expect(item).toMatchObject({
      id: 'cme-new',
      lead: { value: '1,240', unit: 'km/s' },
      key: 'Sun',
      tab: 'wind',
    })
    expect(item?.detail).toBe('10 h ago, type C')
  })

  it('events: the two newest open ones within three days; closed and stale ones are dropped', () => {
    const items = feed({
      events: [
        {
          id: 'a',
          title: 'Fire A',
          categories: [{ title: 'Wildfires' }],
          geometry: [{ date: '2026-11-29T08:00:00Z' }],
        },
        {
          id: 'b',
          title: 'Volcano B',
          categories: [{ title: 'Volcanoes' }],
          geometry: [{ date: '2026-11-28T08:00:00Z' }],
        },
        {
          id: 'c',
          title: 'Storm C',
          categories: [{ title: 'Severe Storms' }],
          geometry: [{ date: '2026-11-27T20:00:00Z' }],
        },
        {
          id: 'd',
          title: 'Closed D',
          closed: '2026-11-29T00:00:00Z',
          categories: [],
          geometry: [{ date: '2026-11-29T08:00:00Z' }],
        },
        { id: 'e', title: 'Stale E', categories: [], geometry: [{ date: '2026-10-01T08:00:00Z' }] },
      ],
    })
    expect(ids(items)).toEqual(['event-a', 'event-b'])
    expect(items[0]).toMatchObject({ key: 'Earth', tab: 'hazards', detail: 'Wildfires, 4 h ago' })
  })

  it('Sentry: the highest cumulative Palermo value, on the impact-risk tab', () => {
    const [item] = feed({
      sentry: [
        { des: '1', ps_cum: '-5.20' },
        { des: '2', ps_cum: '-2.10', fullname: '99942 Apophis (2004 MN4)' },
        { des: '3' },
      ],
    })
    expect(item).toMatchObject({
      id: 'risk-2',
      lead: { value: '-2.10', unit: 'Palermo' },
      key: 'L1',
      tab: 'risk',
    })
    expect(item?.title).toContain('99942 Apophis')
  })

  it('fireballs: the newest within a week, its zone-less time read as UTC', () => {
    const [item] = feed({
      fireballs: [
        { date: '2026-11-10 03:14:45', impactE: '0.3', alt: '30' },
        { date: '2026-11-29 08:00:00', impactE: '0.45', alt: '36.2' },
      ],
    })
    expect(item).toMatchObject({
      id: 'fireball-2026-11-29 08:00:00',
      lead: { value: '0.5 kt', unit: null },
      key: 'L1',
      tab: 'fireballs',
    })
    expect(item?.detail).toBe('4 h ago, 36.2 km up')
  })

  it('voice sentences: people and the next launch, the Moon and the week, only from answered feeds', () => {
    const items = feed({
      voice: {
        people: { state: 'ok', data: { count: 7 } },
        launch: { state: 'ok', data: { name: 'Falcon 9', hoursUntil: 80 } },
        moon: { state: 'ok', data: { phase: 'Waning Gibbous', illuminationPct: 87 } },
        neo: { state: 'ok', data: { countThisWeek: 3 } },
      },
    })
    const orbit = items.find((i) => i.id === 'voice-orbit')
    const sky = items.find((i) => i.id === 'voice-sky')
    expect(orbit?.title).toBe(
      'Seven people are in space, and the next launch, Falcon 9, is in 3 days.',
    )
    expect(orbit).toMatchObject({ key: 'sat:25544', tab: 'launches' })
    expect(sky?.title).toBe(
      'The Moon is waning gibbous, 87% lit, and three near-Earth asteroids approach this week.',
    )
    expect(sky).toMatchObject({ key: 'naif:301', tab: null })
  })

  it('voice sentences: a loading or failed feed makes no line', () => {
    expect(feed({ voice: { people: { state: 'loading' }, moon: { state: 'error' } } })).toEqual([])
  })
})

describe('ordering, de-duplication and the cut', () => {
  const everything = (): FeedInput => ({
    ...EMPTY,
    quakes: [quake('q', 6.4, 5)],
    approaches: [approach('A', 0.05, 2), approach('B', 0.01, 3)],
    reentries: { list: [reentry('200', 5)], names: {} },
    wind: { kp: 1, speedKmS: 300 },
    donki: {
      flares: [{ flrID: 'm', beginTime: '2026-11-29T06:00Z', classType: 'M2.3' }],
      cmes: [{ activityID: 'c', startTime: '2026-11-29T01:30Z', speed: 900 }],
    },
    events: [
      {
        id: 'a',
        title: 'Fire A',
        categories: [{ title: 'Wildfires' }],
        geometry: [{ date: '2026-11-29T08:00:00Z' }],
      },
    ],
    sentry: [{ des: '2', ps_cum: '-2.10' }],
    fireballs: [{ date: '2026-11-29 08:00:00', impactE: '0.45', alt: '36' }],
    voice: {
      people: { state: 'ok', data: { count: 7 } },
      launch: { state: 'ok', data: { name: 'Falcon 9', hoursUntil: 80 } },
      moon: { state: 'ok', data: { phase: 'Full Moon', illuminationPct: 100 } },
      neo: { state: 'ok', data: { countThisWeek: 3 } },
    },
  })

  it('puts a hazard before what is coming up, and that before the ambient lines', () => {
    const items = buildFeed(everything())
    expect(items[0]?.id).toBe('quake-q')
    const kinds = items.map((i) => i.kind)
    expect(kinds.indexOf('flare')).toBeLessThan(kinds.indexOf('approach'))
    expect(kinds.indexOf('approach')).toBeLessThan(kinds.indexOf('fireball'))
    // The ambient lines (Sentry, the voice sentences, quiet weather) rank below the cut.
    for (const dropped of ['risk', 'voice', 'weather']) expect(kinds).not.toContain(dropped)
  })

  it('shows the ambient lines when the day is quiet', () => {
    const full = everything()
    const quiet: FeedInput = {
      ...EMPTY,
      wind: full.wind,
      events: full.events,
      sentry: full.sentry,
      fireballs: full.fireballs,
      voice: full.voice,
    }
    const kinds = buildFeed(quiet).map((i) => i.kind)
    expect(kinds).toEqual(['fireball', 'event', 'weather', 'risk', 'voice', 'voice'])
  })

  it('keeps at most MAX_ITEMS, highest ranked, with no id twice', () => {
    const items = buildFeed(everything())
    expect(items).toHaveLength(MAX_ITEMS)
    expect(new Set(ids(items)).size).toBe(items.length)
    const ranks = items.map((i) => i.rank)
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a))
  })

  it('lists every ranked item when asked for no limit, the same order with MAX_ITEMS of them first (#309)', () => {
    const cut = buildFeed(everything())
    const all = buildFeed(everything(), Infinity)
    expect(all.length).toBeGreaterThan(MAX_ITEMS)
    expect(ids(all).slice(0, MAX_ITEMS)).toEqual(ids(cut))
    expect(new Set(ids(all)).size).toBe(all.length)
  })

  it('breaks a tie by the newer time, then by id, so the order never flickers between polls', () => {
    const items = feed({
      events: [
        { id: 'old', title: 'Old', categories: [], geometry: [{ date: '2026-11-28T08:00:00Z' }] },
        { id: 'new', title: 'New', categories: [], geometry: [{ date: '2026-11-29T08:00:00Z' }] },
      ],
    })
    expect(ids(items)).toEqual(['event-new', 'event-old'])
  })

  it('tells one object once: a Sentry object that is also a close approach keeps the approach', () => {
    const items = feed({
      approaches: [approach('99942', 0.0003, 2)],
      sentry: [{ des: '99942', ps_cum: '-2.1' }],
    })
    expect(ids(items)).toEqual(['approach-sb:99942'])
  })

  it('does not list the same event twice when a feed repeats it', () => {
    const e = {
      id: 'a',
      title: 'Fire',
      categories: [],
      geometry: [{ date: '2026-11-29T08:00:00Z' }],
    }
    expect(ids(feed({ events: [e, e] }))).toEqual(['event-a'])
  })

  it('cuts by age: a quake of 25 hours, a flare of 3 days and an event of 4 days are not news', () => {
    const items = feed({
      quakes: [quake('q', 6, 25)],
      donki: {
        flares: [{ flrID: 'f', beginTime: '2026-11-26T06:00Z', classType: 'X2.0' }],
        cmes: [],
      },
      events: [
        { id: 'e', title: 'E', categories: [], geometry: [{ date: '2026-11-25T08:00:00Z' }] },
      ],
    })
    expect(items).toEqual([])
  })

  it('does not list a pass more than a week away, or one that ended more than half a day ago', () => {
    expect(feed({ approaches: [approach('A', 0.01, 8)] })).toEqual([])
    expect(feed({ approaches: [approach('A', 0.01, -1)] })).toEqual([])
    expect(ids(feed({ approaches: [approach('A', 0.01, -0.25)] }))).toEqual(['approach-sb:A'])
  })

  it('is an empty list when no feed has answered', () => {
    expect(buildFeed(EMPTY)).toEqual([])
  })
})

describe('followed places', () => {
  const day = {
    quakes: [quake('q', 4.1, 2)],
    wind: { kp: 1, speedKmS: 300 },
    fireballs: [{ date: '2026-11-29 08:00:00', impactE: '0.45', alt: '36' }],
  }

  it('ranks an item about a followed place above the ambient lines, and marks it', () => {
    const plain = feed(day)
    expect(plain.map((i) => i.kind)).toEqual(['fireball', 'quake', 'weather'])
    const followed = feed({ ...day, followed: ['Sun'] })
    expect(followed.map((i) => i.kind)).toEqual(['weather', 'fireball', 'quake'])
    expect(followed.find((i) => i.kind === 'weather')?.followed).toBe(true)
    expect(followed.filter((i) => i.followed)).toHaveLength(1)
  })

  it('does not lift a followed place above a hazard', () => {
    const items = feed({
      quakes: [quake('q', 6.8, 2)],
      wind: { kp: 1, speedKmS: 300 },
      followed: ['Sun'],
    })
    expect(items[0]?.kind).toBe('quake')
  })

  it('puts a followed item above every non-hazard item: a fireball over a watch quake', () => {
    const items = feed({
      quakes: [quake('q', 5.2, 2)],
      fireballs: [{ date: '2026-11-29 08:00:00', impactE: '0.45', alt: '36' }],
      followed: ['L1'],
    })
    expect(items.map((i) => i.kind)).toEqual(['fireball', 'quake'])
  })

  it('puts a followed Sentry object above an M flare and watch weather', () => {
    const items = feed({
      sentry: [{ des: '2', ps_cum: '-2.10' }],
      donki: {
        flares: [{ flrID: 'm', beginTime: '2026-11-29T06:00Z', classType: 'M2.3' }],
        cmes: [],
      },
      wind: { kp: 5, speedKmS: 500 },
      followed: ['L1'],
    })
    expect(items[0]?.kind).toBe('risk')
  })

  it('never puts a followed item above a hazard, whatever its own rank', () => {
    const items = feed({
      quakes: [quake('q', 6.8, 2)],
      approaches: [approach('N', 0.001, 0)],
      followed: ['sb:N'],
    })
    expect(items[0]?.kind).toBe('quake')
    expect(items.find((i) => i.kind === 'approach')?.followed).toBe(true)
  })

  it('marks nothing when nothing is followed, and changes nothing else about an item', () => {
    const [a] = feed(day)
    const [b] = feed({ ...day, followed: ['Mars'] })
    expect(a).toEqual(b)
    expect(a?.followed).toBe(false)
  })
})

describe('where every item flies', () => {
  it('names a place and tab the destination registry knows, for every kind', () => {
    // One source at a time, so the length cut never hides a kind from the check.
    const sources: Partial<FeedInput>[] = [
      { quakes: [quake('q', 5.7, 5)] },
      { approaches: [approach('A', 0.05, 2)] },
      { approaches: [approach('Z', 0.01, 2, null)] },
      { reentries: { list: [reentry('200', 5)], names: {} } },
      { wind: { kp: 6, speedKmS: 700 } },
      {
        donki: {
          flares: [{ flrID: 'm', beginTime: '2026-11-29T06:00Z', classType: 'M2.3' }],
          cmes: [],
        },
      },
      {
        donki: {
          flares: [],
          cmes: [{ activityID: 'c', startTime: '2026-11-29T01:30Z', speed: 900 }],
        },
      },
      {
        events: [
          { id: 'a', title: 'Fire', categories: [], geometry: [{ date: '2026-11-29T08:00:00Z' }] },
        ],
      },
      { sentry: [{ des: '2', ps_cum: '-2.10' }] },
      { fireballs: [{ date: '2026-11-29 08:00:00', impactE: '0.45', alt: '36' }] },
      {
        voice: {
          people: { state: 'ok', data: { count: 7 } },
          moon: { state: 'ok', data: { phase: 'Full Moon', illuminationPct: 100 } },
        },
      },
    ]
    const items = sources.flatMap((s) => buildFeed({ ...EMPTY, ...s }))
    expect(new Set(items.map((i) => i.kind))).toEqual(
      new Set([
        'quake',
        'approach',
        'reentry',
        'weather',
        'flare',
        'cme',
        'event',
        'risk',
        'fireball',
        'voice',
      ]),
    )
    for (const item of items) {
      const stop = stopForKey(framePlace(item.key) ?? placeAlias(item.key))
      // A tab that is named must be one of the stop's own, exactly: a typo would fall back to the first.
      if (item.tab !== null) expect(resolveTab(stop, item.tab).id, item.id).toBe(item.tab)
      expect(stop.id, item.id).not.toBe('object')
    }
  })

  it('names the stop the words say: Earth, the Sun, Near Earth, Earth orbit, the Moon', () => {
    const stopOf = (key: string) => stopForKey(key).id
    expect(stopOf('Earth')).toBe('earth')
    expect(stopOf('Sun')).toBe('sun')
    expect(stopOf('sb:99942')).toBe('near-earth')
    expect(stopOf('L1')).toBe('near-earth')
    expect(stopOf('sat:25544')).toBe('earth-orbit')
    expect(stopOf('naif:301')).toBe('moon')
  })
})

describe('the news pulse', () => {
  it('pulses a drawn object once, in the feed order, and never a satellite', () => {
    const items = feed({
      quakes: [quake('q', 5.7, 2)],
      wind: { kp: 6, speedKmS: 700 },
      approaches: [approach('N', 0.01, 1)],
      reentries: { list: [reentry('200', 5)], names: {} },
    })
    // Ranked: the near pass (66), the quake (60), the storm (55).
    expect(pulseKeys(items)).toEqual(['sb:N', 'Earth', 'Sun'])
  })

  it('has no pulse when nothing has news', () => {
    expect(pulseKeys(feed({ wind: { kp: 1, speedKmS: 300 } }))).toEqual([])
  })
})

describe('no dashes on screen', () => {
  it('shows a fireball with no energy by its tag, not by a dash as the figure', () => {
    const [item] = feed({ fireballs: [{ date: '2026-11-29 08:00:00', impactE: null, alt: null }] })
    expect(item?.kind).toBe('fireball')
    expect(item?.lead).toBeNull()
    expect(item?.tag).toBe('FIREBALL')
  })

  it('has no em dash in any item of a full feed, or of a feed with gaps in it', () => {
    const gaps: FeedInput = {
      ...EMPTY,
      fireballs: [{ date: '2026-11-29 08:00:00', impactE: 'n/a', alt: null }],
      sentry: [{ des: '7', ps_cum: '-3.0' }],
      quakes: [{ id: 'q', mag: 5.1, place: 'Somewhere', depthKm: null, time: NOW - HOUR }],
    }
    for (const item of buildFeed(gaps)) {
      expect(`${item.title} ${item.detail} ${item.lead?.value ?? ''} ${item.tag}`).not.toContain(
        '—',
      )
    }
  })
})

describe('untrusted text', () => {
  it('strips control and direction characters and clips to one short line', () => {
    expect(cleanText('Fire‮ in\u0000 the\n  woods')).toBe('Fire in the woods')
    expect(cleanText('x'.repeat(300))).toHaveLength(140)
    expect(cleanText('x'.repeat(300)).endsWith('…')).toBe(true)
    expect(cleanText(null)).toBe('')
  })

  it('keeps markup as text: a title with a tag stays a plain string for React to escape', () => {
    const [item] = feed({
      events: [
        {
          id: 'x',
          title: '<img src=x onerror=alert(1)> fire',
          categories: [],
          geometry: [{ date: '2026-11-29T08:00:00Z' }],
        },
      ],
    })
    expect(item?.title).toBe('<img src=x onerror=alert(1)> fire')
    expect(typeof item?.title).toBe('string')
  })
})

describe.each(['America/Chicago', 'Pacific/Auckland'])('times in %s', (zone) => {
  const was = process.env.TZ
  beforeEach(() => {
    process.env.TZ = zone
  })
  afterEach(() => {
    if (was === undefined) delete process.env.TZ
    else process.env.TZ = was
  })

  it('runs in a zone that is not UTC', () => {
    expect(new Date('2026-11-29T18:00:00Z').getTimezoneOffset()).not.toBe(0)
  })

  it('reads a zone-less CNEOS stamp as UTC', () => {
    expect(utcMs('2026-11-29 09:00:00.000')).toBe(Date.parse('2026-11-29T09:00:00Z'))
    expect(utcMs('2026-11-29 08:00:00')).toBe(Date.parse('2026-11-29T08:00:00Z'))
    expect(utcMs('2026-11-29T12:00:00-06:00')).toBe(Date.parse('2026-11-29T18:00:00Z'))
  })

  it('gives the same ages, texts and UTC times as in UTC', () => {
    const items = buildFeed({
      ...EMPTY,
      fireballs: [{ date: '2026-11-29 08:00:00', impactE: '0.45', alt: '36' }],
      reentries: { list: [reentry('200', 5)], names: {} },
      approaches: [approach('A', 0.05, 2)],
    })
    expect(items.find((i) => i.kind === 'fireball')?.detail).toBe('4 h ago, 36 km up')
    expect(items.find((i) => i.kind === 'reentry')?.detail).toContain('29 Nov 17:00 UTC')
    expect(items.find((i) => i.kind === 'approach')?.detail).toContain('2026-12-01 12:00 UTC')
  })
})

describe('ago', () => {
  it('reads past and future, in days, hours or minutes', () => {
    expect(ago(NOW, NOW - 20 * 60_000)).toBe('20 min ago')
    expect(ago(NOW, NOW - 5 * HOUR)).toBe('5 h ago')
    expect(ago(NOW, NOW - 2 * DAY)).toBe('2 d ago')
    expect(ago(NOW, NOW + 3 * HOUR)).toBe('in 3 h')
    expect(ago(NOW, NOW - 10_000)).toBe('1 min ago')
  })
})

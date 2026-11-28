/**
 * "No data is lost" (#281, the #274 redesign): every data source and every console panel must be
 * mounted by some stop in the destination registry (`src/next/destination/registry.ts`), or be
 * named here as pending on the issue that will mount it. The default site's panels are not
 * deleted at the flip (#292) until this list is empty.
 *
 * Each tab in the registry declares what it mounts (`mounts.sources`, `mounts.panels`). That is a
 * declaration, checked here against the real list of sources and the real files under
 * `src/components`; it does not prove the tab's component renders the panel. The unit that mounts
 * one moves it from PENDING to its tab's `mounts` in the same commit, and this test fails if it
 * forgets either half.
 *
 * What the scan covers: only `panels/`, `stage/`, `lens/`, `*Panel.tsx` under `src/components`
 * and the named extras below. A panel written elsewhere, under another name, is not seen.
 *
 * How the lists are built, so a new one cannot slip past:
 * - sources: `SOURCE_NAMES` from `src/lib/health.ts`, the same list the health check judges.
 * - panels: every `.tsx` under `src/components/panels`, `stage` and `lens`, every `*Panel.tsx`
 *   anywhere under `src/components`, and the few named extras below. A new file in those folders
 *   fails the test until it is mounted, pending or exempt (with a reason).
 */
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'vitest'

import { SOURCE_NAMES } from '@/lib/health'
import { STOPS } from '@/next/destination/registry'

/** The units that build the stops: Earth, Earth orbit, Sun, Moon/Mars/Near Earth/Beyond, Today. */
const ISSUES = [283, 284, 285, 286, 287] as const
type Issue = (typeof ISSUES)[number]

/** Sources that no stop mounts yet, and the issue that will. From the plan's no-data-lost map. */
const PENDING_SOURCES: Readonly<Record<string, Issue>> = {
  // Earth (#283): Quakes, Hazards and weather, Aurora and Kp, Climate, Tonight's sky.
  quakes: 283,
  aftershocks: 283,
  nws: 283,
  gdacs: 283,
  fires: 283,
  buoys: 283,
  'air-quality': 283,
  aurora: 283,
  co2: 283,
  epic: 283,
  planets: 283,
  'sun-moon': 283,
  'comets-tonight': 283,
  weather: 283, // not in the plan's table: the weather map layer, so Hazards and weather
  aircraft: 283, // not in the plan's table: an Earth map layer, so Hazards and weather
  eonet: 283, // also a Today feed (#287); the Earth tab is its full view
  // Earth orbit (#284): Now, Satellites, Launches, ISS altitude.
  'iss-tle': 284,
  'people-in-space': 284,
  satellites: 284,
  spacetrack: 284, // the box score and re-entries; the Now card shows only one object's row
  // Sun (#285): Now, Wind and storms, Forecast, Imagery.
  'solar-wind': 285,
  geomag: 285,
  cme: 285,
  'solar-activity': 285,
  'solar-regions': 285,
  'swpc-alerts': 285,
  'solar-cycle': 285,
  donki: 285,
  // Moon, Mars, Near Earth, Beyond (#286).
  'mars-weather': 286,
  neo: 286,
  'orrery-neo': 286, // the Now card shows one approach; Close approaches lists them all
  sentry: 286,
  fireball: 286,
  exoplanets: 286,
  // Today hub (#287): Today feed, Launches, News, Picture of the day.
  launches: 287,
  'space-news': 287,
  apod: 287,
}

/** Panels that no stop mounts yet, by file name without `.tsx`. */
const PENDING_PANELS: Readonly<Record<string, Issue>> = {
  // Earth (#283)
  SeismicPanel: 283,
  NwsAlertsPanel: 283,
  GeomagKpPanel: 283,
  Co2Panel: 283,
  EpicPanel: 283,
  PlanetsPanel: 283,
  SunMoonPanel: 283,
  TonightPanel: 283,
  CometsTonight: 283,
  SkyViewPanel: 283,
  SkyStage: 283,
  DsnPanel: 283,
  WorldMap: 283,
  GlobeHost: 283, // not in the plan's table: the Earth globe itself, with the map layers
  SubsolarPlate: 283, // not in the plan's table: the Earth globe's subsolar readout
  // Earth orbit (#284)
  IssPlate: 284,
  PeopleInSpacePanel: 284,
  SatBrowser: 284,
  // Sun (#285)
  SunStage: 285,
  SunImageryPanel: 285,
  SolarWindPanel: 285,
  GeomagPanel: 285,
  CmePanel: 285,
  SolarRegionsPanel: 285,
  SwpcAlertsPanel: 285,
  SolarCyclePanel: 285,
  SolarActivityPanel: 285,
  SpaceWeatherStrip: 285, // not in the plan's table: Sun Rest's strip, so the Sun stop
  // Moon, Mars, Near Earth, Beyond (#286)
  MarsWeatherPanel: 286,
  ExoplanetPanel: 286,
  AsteroidTable: 286,
  SentryPanel: 286,
  FireballList: 286,
  // Today hub (#287)
  LaunchPanel: 287,
  SpaceNewsPanel: 287,
  ApodCard: 287,
  Ticker: 287,
  ConsoleVoice: 287,
}

/** Files that are not a panel of their own, each with the reason. A helper must have a parent. */
const EXEMPT_PANELS: Readonly<Record<string, string>> = {
  ApodLightbox: 'the picture of the day opens in it; part of ApodCard',
  SkyDome: 'the dome SkyViewPanel draws',
  KpSparkline: 'the strip inside GeomagKpPanel',
  SunRegionLayer: 'the region marks SunStage lays over the disc',
  ExpandButton: 'a control the lens plates share, not data',
  GlassPanel: 'a layout wrapper, not data',
}

/** The files outside the enumerated folders that are panels all the same. */
const EXTRA_PANELS = [
  'orrery/SatBrowser.tsx',
  'world-map/WorldMap.tsx',
  'globe/GlobeHost.tsx',
  'ticker/Ticker.tsx',
  'consoles/ConsoleVoice.tsx',
]

const COMPONENTS = join(process.cwd(), 'src', 'components')
const PANEL_DIRS = ['panels', 'stage', 'lens']

function tsxIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.tsx'))
    .map((e) => relative(COMPONENTS, join(e.parentPath, e.name)))
}

const nameOf = (file: string) => file.replace(/^.*\//, '').replace(/\.tsx$/, '')

/** Every panel component's name, found in the source tree. */
function panelNames(): string[] {
  const files = new Set<string>(EXTRA_PANELS)
  for (const dir of PANEL_DIRS) for (const f of tsxIn(join(COMPONENTS, dir))) files.add(f)
  for (const f of tsxIn(COMPONENTS)) if (f.endsWith('Panel.tsx')) files.add(f)
  return [...files].map(nameOf).sort()
}

interface CoverageInput {
  kind: string
  items: readonly string[]
  mounted: ReadonlySet<string>
  pending: Readonly<Record<string, number>>
  exempt?: Readonly<Record<string, string>>
}

/** What is wrong, one line each; empty when every item is accounted for exactly once. */
export function coverageProblems(i: CoverageInput): string[] {
  const out: string[] = []
  const exempt = i.exempt ?? {}
  const known = new Set(i.items)
  const allowed = new Set<number>(ISSUES)
  for (const item of i.items) {
    const isMounted = i.mounted.has(item)
    const isPending = Object.hasOwn(i.pending, item)
    const isExempt = Object.hasOwn(exempt, item)
    if (isExempt && (isMounted || isPending)) {
      out.push(`${i.kind} ${item} is exempt and also ${isMounted ? 'mounted' : 'pending'}`)
    } else if (isMounted && isPending) {
      out.push(`${i.kind} ${item} is both mounted and pending: remove it from PENDING`)
    } else if (!isMounted && !isPending && !isExempt) {
      out.push(
        `${i.kind} ${item} is mounted by no stop and is not pending: add it to a tab or PENDING`,
      )
    }
  }
  for (const [item, issue] of Object.entries(i.pending)) {
    if (!known.has(item)) out.push(`pending ${i.kind} ${item} does not exist`)
    if (!allowed.has(issue))
      out.push(`pending ${i.kind} ${item} names #${String(issue)}, not #283 to #287`)
  }
  for (const item of Object.keys(exempt)) {
    if (!known.has(item)) out.push(`exempt ${i.kind} ${item} does not exist`)
  }
  for (const item of i.mounted) {
    if (!known.has(item)) out.push(`a stop mounts ${i.kind} ${item}, which does not exist`)
  }
  return out
}

describe('the coverage check itself', () => {
  const base = {
    kind: 'source',
    items: ['a', 'b', 'c'],
    mounted: new Set(['a']),
    pending: { b: 283, c: 287 },
  }

  it('passes when every item is mounted xor pending', () => {
    expect(coverageProblems(base)).toEqual([])
  })

  it('fails an item that is neither mounted nor pending', () => {
    expect(coverageProblems({ ...base, pending: { b: 283 } })).toEqual([
      expect.stringContaining('source c is mounted by no stop'),
    ])
  })

  it('fails a pending item that names an issue outside #283 to #287', () => {
    expect(coverageProblems({ ...base, pending: { b: 283, c: 281 } })).toEqual([
      expect.stringContaining('names #281'),
    ])
    expect(coverageProblems({ ...base, pending: { b: 288, c: 287 } })).toEqual([
      expect.stringContaining('names #288'),
    ])
  })

  it('fails an item that is both mounted and pending', () => {
    expect(coverageProblems({ ...base, pending: { a: 283, b: 283, c: 283 } })).toEqual([
      expect.stringContaining('both mounted and pending'),
    ])
  })

  it('fails a name that does not exist, in pending, exempt or mounted', () => {
    expect(coverageProblems({ ...base, pending: { b: 283, c: 283, zz: 283 } })).toEqual([
      expect.stringContaining('zz does not exist'),
    ])
    expect(coverageProblems({ ...base, mounted: new Set(['a', 'qq']) })).toEqual([
      expect.stringContaining('qq, which does not exist'),
    ])
    expect(coverageProblems({ ...base, exempt: { nope: 'why' } })).toEqual([
      expect.stringContaining('exempt source nope does not exist'),
    ])
  })

  it('lets an exempt item be neither mounted nor pending, but not both', () => {
    const exempt = { c: 'a helper' }
    expect(coverageProblems({ ...base, pending: { b: 283 }, exempt })).toEqual([])
    expect(coverageProblems({ ...base, exempt: { b: 'x' } })).toEqual([
      expect.stringContaining('exempt and also pending'),
    ])
  })
})

const tabs = STOPS.flatMap((s) => s.tabs)
const mountedSources = new Set<string>(tabs.flatMap((t) => t.mounts.sources))
const mountedPanels = new Set<string>(tabs.flatMap((t) => t.mounts.panels))

describe('no data is lost (#274): every source and panel has a stop', () => {
  it('accounts for every health.ts SourceName', () => {
    expect(
      coverageProblems({
        kind: 'source',
        items: SOURCE_NAMES,
        mounted: mountedSources,
        pending: PENDING_SOURCES,
      }),
    ).toEqual([])
  })

  it('accounts for every console panel component', () => {
    expect(
      coverageProblems({
        kind: 'panel',
        items: panelNames(),
        mounted: mountedPanels,
        pending: PENDING_PANELS,
        exempt: EXEMPT_PANELS,
      }),
    ).toEqual([])
  })

  it('finds the panels it should (a guard on the enumeration)', () => {
    const names = panelNames()
    for (const must of [
      'SeismicPanel',
      'ApodCard',
      'SkyStage',
      'SunStage',
      'IssPlate',
      'SatBrowser',
    ]) {
      expect(names).toContain(must)
    }
    expect(names.length).toBeGreaterThan(30)
  })

  it('gives every exempt panel a reason', () => {
    for (const reason of Object.values(EXEMPT_PANELS)) expect(reason.length).toBeGreaterThan(8)
  })
})

describe('before the flip (#292)', () => {
  // The default site's panels stay until every one has a stop. Flip this to a real test (and
  // delete the two maps above) when the last unit lands.
  it.todo('PENDING_SOURCES and PENDING_PANELS must both be empty before the flip (#292)')
})

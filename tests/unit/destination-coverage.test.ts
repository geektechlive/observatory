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
import { STOPS, TODAY_HUB } from '@/next/destination/registry'

/** The units that build the stops: Earth, Earth orbit, Sun, Moon/Mars/Near Earth/Beyond, Today. */
const ISSUES = [283, 284, 285, 286, 287] as const
type Issue = (typeof ISSUES)[number]

/**
 * Sources that no stop mounts yet, and the issue that will. From the plan's no-data-lost map.
 * Empty since the Today hub (#287) mounted the last two. A new source must be mounted by a tab,
 * or named here against the issue that will, and the flip (#292) needs this empty.
 */
const PENDING_SOURCES: Readonly<Record<string, Issue>> = {}

/** Panels that no stop mounts yet, by file name without `.tsx`. Empty, as above. */
const PENDING_PANELS: Readonly<Record<string, Issue>> = {}

/** Files that are not a panel of their own, each with the reason. A helper must have a parent. */
const EXEMPT_PANELS: Readonly<Record<string, string>> = {
  ApodLightbox: 'the picture of the day opens in it; part of ApodCard',
  SkyDome: 'the dome SkyViewPanel draws',
  KpSparkline: 'the strip inside GeomagKpPanel',
  SunRegionLayer: 'the region marks SunStage lays over the disc',
  ExpandButton: 'a control the lens plates share, not data',
  GlassPanel: 'a layout wrapper, not data',
  GlobeHost:
    "the classic Earth console's globe; the Earth stop draws its markers on the orrery's own Earth (ADR 0040, option B), so no stop mounts it, and it goes at the flip (#292)",
  Ticker:
    "folded into the Today hub's feed (#287): src/next/today/todayFeed.ts reads the ticker's sources and ranks them, so the strip itself goes at the flip (#292)",
  ConsoleVoice:
    "folded into the Today hub's feed (#287): the feed writes the same sentences from the same feeds (voice.ts), so the line itself goes at the flip (#292)",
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

// The Today hub is not one of STOPS (it claims no scene key), but its tabs mount sources all the same.
const tabs = [...STOPS, TODAY_HUB].flatMap((s) => s.tabs)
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

  it('leaves nothing pending on the Earth stop (#283)', () => {
    const pending = [...Object.entries(PENDING_SOURCES), ...Object.entries(PENDING_PANELS)]
    expect(pending.filter(([, issue]) => issue === 283)).toEqual([])
  })

  it('leaves nothing pending on the Earth orbit stop (#284)', () => {
    const pending = [...Object.entries(PENDING_SOURCES), ...Object.entries(PENDING_PANELS)]
    expect(pending.filter(([, issue]) => issue === 284)).toEqual([])
  })

  it('leaves nothing pending on the Sun stop (#285)', () => {
    const pending = [...Object.entries(PENDING_SOURCES), ...Object.entries(PENDING_PANELS)]
    expect(pending.filter(([, issue]) => issue === 285)).toEqual([])
  })

  it('leaves nothing pending on the Today hub (#287), the moon, Mars, Near Earth or Beyond (#286)', () => {
    const pending = [...Object.entries(PENDING_SOURCES), ...Object.entries(PENDING_PANELS)]
    expect(pending.filter(([, issue]) => issue === 286 || issue === 287)).toEqual([])
  })

  it('gives every exempt panel a reason', () => {
    for (const reason of Object.values(EXEMPT_PANELS)) expect(reason.length).toBeGreaterThan(8)
  })
})

describe('before the flip (#292)', () => {
  // The default site's panels stay until every one has a stop, and the last unit (#287) has
  // landed: from here a source or panel that is neither mounted nor exempt fails the two checks
  // above, and none may be left pending.
  it('has no source or panel pending: every one is mounted by a stop or exempt with a reason', () => {
    expect(PENDING_SOURCES).toEqual({})
    expect(PENDING_PANELS).toEqual({})
  })

  it('mounts the Today hub: Today, Launches, News and the Picture of the day', () => {
    expect(mountedSources.has('space-news')).toBe(true)
    expect(mountedSources.has('apod')).toBe(true)
    expect(mountedPanels.has('SpaceNewsPanel')).toBe(true)
    expect(mountedPanels.has('ApodCard')).toBe(true)
  })
})

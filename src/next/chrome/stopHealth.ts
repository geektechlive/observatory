import type { SourceName, SourceState } from '@/lib/health'

/**
 * What the LIVE light judges at each stop (#288, ADR 0018's addendum). ADR 0018 made the header
 * judge the view on screen by that view's own feeds, because no view mounts every headline feed
 * and one site-wide list read SYNCING for ever (#178). The same holds for stops: the light judges
 * the stop the visitor is at, by the feeds that stop always asks for.
 *
 * "Always" means on every tab: an address can land on any tab, and a feed that only one tab
 * mounts would hold the light on SYNCING for a visitor who never opens it. The orrery's own
 * bodies feed is on every list because the scene draws from it. A feed only one tab asks for is
 * therefore not on this list but on `TAB_HEADLINES` below (#308), and is judged while that tab is
 * open. `tests/e2e/stop-headlines.spec.ts` cold-loads each stop at each of its tabs and fails when
 * a listed feed, of the stop or of the tab, is not asked for.
 *
 * Kept in the preview's chunk, not in `health.ts`: the default site's first load does not carry
 * it. `VIEW_HEADLINES` there still serves the classic pages until the flip (#292), which drops it.
 * Plain data with type-only imports, so the e2e can import it (`stopId.ts` maps an object to a stop).
 */
export const HOME_STOP = 'home'

export type StopHeadlineId =
  | typeof HOME_STOP
  | 'earth'
  | 'earth-orbit'
  | 'sun'
  | 'moon'
  | 'mars'
  | 'near-earth'
  | 'beyond'
  | 'object'

export const STOP_HEADLINES: Readonly<Record<StopHeadlineId, readonly SourceName[]>> = {
  home: ['orrery-bodies', 'orrery-neo', 'quakes'],
  earth: ['orrery-bodies', 'quakes', 'iss-tle', 'eonet'],
  'earth-orbit': ['orrery-bodies', 'orrery-sats'],
  sun: ['orrery-bodies', 'solar-wind'],
  moon: ['orrery-bodies'],
  mars: ['orrery-bodies'],
  'near-earth': ['orrery-bodies', 'orrery-neo'],
  beyond: ['orrery-bodies'],
  object: ['orrery-bodies'],
}

/**
 * The feeds the open tab asks for, on top of its stop's (#308). A stop's list above is what every
 * tab asks for, so it cannot hold a tab's own feed: the Moon's `sun-moon` is asked only on Now, and
 * a LIVE light that ignored it read LIVE through the USNO outage of 2026-11-29. The light judges the
 * stop's list plus the open tab's. `[]` is an entry too: a tab whose feeds are all the stop's own,
 * or that fetches only on a visitor's action. Every tab of every stop has an entry
 * (`tests/unit/stop-health.test.ts`), so a new tab cannot skip the question, and
 * `tests/e2e/stop-headlines.spec.ts` fails when a listed feed is not asked for at its tab.
 * Home has none: the Today hub's feeds are one panel's, in `src/next/today/`.
 *
 * A feed can be listed only if its hook reports to `sourceHealth` (`useSourceQuery`, or
 * `useReportedHealth` for a plain query): one nobody reports stays `unknown` and holds the light on
 * SYNCING. `sun-moon` and `mars-weather` now report (#308). These tabs' feeds do not yet, so they
 * are `[]` here and not judged: Earth's Aurora (`aurora`) and Climate (`co2`), the Sun's Now
 * (`solar-activity`), Near Earth's Risk (`sentry`) and Fireballs (`fireball`), and Beyond's
 * Exoplanets (`exoplanets`). Moving one of them to a list takes its hook to the reporter first.
 */
export const TAB_HEADLINES = {
  earth: {
    quakes: [],
    hazards: [],
    aurora: [],
    climate: [],
    tonight: ['sun-moon'],
    dsn: [],
    now: [],
  },
  'earth-orbit': { now: [], satellites: [], launches: ['launches'], altitude: [] },
  sun: { now: [], wind: ['geomag'], forecast: ['solar-regions'], imagery: [] },
  moon: { now: ['sun-moon'], phases: [] },
  mars: { weather: ['mars-weather'], now: [] },
  'near-earth': { now: [], approaches: ['neo'], risk: [], fireballs: [] },
  beyond: { now: [], exoplanets: [] },
  object: { now: [] },
} as const satisfies Record<
  Exclude<StopHeadlineId, typeof HOME_STOP>,
  Record<string, readonly SourceName[]>
>

/**
 * The light for one stop: SYNCING until every one of its feeds, and those of the open tab when
 * given, has reported; LIVE when all pass their contracts; DEGRADED otherwise. Feeds the stop and
 * tab do not list are not judged.
 */
export function deriveStopStatus(
  map: Partial<Record<SourceName, SourceState>>,
  stop: StopHeadlineId,
  tab?: string,
): 'syncing' | 'live' | 'degraded' {
  const own: readonly SourceName[] =
    stop === HOME_STOP || tab === undefined
      ? []
      : ((TAB_HEADLINES[stop] as Readonly<Record<string, readonly SourceName[]>>)[tab] ?? [])
  const states = [...STOP_HEADLINES[stop], ...own].map((name) => map[name] ?? 'unknown')
  if (states.some((s) => s === 'unknown')) return 'syncing'
  if (states.every((s) => s === 'ok')) return 'live'
  return 'degraded'
}

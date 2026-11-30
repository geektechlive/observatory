import type { SourceName, SourceState } from '@/lib/health'

/**
 * What the LIVE light judges at each stop (#288, ADR 0018's addendum). ADR 0018 made the header
 * judge the view on screen by that view's own feeds, because no view mounts every headline feed
 * and one site-wide list read SYNCING for ever (#178). The same holds for stops: the light judges
 * the stop the visitor is at, by the feeds that stop always asks for.
 *
 * "Always" means on every tab: an address can land on any tab, and a feed that only one tab
 * mounts would hold the light on SYNCING for a visitor who never opens it. The orrery's own
 * bodies feed is on every list because the scene draws from it. A tab's own feed is therefore not
 * judged (the Moon's Now tab can say the USNO service is silent under a LIVE light, and Mars's
 * weather feed is not on its list); per-tab lists are the next step if that proves too blunt.
 * `tests/e2e/stop-headlines.spec.ts` cold-loads each stop at each of its tabs and fails when a
 * listed feed is not asked for.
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
 * The light for one stop: SYNCING until every one of its feeds has reported, LIVE when all pass
 * their contracts, DEGRADED otherwise. Feeds the stop does not list are not judged.
 */
export function deriveStopStatus(
  map: Partial<Record<SourceName, SourceState>>,
  stop: StopHeadlineId,
): 'syncing' | 'live' | 'degraded' {
  const states = STOP_HEADLINES[stop].map((name) => map[name] ?? 'unknown')
  if (states.some((s) => s === 'unknown')) return 'syncing'
  if (states.every((s) => s === 'ok')) return 'live'
  return 'degraded'
}

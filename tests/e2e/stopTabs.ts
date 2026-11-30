/**
 * Where each stop is in the address, and the tabs it has, for `stop-headlines.spec.ts` (#288).
 * Plain data, so a unit test (`tests/unit/stop-headlines-tabs.test.ts`) can pin it against the
 * registry: a stop or tab added there fails that test until it is listed here, and so is cold
 * loaded by the e2e.
 */
export interface StopRoute {
  /** The stop's id in the registry (`STOPS`), which is its key in `STOP_HEADLINES`. */
  stop: string
  /** What `#place=` says to arrive there. */
  place: string
  tabs: readonly string[]
}

export const STOP_ROUTES: readonly StopRoute[] = [
  {
    stop: 'earth',
    place: 'earth',
    tabs: ['quakes', 'hazards', 'aurora', 'climate', 'tonight', 'dsn', 'now'],
  },
  {
    stop: 'earth-orbit',
    place: 'earth-orbit',
    tabs: ['now', 'satellites', 'launches', 'altitude'],
  },
  { stop: 'sun', place: 'sun', tabs: ['now', 'wind', 'forecast', 'imagery'] },
  { stop: 'moon', place: 'moon', tabs: ['now', 'phases'] },
  { stop: 'mars', place: 'mars', tabs: ['weather', 'now'] },
  { stop: 'near-earth', place: 'near-earth', tabs: ['now', 'approaches', 'risk', 'fireballs'] },
  { stop: 'beyond', place: 'beyond', tabs: ['now', 'exoplanets'] },
  { stop: 'object', place: 'jupiter', tabs: ['now'] },
]

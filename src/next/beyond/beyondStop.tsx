import { BEYOND_KEYS } from '../destination/placeKeys'
import type { StopDef, TabDef } from '../destination/registry'
import { lazyTab } from '../lazyTab'

const Exoplanets = lazyTab(() =>
  import('./tabs/ExoplanetsTab').then((m) => ({ default: m.ExoplanetsTab })),
)

/**
 * The Beyond stop (#286, ADR 0040): the heliopause and past it. The heliopause is a ring the orrery
 * draws, not an object, so the stop is claimed by the deep-space craft (Voyager 1 and 2, New
 * Horizons), and a pick arrives at the heliosphere frame, out to 200 au, where the ring and the
 * craft are (`arrivals.ts`). Now is the Inspector's card, Voyager's facts for a Voyager; then the
 * exoplanets. `now` is the registry's own Now tab, passed in so its feeds stay declared once.
 */
export function beyondStop(now: TabDef): StopDef {
  return {
    id: 'beyond',
    label: 'Beyond',
    matches: (key) => BEYOND_KEYS.includes(key),
    headingIsStop: true,
    tabs: [
      now,
      {
        id: 'exoplanets',
        label: 'Exoplanets',
        Content: Exoplanets,
        mounts: { sources: ['exoplanets'], panels: ['ExoplanetPanel'] },
      },
    ],
  }
}

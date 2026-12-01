import { isNearEarthKey } from '../destination/placeKeys'
import type { StopDef, TabDef } from '../destination/registry'
import { lazyTab } from '../lazyTab'

const Approaches = lazyTab(() =>
  import('./tabs/ApproachesTab').then((m) => ({ default: m.ApproachesTab })),
)
const Risk = lazyTab(() => import('./tabs/RiskTab').then((m) => ({ default: m.RiskTab })))
const Fireballs = lazyTab(() =>
  import('./tabs/FireballsTab').then((m) => ({ default: m.FireballsTab })),
)

/**
 * The Near Earth stop (#286, ADR 0040): the Earth-Moon frame and what moves through it. Now is the
 * Inspector's card for the chosen object (L1, an L1 craft, a close approach), then the week's close
 * approaches, impact risk (Sentry) and fireballs, each with Expand. Choosing L1, a close approach or
 * an L1 craft already opens the Earth-Moon frame and aims into it, so no arrival setting is needed
 * (`arrivals.ts`). `now` is the registry's own Now tab, passed in so its feeds stay declared once.
 */
export function nearEarthStop(now: TabDef): StopDef {
  return {
    id: 'near-earth',
    label: 'Near Earth',
    matches: isNearEarthKey,
    headingIsStop: true,
    tabs: [
      now,
      {
        id: 'approaches',
        label: 'Close approaches',
        Content: Approaches,
        mounts: {
          // AsteroidTable (NeoWs, a week); the orrery's own list of CAD approaches (orrery-neo).
          sources: ['neo', 'orrery-neo'],
          panels: ['AsteroidTable'],
        },
      },
      {
        id: 'risk',
        label: 'Impact risk',
        Content: Risk,
        mounts: { sources: ['sentry'], panels: ['SentryPanel'] },
      },
      {
        id: 'fireballs',
        label: 'Fireballs',
        Content: Fireballs,
        mounts: { sources: ['fireball'], panels: ['FireballList'] },
      },
    ],
  }
}

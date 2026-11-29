import { type ComponentType, lazy, Suspense } from 'react'

import type { StopDef, TabDef } from '../destination/registry'
import styles from './earth.module.css'

/**
 * A tab whose code loads when it is first shown, so the preview's first chunk holds none of the
 * panels (and the classic site's chunks are not reshuffled around them).
 */
function lazyTab(load: () => Promise<{ default: ComponentType }>): TabDef['Content'] {
  const Tab = lazy(load)
  return function LazyTab() {
    return (
      <Suspense fallback={<p className={styles.loading ?? ''}>Loading…</p>}>
        <Tab />
      </Suspense>
    )
  }
}

const Quakes = lazyTab(() => import('./tabs/QuakesTab').then((m) => ({ default: m.QuakesTab })))
const Hazards = lazyTab(() => import('./tabs/HazardsTab').then((m) => ({ default: m.HazardsTab })))
const Aurora = lazyTab(() => import('./tabs/AuroraTab').then((m) => ({ default: m.AuroraTab })))
const Climate = lazyTab(() => import('./tabs/ClimateTab').then((m) => ({ default: m.ClimateTab })))
const Tonight = lazyTab(() => import('./tabs/TonightTab').then((m) => ({ default: m.TonightTab })))
const Dsn = lazyTab(() => import('./tabs/DsnTab').then((m) => ({ default: m.DsnTab })))

/**
 * The Earth stop (#283, ADR 0040): six tabs of Earth's own data, each with Expand, then "Now",
 * the Inspector's card of live numbers for the planet, so nothing it showed is lost. `now` is the
 * registry's own Now tab, passed in so this file does not import the registry's values.
 *
 * Each tab declares what it presents (`mounts`), and `destination-coverage.test.ts` checks the
 * declaration against every source and panel. A declaration is not proof; each line below names
 * the component that renders it.
 */
export function earthStop(now: TabDef): StopDef {
  return {
    id: 'earth',
    label: 'Earth',
    matches: (key) => key === 'Earth',
    tabs: [
      {
        id: 'quakes',
        label: 'Quakes',
        Content: Quakes,
        mounts: {
          // SeismicPanel (quakes, aftershocks); WorldMap in Expand.
          sources: ['quakes', 'aftershocks'],
          panels: ['SeismicPanel', 'WorldMap'],
        },
      },
      {
        id: 'hazards',
        label: 'Hazards and weather',
        Content: Hazards,
        mounts: {
          // NwsAlertsPanel (nws); HazardFeeds (eonet, gdacs, fires); the Expand map (nws,
          // fires, buoys, air-quality, aircraft and its layers).
          sources: ['nws', 'eonet', 'gdacs', 'fires', 'buoys', 'air-quality', 'aircraft'],
          panels: ['NwsAlertsPanel', 'WorldMap'],
        },
      },
      {
        id: 'aurora',
        label: 'Aurora and Kp',
        Content: Aurora,
        mounts: {
          // The aurora feed: GeomagKpPanel's reach rows, AuroraDetail, and the aurora drawn on Earth.
          // The Kp it also shows is `solar-wind`, which the Sun stop (#285) presents in full.
          sources: ['aurora'],
          panels: ['GeomagKpPanel'],
        },
      },
      {
        id: 'climate',
        label: 'Climate',
        Content: Climate,
        mounts: {
          sources: ['co2', 'epic'],
          panels: ['Co2Panel', 'EpicPanel', 'SubsolarPlate'],
        },
      },
      {
        id: 'tonight',
        label: "Tonight's sky",
        Content: Tonight,
        mounts: {
          // TonightPanel's cloud cover is `weather`; CometsTonight lives inside TonightPanel.
          sources: ['planets', 'sun-moon', 'comets-tonight', 'weather'],
          panels: [
            'PlanetsPanel',
            'SunMoonPanel',
            'TonightPanel',
            'CometsTonight',
            'SkyViewPanel',
            'SkyStage',
          ],
        },
      },
      {
        id: 'dsn',
        label: 'Deep Space Network',
        Content: Dsn,
        mounts: { sources: [], panels: ['DsnPanel'] },
      },
      now,
    ],
  }
}

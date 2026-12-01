import { Suspense } from 'react'

import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import { useExpanded } from '../../destination/destinationStore'
import styles from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'
import {
  SolarCyclePanel,
  SolarRegionsPanel,
  SpaceWeatherStrip,
  SwpcAlertsPanel,
} from '../restPanels'

/**
 * Forecast (#285): SWPC's flare odds and every numbered region with its spot class and C, M, X
 * and proton odds (the table scrolls sideways in its own box), SWPC's alerts, the solar cycle and
 * DONKI's recent events. Expand lists every alert and every DONKI event, where the tab shows six
 * and four.
 */
export function ForecastTab() {
  const expanded = useExpanded('Sun')
  const loading = <p className={styles.loading ?? ''}>Loading…</p>
  return (
    <div className={styles.tab ?? ''}>
      <ErrorBoundary label="Active Regions">
        <Suspense fallback={loading}>
          <Plate calm>
            <SolarRegionsPanel extended />
          </Plate>
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary label="SWPC Alerts">
        <Suspense fallback={loading}>
          <Plate calm>
            <SwpcAlertsPanel all={expanded} />
          </Plate>
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary label="Solar Cycle 25">
        <Suspense fallback={loading}>
          <Plate calm>
            <SolarCyclePanel />
          </Plate>
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary label="Space Weather">
        <Suspense fallback={loading}>
          <Plate calm>
            <SpaceWeatherStrip all={expanded} />
          </Plate>
        </Suspense>
      </ErrorBoundary>
      <p className={styles.source ?? ''}>
        Sources: NOAA SWPC (flare odds, regions, alerts, solar cycle), NASA DONKI (events).
      </p>
    </div>
  )
}

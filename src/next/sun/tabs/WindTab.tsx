import { Suspense } from 'react'

import { GeomagPanel } from '@/components/panels/GeomagPanel'
import { SolarWindPanel } from '@/components/panels/SolarWindPanel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import { useExpanded } from '../../destination/destinationStore'
import styles from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'
import { RecentKp } from '../../shared/RecentKp'
import { CmePanel } from '../restPanels'

/**
 * Wind and storms (#285): the solar wind at L1 with the Kp index it drives, the geomagnetic
 * response (Dst and Bz), and the WSA-ENLIL model's word on any Earth-directed CME. Expand adds
 * the recent Kp readings, the same table the Earth stop's Aurora tab shows.
 */
export function WindTab() {
  const expanded = useExpanded('Sun')
  return (
    <div className={styles.tab ?? ''}>
      <ErrorBoundary label="Solar Wind">
        <Plate calm>
          <SolarWindPanel />
        </Plate>
      </ErrorBoundary>
      <ErrorBoundary label="Geomagnetic">
        <Plate calm>
          <GeomagPanel />
        </Plate>
      </ErrorBoundary>
      <ErrorBoundary label="CME Watch">
        <Suspense fallback={<p className={styles.loading ?? ''}>Loading…</p>}>
          <Plate calm>
            <CmePanel />
          </Plate>
        </Suspense>
      </ErrorBoundary>
      {expanded && <RecentKp />}
      <p className={styles.source ?? ''}>
        Sources: NOAA SWPC (solar wind, Kp, Dst), NOAA WSA-ENLIL model (CME).
      </p>
    </div>
  )
}

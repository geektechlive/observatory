import { GeomagKpPanel } from '@/components/panels/GeomagKpPanel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import { useExpanded } from '../../destination/destinationStore'
import { AuroraDetail } from '../AuroraDetail'
import styles from '../earth.module.css'
import { Plate } from '../Plate'

/**
 * Aurora and Kp (#283): the Kp index, the aurora's reach and the sparkline, with the aurora and
 * its reach lines drawn on Earth while this tab is open. Expand adds the forecast times, the
 * reach table and the recent Kp readings.
 */
export function AuroraTab() {
  const expanded = useExpanded('Earth')
  return (
    <div className={styles.tab ?? ''}>
      <p className={styles.sentence ?? ''}>
        NOAA&apos;s aurora forecast is drawn on Earth, with amber lines for how far from the poles
        it reaches.
      </p>
      <ErrorBoundary label="Geomagnetic">
        <Plate calm>
          <GeomagKpPanel />
        </Plate>
      </ErrorBoundary>
      {expanded && (
        <ErrorBoundary label="Aurora forecast">
          <AuroraDetail />
        </ErrorBoundary>
      )}
      <p className={styles.source ?? ''}>Sources: NOAA SWPC (Kp, OVATION aurora).</p>
    </div>
  )
}

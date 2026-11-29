import { DsnPanel } from '@/components/panels/DsnPanel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import styles from '../earth.module.css'
import { Plate } from '../Plate'

/**
 * Deep Space Network (#283): who the network's three ground stations (Goldstone, Madrid and
 * Canberra) are talking to now, on which bands, and the radio's light time one way.
 */
export function DsnTab() {
  return (
    <div className={styles.tab ?? ''}>
      <p className={styles.sentence ?? ''}>
        Who the three Deep Space Network stations, Goldstone, Madrid and Canberra, are talking to
        now.
      </p>
      <ErrorBoundary label="Deep Space Network">
        <Plate>
          <DsnPanel />
        </Plate>
      </ErrorBoundary>
      <p className={styles.source ?? ''}>Source: NASA DSN Now (eyes.nasa.gov).</p>
    </div>
  )
}

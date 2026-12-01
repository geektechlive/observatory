import { Suspense } from 'react'

import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import styles from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'
import { SunImageryPanel } from '../restPanels'
import own from '../sun.module.css'

/**
 * Imagery (#285): the HMI magnetogram and the two LASCO coronagraphs, SOHO's C2 and C3. The images
 * come straight from NASA's servers (the CSP allows them), never through a Function. Expand
 * widens the drawer, and the image with it.
 */
export function ImageryTab() {
  return (
    <div className={styles.tab ?? ''}>
      <ErrorBoundary label="Solar Imagery">
        <Suspense fallback={<p className={styles.loading ?? ''}>Loading…</p>}>
          <div className={own.imagery ?? ''}>
            <Plate calm>
              <SunImageryPanel />
            </Plate>
          </div>
        </Suspense>
      </ErrorBoundary>
      <p className={styles.source ?? ''}>
        Sources: NASA/SDO and the AIA, EVE and HMI science teams; SOHO LASCO, a project of
        international cooperation between ESA and NASA.
      </p>
    </div>
  )
}

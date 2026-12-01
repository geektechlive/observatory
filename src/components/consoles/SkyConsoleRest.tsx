// Below the lens row, so it loads in its own chunk after first paint (#75).
import { ApodCard } from '@/components/panels/ApodCard'
import { AsteroidTable } from '@/components/panels/AsteroidTable'
import { ExoplanetPanel } from '@/components/panels/ExoplanetPanel'
import { FireballList } from '@/components/panels/FireballList'
import { SkyViewPanel } from '@/components/panels/SkyViewPanel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import styles from './console.module.css'

// The Earth stop's Tonight's sky tab (#283) takes the sky view from this chunk, so the classic
// console and the preview share one file and the classic console loads no other.
export { SkyViewPanel }
// The Near Earth and Beyond stops' tabs (#286) take these from this chunk too: they are used by no
// other chunk, so importing them from their own files would split them into a new one.
export { AsteroidTable, ExoplanetPanel, FireballList }
// The Today hub's Picture of the day tab (#287), likewise.
export { ApodCard }

export function SkyConsoleRest() {
  return (
    <>
      {/* Shows only for a #sky?target= link (a Tonight row, the orrery's inspector). */}
      <ErrorBoundary label="Sky view">
        <SkyViewPanel className={styles.wide ?? ''} />
      </ErrorBoundary>
      <div className={styles.wide ?? ''}>
        <ErrorBoundary label="APOD">
          <ApodCard />
        </ErrorBoundary>
      </div>
      <div className={styles.wide ?? ''}>
        <ErrorBoundary label="Close Approaches">
          <AsteroidTable />
        </ErrorBoundary>
      </div>
      <ErrorBoundary label="Fireballs">
        <FireballList />
      </ErrorBoundary>
      <ErrorBoundary label="Exoplanets">
        <ExoplanetPanel />
      </ErrorBoundary>
    </>
  )
}

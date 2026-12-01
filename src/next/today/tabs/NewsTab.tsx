import { lazy, Suspense, useContext } from 'react'

import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import styles from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'
import { TodayContext } from '../todayContext'

// From the classic Orbit console's own lazy chunk, which re-exports the panel (as LaunchesTab does).
const SpaceNewsPanel = lazy(() =>
  import('@/components/consoles/OrbitConsoleRest').then((m) => ({ default: m.SpaceNewsPanel })),
)

/**
 * News (#287): the console's Mission Intel list of space news, as the classic site shows it. The
 * links open the publisher in a new tab; the panel checks each address is https.
 */
export function NewsTab() {
  // The console lists seven of the eight the Function sends; Expand lists all (#309).
  const { expanded } = useContext(TodayContext)
  return (
    <div className={styles.tab ?? ''}>
      <ErrorBoundary label="News">
        <Suspense fallback={<p className={styles.loading ?? ''}>Loading news…</p>}>
          <Plate calm>
            <SpaceNewsPanel all={expanded} />
          </Plate>
        </Suspense>
      </ErrorBoundary>
    </div>
  )
}

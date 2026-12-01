import { lazy, Suspense } from 'react'

import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import styles from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'

// From the classic Sky console's own lazy chunk, which re-exports the card (as LaunchesTab does).
const ApodCard = lazy(() =>
  import('@/components/consoles/SkyConsoleRest').then((m) => ({ default: m.ApodCard })),
)

/**
 * Picture of the day (#287): NASA's APOD, with the card's own title, explanation, credit and
 * copyright line, and its video and image handling (a video is a link, an image opens the
 * lightbox). The card is the classic one, unchanged, so none of that is re-implemented.
 */
export function PictureTab() {
  return (
    <div className={styles.tab ?? ''}>
      <ErrorBoundary label="Picture of the day">
        <Suspense fallback={<p className={styles.loading ?? ''}>Loading…</p>}>
          <Plate calm>
            <ApodCard />
          </Plate>
        </Suspense>
      </ErrorBoundary>
    </div>
  )
}

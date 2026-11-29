import { lazy, Suspense } from 'react'

import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { useLaunches } from '@/hooks/useLaunches'

import styles from '../earth/earth.module.css'
import { Lead } from '../earth/Lead'
import { Plate } from '../earth/Plate'

// From the classic Orbit console's own lazy chunk, which re-exports the panel: the preview and
// the console share one file, and the console loads no other because of the preview.
const LaunchPanel = lazy(() =>
  import('@/components/consoles/OrbitConsoleRest').then((m) => ({ default: m.LaunchPanel })),
)

/**
 * Launches (#284): the upcoming rocket launches from RocketLaunch.live, with the console's panel
 * (countdown, window, pad, weather) under a lead.
 *
 * One tab for two places: the Earth orbit stop mounts it now and the Today hub (#287) mounts it
 * too, so it takes no props and knows nothing about the stop it sits in. Mount it by adding a tab
 * that points at `LaunchesTab`; nothing here changes.
 */
export function LaunchesTab() {
  const { data } = useLaunches()
  const next = data?.result[0]
  return (
    <div className={styles.tab ?? ''}>
      {data && data.result.length > 0 && (
        <Lead numbers={[{ value: String(data.result.length), label: 'upcoming launches' }]}>
          {next
            ? `Next: ${next.name}${next.provider ? `, ${next.provider.name}` : ''}.`
            : undefined}
        </Lead>
      )}
      <ErrorBoundary label="Launches">
        <Suspense fallback={<p className={styles.loading ?? ''}>Loading…</p>}>
          <Plate>
            <LaunchPanel />
          </Plate>
        </Suspense>
      </ErrorBoundary>
    </div>
  )
}

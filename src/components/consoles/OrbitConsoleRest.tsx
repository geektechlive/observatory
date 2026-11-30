// Below the lens row, so it loads in its own chunk after first paint (#75).
import { LaunchPanel } from '@/components/panels/LaunchPanel'
import { SpaceNewsPanel } from '@/components/panels/SpaceNewsPanel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import styles from './console.module.css'

// The Launches tab (#284, and the Today hub's, #287) and the hub's News tab take their panels from
// this chunk, so the classic console and the preview share one file and the classic console loads
// no other.
export { LaunchPanel, SpaceNewsPanel }

export function OrbitConsoleRest() {
  return (
    <>
      <div className={styles.wide ?? ''}>
        <ErrorBoundary label="Launches">
          <LaunchPanel />
        </ErrorBoundary>
      </div>
      <div className={styles.wide ?? ''}>
        <ErrorBoundary label="Mission Intel">
          <SpaceNewsPanel />
        </ErrorBoundary>
      </div>
    </>
  )
}

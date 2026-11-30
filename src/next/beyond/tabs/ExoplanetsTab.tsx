import { ExoplanetPanel } from '@/components/consoles/SkyConsoleRest'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import earth from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'
import near from '../../near/near.module.css'

/**
 * Exoplanets (#286): how many worlds beyond the Sun's have been confirmed, from the NASA Exoplanet
 * Archive. The console draws the count in cyan, which is for spacecraft and telemetry; here it is
 * the ink scale (`near.exoplanets` redefines the colour the panel reads).
 */
export function ExoplanetsTab() {
  return (
    <div className={earth.tab ?? ''}>
      <div className={near.exoplanets ?? ''}>
        <ErrorBoundary label="Exoplanets">
          <Plate>
            <ExoplanetPanel />
          </Plate>
        </ErrorBoundary>
      </div>
      <p className={earth.source ?? ''}>
        Source: NASA Exoplanet Archive: planets confirmed around other stars.
      </p>
    </div>
  )
}

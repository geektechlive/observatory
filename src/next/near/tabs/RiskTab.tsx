import { SentryPanel } from '@/components/panels/SentryPanel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import { useAnyExpanded } from '../../destination/destinationStore'
import earth from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'
import { SentryAll } from '../SentryAll'

/**
 * Impact risk (#286): JPL Sentry's objects with a chance of hitting Earth, by Palermo scale. The
 * console's panel lists the top eight; Expand lists every object the site carries.
 */
export function RiskTab() {
  const expanded = useAnyExpanded()
  return (
    <div className={earth.tab ?? ''}>
      <ErrorBoundary label="Sentry">
        {expanded ? (
          <SentryAll />
        ) : (
          <Plate calm>
            <SentryPanel />
          </Plate>
        )}
      </ErrorBoundary>
      <p className={earth.source ?? ''}>
        Source: NASA/JPL Sentry. The Palermo scale compares an impact’s risk with the background
        risk: below 0 is below it.
      </p>
    </div>
  )
}

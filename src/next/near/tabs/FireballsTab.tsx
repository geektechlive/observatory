import { FireballList } from '@/components/consoles/SkyConsoleRest'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import { useAnyExpanded } from '../../destination/destinationStore'
import earth from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'

/**
 * Fireballs (#286): the bright meteors US government sensors have seen, newest first. The console
 * lists eight; Expand lists the thirty the feed carries. Times are read as the UTC they are (the
 * feed names no zone). They are also on Earth, on its Hazards and weather tab.
 */
export function FireballsTab() {
  const expanded = useAnyExpanded()
  return (
    <div className={earth.tab ?? ''}>
      <ErrorBoundary label="Fireballs">
        <Plate calm>
          <FireballList all={expanded} />
        </Plate>
      </ErrorBoundary>
      <p className={earth.source ?? ''}>
        Source: NASA/JPL CNEOS fireball reports. Energy is the impact energy in kilotons of TNT.
        Fireballs are drawn on Earth’s Hazards and weather tab.
      </p>
    </div>
  )
}

import { AsteroidTable } from '@/components/consoles/SkyConsoleRest'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import { useAnyExpanded } from '../../destination/destinationStore'
import earth from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'
import { ApproachList } from '../ApproachList'
import near from '../near.module.css'

/**
 * Close approaches (#286): the week's NeoWs table (the console's twelve, every row in Expand), and
 * the orrery's own list beneath it, JPL CAD placed by Horizons, where a row flies to the object.
 * The page hands the second list over, so choosing a row works only while a Near Earth object is
 * open, which it is whenever this tab is.
 */
export function ApproachesTab() {
  const expanded = useAnyExpanded()
  return (
    <div className={earth.tab ?? ''}>
      <ErrorBoundary label="Close Approaches">
        <div className={near.approaches ?? ''} data-all={expanded ? '' : undefined}>
          <Plate calm>
            <AsteroidTable all={expanded} />
          </Plate>
        </div>
      </ErrorBoundary>
      <ApproachList all={expanded} />
      <p className={earth.source ?? ''}>
        Sources: NASA NeoWs (the week’s table), JPL Close Approach Data and Horizons (the orrery’s
        list).
      </p>
    </div>
  )
}

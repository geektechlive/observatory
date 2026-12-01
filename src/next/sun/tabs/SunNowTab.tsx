import { SolarActivityPanel } from '@/components/panels/SolarActivityPanel'
import { SunStage } from '@/components/stage/SunStage'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import { useExpanded } from '../../destination/destinationStore'
import type { TabContentProps } from '../../destination/registry'
import styles from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'
import own from '../sun.module.css'
import { SunLead } from '../SunLead'

/** The stage's width in Expand: its disc is the same share of it at any size (`SunStage`'s DISC_SHARE). */
const STAGE_EXPANDED_PX = 640

/**
 * Now (#285, #350): the flare class and flux in numbers, the NOAA scales (observed now, then the
 * forecast chances), and last the Inspector's card for the Sun, so nothing it showed is lost. The
 * Sun's own disc from SDO in five wavelengths with SWPC's numbered regions on it and the GOES class
 * beside it is in Expand only: the orrery already draws the Sun behind the short panel, and a
 * second disc under it said the same thing twice.
 */
export function SunNowTab({ children }: TabContentProps) {
  const expanded = useExpanded('Sun')
  return (
    <div className={styles.tab ?? ''}>
      <SunLead />
      {expanded && (
        <div className={`${own.stage ?? ''} ${styles.calm ?? ''}`}>
          <ErrorBoundary label="Sun">
            <SunStage size={STAGE_EXPANDED_PX} expanded />
          </ErrorBoundary>
        </div>
      )}
      <ErrorBoundary label="Solar Activity">
        <Plate calm>
          <SolarActivityPanel />
        </Plate>
      </ErrorBoundary>
      {children}
      <p className={styles.source ?? ''}>
        Sources: NASA SDO (AIA and HMI imagery), NOAA SWPC and GOES (X-ray flux, scales, active
        regions).
      </p>
    </div>
  )
}

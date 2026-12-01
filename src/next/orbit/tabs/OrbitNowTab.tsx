import { IssPlate } from '@/components/lens/IssPlate'
import { PeopleInSpacePanel } from '@/components/panels/PeopleInSpacePanel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { useIss } from '@/hooks/useIss'

import { MinorNowLazy } from '../../destination/minor/lazyMinorNow'
import type { TabContentProps } from '../../destination/registry'
import styles from '../../earth/earth.module.css'
import { Plate } from '../../earth/Plate'
import { CrewAgencies } from '../CrewAgencies'
import { ISS_PLACE } from '../orbitPlace'

/** The ISS's height, speed and ground point, as the console's plate shows them, without a globe. */
function IssNow() {
  const { position, intervalMs } = useIss(true)
  return (
    <ErrorBoundary label="ISS">
      <Plate label="ISS height and speed">
        <IssPlate
          lat={position?.lat}
          lon={position?.lon}
          altKm={position?.alt}
          velKmH={position?.vel}
          intervalMs={intervalMs}
        />
      </Plate>
    </ErrorBoundary>
  )
}

/**
 * Now (#284). For the ISS: its plate and who is aboard (the console's panel, then how many are
 * from each agency), then the minor-object card (#359) with the Inspector's card behind its
 * disclosure; the card leaves out the height the plate shows (#363). For any other satellite:
 * that card, which is all there is to say about it live. The Satellites tab lists the rest and
 * the Altitude tab charts Hubble and Tiangong too.
 */
export function OrbitNowTab({ children, objectKey }: TabContentProps) {
  const isIss = objectKey === ISS_PLACE
  return (
    <div className={styles.tab ?? ''}>
      {isIss && (
        <>
          <IssNow />
          <ErrorBoundary label="Humans in Orbit">
            <Plate>
              <PeopleInSpacePanel />
            </Plate>
          </ErrorBoundary>
          <CrewAgencies />
        </>
      )}
      {/* The Inspector's card, in look A with the whole card behind "Details and sources" (#359). */}
      <MinorNowLazy objectKey={objectKey}>{children}</MinorNowLazy>
      {isIss && (
        <p className={styles.source ?? ''}>
          Sources: CelesTrak (the ISS&apos;s elements) and the community crew roster
          (corquaid/international-space-station-APIs).
        </p>
      )}
    </div>
  )
}

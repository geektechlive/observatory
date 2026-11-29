import { Suspense } from 'react'

import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { useSpaceTrack } from '@/hooks/useSpaceTrack'

import styles from '../../earth/earth.module.css'
import { Lead } from '../../earth/Lead'
import { useSatPanel } from '../satPanelStore'
import { SatReentries } from '../SatReentries'
import { TrackedSatellites } from '../TrackedSatellites'
import { useOrbitExpanded } from '../useOrbitExpanded'

const count = (n: number) => n.toLocaleString('en-US')

/**
 * Satellites (#284): Space-Track's Box Score (what is in orbit now), the week's re-entries, Hubble
 * and Tiangong's positions, and the satellite browser the Earth orbit controls carry. The
 * browser reads the page's own switches through the store the address fills (`satPanelStore`),
 * so a switch here is the one in the controls. Expand lists every re-entry and the last 30 days.
 */
export function SatellitesTab() {
  const expanded = useOrbitExpanded()
  const { data } = useSpaceTrack()
  const panel = useSatPanel((s) => s.value)
  const box = data?.boxscore?.inOrbit
  return (
    <div className={styles.tab ?? ''}>
      {box && (
        <Lead
          numbers={[
            { value: count(box.payload), label: 'satellites' },
            { value: count(box.debris), label: 'debris' },
            { value: count(box.rocketBody), label: 'rocket bodies' },
          ]}
        >
          Everything Space-Track.org counts in orbit now, {count(box.total)} objects with the ones
          not yet sorted.
        </Lead>
      )}
      <ErrorBoundary label="Re-entries">
        <SatReentries all={expanded} />
      </ErrorBoundary>
      <ErrorBoundary label="Tracked satellites">
        <TrackedSatellites />
      </ErrorBoundary>
      <section className={styles.section ?? ''} aria-label="Satellite browser">
        <h3 className={styles.sectionHead ?? ''}>Browse satellites</h3>
        {panel ? (
          <ErrorBoundary label="Satellite browser">
            <Suspense fallback={<p className={styles.loading ?? ''}>Loading the browser…</p>}>
              <panel.Browser
                {...panel.browse}
                toggles={panel.toggles}
                onToggles={panel.onToggles}
              />
            </Suspense>
          </ErrorBoundary>
        ) : (
          <p className={styles.loading ?? ''}>The browser opens once the orrery is ready.</p>
        )}
      </section>
      <p className={styles.source ?? ''}>
        Sources: Space-Track.org (the Box Score, SATCAT and re-entry predictions), CelesTrak (the
        satellites&apos; elements).
      </p>
    </div>
  )
}

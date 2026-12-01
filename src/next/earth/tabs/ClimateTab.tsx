import { lazy, Suspense, useEffect, useRef } from 'react'

import { SubsolarPlate, type SubsolarPlateHandle } from '@/components/lens/SubsolarPlate'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import styles from '../earth.module.css'
import { onEarthFacing } from '../earthFacing'
import { Plate } from '../Plate'

// From the classic Earth console's own lazy chunk, which re-exports them: the preview and the
// console share one file, and the console loads no other because of the preview.
const load = () => import('@/components/consoles/EarthConsoleRest')
const Co2Panel = lazy(() => load().then((m) => ({ default: m.Co2Panel })))
const EpicPanel = lazy(() => load().then((m) => ({ default: () => <m.EpicPanel fullCaption /> })))

/**
 * Climate (#283): atmospheric CO2 and the EPIC camera's latest picture of Earth with NASA's whole
 * caption (the console cuts it at 120 characters), and where the Sun is overhead, with the
 * longitude Earth is showing on the stage now.
 */
export function ClimateTab() {
  const plate = useRef<SubsolarPlateHandle>(null)
  useEffect(
    () =>
      onEarthFacing((lon) => {
        plate.current?.setFacing(lon)
      }),
    [],
  )
  const loading = <p className={styles.loading ?? ''}>Loading…</p>
  return (
    <div className={styles.tab ?? ''}>
      <ErrorBoundary label="Atmospheric CO₂">
        <Suspense fallback={loading}>
          <Plate calm>
            <Co2Panel />
          </Plate>
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary label="EPIC">
        <Suspense fallback={loading}>
          <Plate calm>
            <EpicPanel />
          </Plate>
        </Suspense>
      </ErrorBoundary>
      <ErrorBoundary label="Sub-solar point">
        <SubsolarPlate ref={plate} />
      </ErrorBoundary>
      <p className={styles.source ?? ''}>
        Sources: NOAA Global Monitoring Laboratory, NASA EPIC (DSCOVR).
      </p>
    </div>
  )
}

import { lazy, Suspense } from 'react'

import { PlanetsPanel } from '@/components/panels/PlanetsPanel'
import { SunMoonPanel } from '@/components/panels/SunMoonPanel'
import { SkyStage } from '@/components/stage/SkyStage'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { useCometsTonight } from '@/hooks/useCometsTonight'
import { SkyAddressContext } from '@/lib/sky/skyLink'

import styles from '../earth.module.css'
import { HOME_SKY_ADDRESS } from '../homeSkyAddress'
import { Plate } from '../Plate'
import { SunTimesExtra } from '../SunTimesExtra'

// Lazy in the Sky console too (#78): the sky maths loads when someone opens Tonight.
const TonightPanel = lazy(() =>
  import('@/components/panels/TonightPanel').then((m) => ({ default: m.TonightPanel })),
)
// From the Sky console's own lazy chunk, which re-exports it: the preview and the console share
// one file, and the console loads no other because of the preview.
const SkyViewPanel = lazy(() =>
  import('@/components/consoles/SkyConsoleRest').then((m) => ({ default: m.SkyViewPanel })),
)

/**
 * How much the week's Tonight data holds, once the Tonight panel below has fetched it. This
 * fetches nothing itself (`enabled: false` reads the shared query's cache); the panel asks for
 * it after the visitor shares a location. It also keeps the hook's chunk shared with the Tonight
 * panel and the sky view, as the Sky console loads it, so the console fetches no extra file.
 */
function WeekCount() {
  const { data } = useCometsTonight({ enabled: false })
  if (!data) return null
  return (
    <p className={styles.sentence ?? ''}>
      This week&apos;s data covers {data.comets.length} comets and {data.asteroids.length} bright
      asteroids. The list below shows which are up tonight, where you are.
    </p>
  )
}

/**
 * Tonight's sky (#283): what to look for from where the visitor is. The planets, the Sun and
 * Moon (with the Sun's transit and the end of civil twilight), tonight's passes and comets, the
 * celestial chart, and the sky view of one object. The sky view's state is the address
 * (ADR 0033): here it is `sky` and `skyat` in the home hash, through `HOME_SKY_ADDRESS`.
 */
export function TonightTab() {
  const loading = <p className={styles.loading ?? ''}>Loading tonight&apos;s sky…</p>
  return (
    <SkyAddressContext.Provider value={HOME_SKY_ADDRESS}>
      <div className={styles.tab ?? ''}>
        <ErrorBoundary label="Sky view">
          <Suspense fallback={null}>
            <Plate calm>
              <SkyViewPanel />
            </Plate>
          </Suspense>
        </ErrorBoundary>
        <ErrorBoundary label="Planets Tonight">
          <Plate calm>
            <PlanetsPanel />
          </Plate>
        </ErrorBoundary>
        <ErrorBoundary label="Sun & Moon">
          <Plate calm>
            <SunMoonPanel />
          </Plate>
          <SunTimesExtra />
        </ErrorBoundary>
        <ErrorBoundary label="Tonight">
          <WeekCount />
          <Suspense fallback={loading}>
            <Plate calm>
              <TonightPanel />
            </Plate>
          </Suspense>
        </ErrorBoundary>
        <ErrorBoundary label="Sky chart">
          <SkyStage />
        </ErrorBoundary>
      </div>
    </SkyAddressContext.Provider>
  )
}

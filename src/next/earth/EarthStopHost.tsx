import { lazy, Suspense, useEffect } from 'react'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'

import { earthArrivalPx } from './earthArrival'
import { EarthBoundary } from './EarthBoundary'

// Its own chunk, fetched when the visitor flies to Earth (ADR 0040, option B).
const EarthMarkers = lazy(() => import('./EarthMarkers').then((m) => ({ default: m.EarthMarkers })))

interface EarthStopHostProps {
  renderer: OrreryRenderer | null
  /** The chosen object's scene key, or null. */
  selected: string | null
  /** The Earth stop's open tab (null is its first). */
  tab: string | null
}

/**
 * What the preview adds to the orrery for the Earth stop (#283). Renders nothing until Earth is
 * chosen. Two things:
 *
 * - While the renderer is up, arriving at Earth frames it at the stop's size rather than the
 *   Earth-Moon view. Set before the flight begins, because the flight's distance is worked out at
 *   the pick. Reset when the preview goes, so the classic orrery is as it was.
 * - From the pick until the visitor leaves Earth, the marker layer and its focusable list.
 */
export function EarthStopHost({ renderer, selected, tab }: EarthStopHostProps) {
  useEffect(() => {
    if (!renderer) return
    const apply = () => {
      // The Sun arrives at the same size as Earth (#285): the journey is a flight in to either.
      renderer.setEarthArrivalPx(earthArrivalPx(window.innerWidth))
      renderer.setSunArrivalPx(earthArrivalPx(window.innerWidth))
    }
    apply()
    window.addEventListener('resize', apply)
    return () => {
      window.removeEventListener('resize', apply)
      renderer.setEarthArrivalPx(0)
      renderer.setSunArrivalPx(0)
    }
  }, [renderer])

  if (!renderer || selected !== 'Earth') return null
  return (
    <EarthBoundary>
      <Suspense fallback={null}>
        <EarthMarkers renderer={renderer} tab={tab ?? 'quakes'} />
      </Suspense>
    </EarthBoundary>
  )
}

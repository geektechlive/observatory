import { lazy, Suspense } from 'react'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'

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
 * chosen: from the pick until the visitor leaves Earth, the marker layer and its focusable list.
 * (How Earth is framed on arrival is `useArrivals`, with every other stop's.)
 */
export function EarthStopHost({ renderer, selected, tab }: EarthStopHostProps) {
  if (!renderer || selected !== 'Earth') return null
  return (
    <EarthBoundary>
      <Suspense fallback={null}>
        <EarthMarkers renderer={renderer} tab={tab ?? 'quakes'} />
      </Suspense>
    </EarthBoundary>
  )
}

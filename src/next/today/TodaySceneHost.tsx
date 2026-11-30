import { lazy, memo, Suspense } from 'react'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'

import { EarthBoundary } from '../earth/EarthBoundary'
import type { FeedItem } from './todayFeed'

// Its own chunk, fetched once the 3D view is up (it holds the layer and, with it, three.js's
// objects); the classic site never loads it.
const TodayScene = lazy(() => import('./TodayScene').then((m) => ({ default: m.TodayScene })))

/**
 * What the preview adds to the orrery's scene for the Today hub (#287): the news pulse and the Deep
 * Space Network lines. Renders nothing until the renderer is up. A failure (the chunk, or the
 * layer) leaves the orrery as it was, without them.
 */
// Memoised, as the hub is: the page re-renders every frame while the clock moves.
export const TodaySceneHost = memo(function TodaySceneHost({
  renderer,
  items,
}: {
  renderer: OrreryRenderer | null
  items: readonly FeedItem[]
}) {
  if (!renderer) return null
  return (
    <EarthBoundary label="Today scene layer">
      <Suspense fallback={null}>
        <TodayScene renderer={renderer} items={items} />
      </Suspense>
    </EarthBoundary>
  )
})

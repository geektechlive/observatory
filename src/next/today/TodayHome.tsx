import { memo } from 'react'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import type { OrreryApproach } from '@/schemas/orreryNeo'

import { TodayHub } from './TodayHub'
import { TodaySceneHost } from './TodaySceneHost'
import { TodaySheet } from './TodaySheet'
import { usePhone } from './usePhone'
import { useTodayFeed } from './useTodayFeed'

/**
 * Everything the Today hub puts on home (#287), with the feed read once: the hub (the list) and the
 * scene layer (the news pulse and the DSN lines) both draw from the same items, so the dozen feed
 * queries, `buildFeed` and the comparison of its result run once per change, not twice. On a phone
 * the hub is a handle and a sheet (#288). Memoised: the orrery page re-renders its props every
 * animation frame while the clock moves.
 */
export const TodayHome = memo(function TodayHome({
  renderer,
  approaches,
}: {
  renderer: OrreryRenderer
  approaches: readonly OrreryApproach[]
}) {
  const feed = useTodayFeed(approaches)
  const phone = usePhone()
  return (
    <>
      {phone ? <TodaySheet feed={feed} /> : <TodayHub feed={feed} />}
      <TodaySceneHost renderer={renderer} items={feed.items} />
    </>
  )
})

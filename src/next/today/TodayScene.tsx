import { useEffect, useMemo, useRef } from 'react'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import { useDsn } from '@/hooks/useDsn'
import { dsnContactsById } from '@/lib/dsn'

import { type FeedItem, pulseKeys } from './todayFeed'
import { TodayLayer } from './todayLayer'

/** The scene key of a craft the DSN names by its NAIF id (`-32` is `naif:-32`). */
const craftKey = (naifId: string): string => `naif:${naifId}`

/**
 * Puts the Today hub's scene layer on the renderer for as long as this is mounted (#287): the news
 * pulse on the objects the feed has news for, and the Deep Space Network lines from Earth to the
 * craft in contact. It renders nothing. React hands the layer lists of keys when a feed changes;
 * the layer reads positions itself, each drawn frame, so nothing here is per-frame state. Mounting
 * sets the layer and unmounting clears and disposes it, so the classic orrery is as it was.
 */
export function TodayScene({
  renderer,
  items,
}: {
  renderer: OrreryRenderer
  items: readonly FeedItem[]
}) {
  const dsn = useDsn()
  const layer = useRef<TodayLayer | null>(null)

  // Declared first, so the layer exists when the effects below run.
  useEffect(() => {
    const made = new TodayLayer()
    layer.current = made
    renderer.setSceneLayer(made)
    // A page coming back into view wakes the loop the pulse let go of while it was hidden.
    const onVisible = () => {
      if (document.visibilityState === 'visible') renderer.invalidate()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      renderer.setSceneLayer(null)
      made.dispose()
      layer.current = null
    }
  }, [renderer])

  const pulse = useMemo(() => pulseKeys(items), [items])
  useEffect(() => {
    layer.current?.setPulse(pulse)
    renderer.invalidate()
  }, [pulse, renderer])

  const links = useMemo(() => [...dsnContactsById(dsn.data).keys()].map(craftKey), [dsn.data])
  useEffect(() => {
    layer.current?.setDsn(links)
    renderer.invalidate()
  }, [links, renderer])

  return null
}

import { navigate, readLocation, urlWithHash } from '@/lib/viewRoute'

import { destinationHash, placeFromKey } from '../destination/address'
import type { FeedItem } from './todayFeed'

/**
 * Picking a Today item (#287): writes the place and tab it names into the address, as a new
 * history entry so Back returns to home, through `viewRoute` (ADR 0036). The destination address
 * hears the change and flies there, exactly as it does for a typed or shared link, so the pick
 * needs no handle on the renderer. Every other key in the hash (`t`, `layers`) is kept.
 */
export function pickItem(item: Pick<FeedItem, 'key' | 'tab'>): void {
  const hash = destinationHash(readLocation().params, {
    place: placeFromKey(item.key),
    tab: item.tab,
  })
  navigate(urlWithHash(hash))
}

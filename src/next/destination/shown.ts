import type { Destination } from './address'
import { placeFromKey } from './address'
import { resolveTab, type StopDef, stopForKey, STOPS } from './registry'

/** The place and tab the page shows now, as the address would say them. */
export function shownDestination(
  selected: string | null,
  tab: string | null,
  stops: readonly StopDef[] = STOPS,
): Destination {
  if (selected === null) return { place: null, tab: null }
  return { place: placeFromKey(selected), tab: resolveTab(stopForKey(selected, stops), tab).id }
}

/**
 * Whether the address already says what the page shows, so nothing needs writing. The stop is
 * found from the scene key (`Earth`), not from the address's word for it (`earth`): a stop's
 * `matches` reads scene keys, and the first tab of the right stop is what no `tab` means.
 */
export function saysSame(
  address: Destination,
  selected: string | null,
  shown: Destination,
  stops: readonly StopDef[] = STOPS,
): boolean {
  if (address.place?.toLowerCase() !== shown.place?.toLowerCase()) return false
  if (selected === null) return true
  const first = resolveTab(stopForKey(selected, stops), null).id
  return (address.tab ?? first) === shown.tab
}

/**
 * The sky view's link in the home address (#283, ADR 0033): the Tonight's sky tab at the Earth
 * stop keeps it as two more keys beside the stop and tab,
 * `/?next=1#place=earth&tab=tonight&sky=sbc:20000004&skyat=2026-11-14T22:00:00Z`.
 *
 * The names differ from the Sky console's `target` and `t` (`skyKeys.ts`). The value rules (the
 * `sbc:` key, an ISO moment to the second) are the sky link's own (`lib/sky/skyLink.ts`). The
 * address is read, written and watched only through `viewRoute.ts`.
 */
import { parseSkyParams, serialiseSkyParams, type SkyLink } from '@/lib/sky/skyLink'
import { paramsOf, urlWithHash } from '@/lib/viewRoute'

import { HOME_SKY_KEYS, isHomeSkyPart } from './skyKeys'

/** The link in a home hash's raw params; null for each part missing or not understood. */
export const parseHomeSkyLink = (params: string): SkyLink => parseSkyParams(params, HOME_SKY_KEYS)

/** These params with the link set (or cleared, when it has no target), every other key kept. */
export function withHomeSkyLink(params: string, link: SkyLink): string {
  const kept = params.split('&').filter((part) => part !== '' && !isHomeSkyPart(part))
  const own = serialiseSkyParams(link, HOME_SKY_KEYS)
  return (own === '' ? kept : [...kept, own]).join('&')
}

/** The address that holds this link, on the current path and query, for `navigate`. */
export function homeSkyUrl(link: SkyLink, hash: string = window.location.hash): string {
  const next = withHomeSkyLink(paramsOf(hash), link)
  return urlWithHash(next === '' ? '' : `#${next}`)
}

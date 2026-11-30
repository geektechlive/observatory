/**
 * The hash keys, patterns and limits the link parsers and the route map share (#289). **No
 * imports and erasable syntax only**, so `routeMap.ts` (which Node runs, through
 * `scripts/view-shells.mjs`) can import it by its `.ts` name, and the parsers cannot drift from
 * the map: `orreryLink.ts` and `skyLink.ts` read their keys from here, `useHashView.ts` keeps a
 * console's own params from here, and `tests/unit/route-map.test.ts` fails when a list here is
 * not what `routeMap.ts` handles.
 */

/** The orrery link's keys (`/orrery/#t=…&focus=…&preset=…&detail=1`, `orreryLink.ts`). */
export const ORRERY_LINK_KEYS: readonly string[] = ['t', 'focus', 'preset', 'detail']

/** The sky link's keys on the Sky console (`/sky/#target=…&t=…`, `skyLink.ts`). */
export const SKY_LINK_KEYS = { target: 'target', t: 't' } as const

/** The Earth console's and the Orbit console's layers (`/#layers=iss,quakes`, `store/ui.ts`). */
export const LAYERS_KEY = 'layers'

/** Longer than any catalog key or name; anything past it is not one. */
export const MAX_FOCUS = 80

/** The orrery clock's time: an ISO date, optionally with a time (`2012-08-25`, `-002999-01-01T00:00:00Z`). */
export const CLOCK_TIME = /^[+-]?\d{4,6}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z?)?$/

/** The sky view's moment: an ISO date and time. */
export const SKY_TIME = /^[+-]?\d{4,6}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z?$/

/** The sky view's target: the orrery's key for a small body (`sbc:<SPK-ID>`). */
export const SKY_TARGET = /^sbc:\d{1,12}$/

/** Whether a hash key is one of a parser's own. */
export const isLinkKey = (keys: readonly string[], key: string): boolean => keys.includes(key)

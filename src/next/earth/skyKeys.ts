/**
 * The names of the sky view's two params in the home address (#283), and the one tab that may
 * carry them. No imports: the address codec reads this from the preview's first chunk, and the
 * sky link's own module (`homeSkyLink.ts`) is loaded only with the Tonight's sky tab.
 */

/** The Sky console says `target` and `t`; the home hash already spends `t` on the orrery's clock. */
export const HOME_SKY_KEYS = { target: 'sky', t: 'skyat' } as const

/** The tab that shows the sky view, and the only one whose address may carry its link. */
export const TONIGHT_TAB = 'tonight'

/** The address's word for Earth (`placeFromKey('Earth')`). */
export const EARTH_PLACE = 'earth'

/** Whether a raw `key=value` part of the hash is one of the sky link's two. */
export const isHomeSkyPart = (part: string): boolean => {
  const key = part.split('=', 1)[0]
  return key === HOME_SKY_KEYS.target || key === HOME_SKY_KEYS.t
}

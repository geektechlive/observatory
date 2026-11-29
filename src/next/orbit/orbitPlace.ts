/**
 * Earth orbit's place names (#284). The scene key of a satellite is `sat:<NORAD id>` and the ISS
 * is 25544 (`src/lib/orrery/satView.ts`). They are written out here, not imported: this file is in
 * the preview's chunk, and an import of `satView` from outside the orrery's own chunk would split
 * that module (and what it pulls in) into a chunk the classic /orrery/ has to fetch as well.
 * `tests/unit/destination-registry.test.ts` pins both to `satView`.
 */
export const SAT_PLACE_PREFIX = 'sat:'
export const ISS_NORAD = '25544'

/** The ISS's scene key, `sat:25544`: the place "Earth orbit" names. */
export const ISS_PLACE = `${SAT_PLACE_PREFIX}${ISS_NORAD}`

/** A satellite's scene key. */
export const isSatPlace = (key: string): boolean => key.startsWith(SAT_PLACE_PREFIX)

/**
 * Words an address may use for the Earth orbit stop. The stop is not an object of its own: every
 * satellite is its place, and the ISS is the one the orrery's Earth orbit view is built around
 * (choosing it opens that view and loads its group). So a hand-typed or shared
 * `#place=earth-orbit` reads as the ISS, and the address is then written as its scene key.
 */
const ALIASES: ReadonlySet<string> = new Set(['earth-orbit', 'earth orbit', 'iss'])

/** The place a word in the address stands for: the ISS's key for an Earth orbit word, else itself. */
export function placeAlias(place: string): string {
  return ALIASES.has(place.trim().toLowerCase()) ? ISS_PLACE : place
}

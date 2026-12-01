/**
 * The scene keys the Moon, Near Earth and Beyond stops claim (#286), and Mars's, which only sets
 * its arrival (#267: Mars has no stop since the weather was retired). They are written out
 * here, not imported from `src/lib/orrery/craft.ts`: this file is in the preview's chunk, and an
 * import from outside the orrery's own chunk would split that module into a file the classic
 * /orrery/ has to fetch as well (see `orbitPlace.ts`). `tests/unit/destination-place-keys.test.ts`
 * pins every list to the craft table.
 */

/** Earth's Moon: a craft-table entry, a `moon` in the payload (`naif:301`). */
export const MOON_KEY = 'naif:301'
export const MARS_KEY = 'Mars'
/** The Earth-Moon frame's marker, in the catalog's "Near Earth" group (`catalog.ts` L1_KEY). */
export const L1_KEY = 'L1'

/** Craft in the `deep-space` group: Voyager 1 and 2, New Horizons. */
export const BEYOND_KEYS: readonly string[] = ['naif:-31', 'naif:-32', 'naif:-98']
/** Voyager 1, where the heliopause was crossed: the place `beyond` names. */
export const VOYAGER_1_KEY = 'naif:-31'

/** Craft in the `l1` group: JWST, DSCOVR, ACE, SOHO and Wind. */
export const L1_CRAFT_KEYS: readonly string[] = [
  'naif:-170',
  'naif:-78',
  'naif:-92',
  'naif:-21',
  'naif:-8',
]

/** A close approach: `sb:<SPK-ID or designation>`. Not `sbc:`, which is a comet or dwarf planet. */
export const isApproachKey = (key: string): boolean => key.startsWith('sb:')
/** A JPL Scout object, unconfirmed: `scout:<designation>`. */
export const isScoutKey = (key: string): boolean => key.startsWith('scout:')

/** Whether the Near Earth stop is the place for a scene key. */
export const isNearEarthKey = (key: string): boolean =>
  key === L1_KEY || L1_CRAFT_KEYS.includes(key) || isApproachKey(key) || isScoutKey(key)

/**
 * Words an address may use for the stops that are a frame rather than one object. Each reads as a
 * scene key the stop claims, and the address is then written as that key (as `earth-orbit` is the
 * ISS, `orbitPlace.ts`): `near-earth` is L1, which opens the Earth-Moon frame, and `beyond` is
 * Voyager 1, which arrives at the heliosphere frame.
 */
export const FRAME_PLACES: ReadonlyMap<string, string> = new Map([
  ['moon', MOON_KEY],
  ['near-earth', L1_KEY],
  ['near earth', L1_KEY],
  ['beyond', VOYAGER_1_KEY],
  ['heliopause', VOYAGER_1_KEY],
])

/** A Map, not an object: a typed `#place=constructor` or `__proto__` must find nothing. */
export const framePlace = (place: string): string | undefined =>
  FRAME_PLACES.get(place.trim().toLowerCase())

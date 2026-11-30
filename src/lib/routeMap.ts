/**
 * Where an old address belongs in the redesign (#289, ADR 0036 and 0040): every view's path and
 * hash state, mapped to a stop and tab at the new home. `/orrery/#focus=Mars` is Mars,
 * `/sky/#target=sbc:…` is Earth's Tonight's sky, `/sun/` is the Sun, `/orbit/` is Earth orbit,
 * and `/#layers=quakes` is Earth's Quakes tab.
 *
 * Pure: erasable syntax only, and the one import is `linkKeys.ts` (itself import-free, imported by
 * its `.ts` name), so Node can run it like `viewMeta.ts`. The stop, tab and sky-key names are
 * written out here and pinned to their sources by `tests/unit/route-map.test.ts`; the parsers' key
 * lists, patterns and limits are shared from `linkKeys.ts`, so they cannot drift from the map.
 *
 * What a hostile hash does: a prototype key (`__proto__`, `constructor`), a view name this map does
 * not know and a bad escape map to home or are dropped, and every lookup is a `Map`, a `Set` or a
 * string comparison, so none can throw. A hostile *value* is not rejected: a place or tab that
 * passes the length cap and shape check (for example `place=constructor` or `place=javascript:x`)
 * is carried in the hash as inert, capped text, and the destination finds no stop for it
 * (`tests/unit/destination-hostile-place.test.ts`). Anything over the caps is dropped.
 *
 * Until the flip (#292) this reaches an address only when the preview is on and the path is `/`
 * (`routesToHome`). At the flip, `ALL_VIEWS_ARE_HOME` becomes true and every path is routed.
 */

import { CLOCK_TIME, LAYERS_KEY, MAX_FOCUS, SKY_TARGET, SKY_TIME } from './linkKeys.ts'

/** The flip's switch (#292): false while only the preview routes old addresses to home. */
export const ALL_VIEWS_ARE_HOME = false

/** Whether an address at this path is routed to home: the preview's `/`, or every path at the flip. */
export function routesToHome(
  pathname: string,
  previewOn: boolean,
  allViews: boolean = ALL_VIEWS_ARE_HOME,
): boolean {
  if (allViews) return true
  return previewOn && (pathname === '/' || pathname === '/index.html')
}

/** The whole hash, one part, one decoded place: longer than any real link. */
const MAX_PARAMS = 1000
const MAX_PART = 300
const MAX_TAB = 40

const EARTH = 'earth'
const EARTH_ORBIT = 'earth-orbit'
const SUN = 'sun'
const TONIGHT = 'tonight'

/** The sky link's two keys at home (`src/next/earth/skyKeys.ts`). */
const SKY = 'sky'
const SKY_AT = 'skyat'

/** An orrery link's presets (`orreryLink.ts`). */
const PRESETS: ReadonlySet<string> = new Set([
  'sun',
  'inner',
  'outer',
  'heliosphere',
  'earth',
  'orbit',
])

/**
 * What an Earth or Earth orbit layer in an old `#layers=` link opens, first match winning: the
 * Earth console's layers each belong to one tab of the Earth stop, or to the Earth orbit stop. The
 * order is the tie-break for a link that names several (the default link names `quakes` first).
 */
export const LAYER_STOPS: ReadonlyArray<readonly [layer: string, place: string, tab: string]> = [
  ['quakes', EARTH, 'quakes'],
  ['aurora', EARTH, 'aurora'],
  ['fires', EARTH, 'hazards'],
  ['disasters', EARTH, 'hazards'],
  ['events', EARTH, 'hazards'],
  ['nws', EARTH, 'hazards'],
  ['air', EARTH, 'hazards'],
  ['aircraft', EARTH, 'hazards'],
  ['buoys', EARTH, 'hazards'],
  ['fireballs', EARTH, 'hazards'],
  ['gibs', EARTH, 'climate'],
  ['nightLights', EARTH, 'climate'],
  ['precipitation', EARTH, 'climate'],
  ['terminator', EARTH, 'climate'],
  ['iss', EARTH_ORBIT, 'now'],
  ['satellites', EARTH_ORBIT, 'satellites'],
  ['launches', EARTH_ORBIT, 'launches'],
]

/**
 * The hash keys each old view reads, which this map handles (written out: this is the claim of
 * what the code below does). `tests/unit/route-map.test.ts` compares it with the key lists the
 * parsers read from `linkKeys.ts`, so a key added to a parser fails there until it is handled in
 * the code below and listed here.
 */
export const OLD_VIEW_KEYS: Readonly<Record<string, readonly string[]>> = {
  earth: [LAYERS_KEY],
  orrery: ['t', 'focus', 'preset', 'detail'],
  sun: [],
  sky: ['target', 't'],
  orbit: [LAYERS_KEY],
}

/** The keys a home address carries, read as they are. */
export const HOME_KEYS: readonly string[] = ['place', 'tab', 't', 'preset', 'detail', SKY, SKY_AT]

const TAB_ID = /^[a-z][a-z0-9-]*$/

function decode(s: string): string | null {
  try {
    return decodeURIComponent(s)
  } catch {
    return null
  }
}

/** The colon stays readable (`naif:-31`); everything else is encoded. */
const encode = (s: string) => encodeURIComponent(s).replaceAll('%3A', ':')

/** A plain body name in lower case (`Mars` is `mars`), any other scene key as it is. */
const placeWord = (key: string): string => (/^[A-Z][a-z]+$/.test(key) ? key.toLowerCase() : key)

/** A hand-typed `Voyager+1` means a space, as in an orrery link. */
function placeText(raw: string): string | null {
  const value = decode(raw.replaceAll('+', ' '))?.trim()
  return value && value.length <= MAX_FOCUS ? value : null
}

function tabText(raw: string): string | null {
  const value = decode(raw)?.trim().toLowerCase()
  return value && value.length <= MAX_TAB && TAB_ID.test(value) ? value : null
}

/** The decoded value of a part, trimmed, when it matches. */
function matching(raw: string, pattern: RegExp): boolean {
  const value = decode(raw)?.trim()
  return value !== undefined && value !== '' && pattern.test(value)
}

/** A `key=value` part of the hash, kept as it was written when its value is one it understands. */
function carried(key: string, raw: string): boolean {
  switch (key) {
    case 'place':
      return placeText(raw) !== null
    case 'tab':
      return tabText(raw) !== null
    case 't':
      return matching(raw, CLOCK_TIME)
    case 'preset': {
      const value = decode(raw)?.trim()
      return value !== undefined && PRESETS.has(value)
    }
    case 'detail':
      return decode(raw)?.trim() === '1'
    case SKY:
      return matching(raw, SKY_TARGET)
    case SKY_AT:
      return matching(raw, SKY_TIME)
    default:
      return false
  }
}

/** The key and raw value of each part, the last of a repeated key winning; none for a bad part. */
function readParts(params: string): Map<string, string> {
  const parts = new Map<string, string>()
  if (params.length > MAX_PARAMS) return parts
  for (const part of params.split('&')) {
    const eq = part.indexOf('=')
    if (eq <= 0 || part.length > MAX_PART) continue
    parts.set(part.slice(0, eq), part.slice(eq + 1))
  }
  return parts
}

/** The layers an old link names, as the Earth console reads them. */
function namedLayers(raw: string | undefined): Set<string> {
  if (raw === undefined) return new Set()
  const value = decode(raw)
  return new Set((value ?? '').split(',').map((s) => s.trim()))
}

interface Stop {
  place: string
  tab: string | null
}

function layerStop(layers: ReadonlySet<string>, place: string | null): Stop | null {
  for (const [layer, stop, tab] of LAYER_STOPS) {
    if ((place === null || stop === place) && layers.has(layer)) return { place: stop, tab }
  }
  return null
}

/** The stop an old view's own state names, when the address carries no place already. */
function viewStop(view: string, parts: ReadonlyMap<string, string>): Stop | null {
  switch (view) {
    case 'earth':
    case 'orrery': {
      const focus = parts.get('focus')
      const text = focus === undefined ? null : placeText(focus)
      if (text !== null) return { place: placeWord(text), tab: null }
      return view === 'earth' ? layerStop(namedLayers(parts.get(LAYERS_KEY)), null) : null
    }
    case 'sun':
      return { place: SUN, tab: null }
    case 'sky':
      return { place: EARTH, tab: TONIGHT }
    case 'orbit':
      return (
        layerStop(namedLayers(parts.get(LAYERS_KEY)), EARTH_ORBIT) ?? {
          place: EARTH_ORBIT,
          tab: null,
        }
      )
    default:
      return null
  }
}

/**
 * The home address's raw params (no `#`; '' is plain home) for an old view's params. A home
 * address maps to itself, so applying this twice changes nothing. A view this map does not know,
 * or params it cannot read, are home.
 */
export function homeParams(view: string | null, params: string): string {
  if (view === null || !Object.hasOwn(OLD_VIEW_KEYS, view)) return ''
  const parts = readParts(params)
  const out: string[] = []
  const have = new Set<string>()
  // In the order written, so an address the home wrote itself comes back unchanged.
  for (const [key, raw] of parts) {
    if (!HOME_KEYS.includes(key)) continue
    // On the sky view `t` is the sky's moment (read below), not the orrery's clock.
    if (view === 'sky' && key === 't') continue
    if (!carried(key, raw)) continue
    out.push(`${key}=${raw}`)
    have.add(key)
  }
  if (view === 'sky') {
    const target = parts.get('target')
    const at = parts.get('t')
    if (!have.has(SKY) && target !== undefined && carried(SKY, target)) {
      out.push(`${SKY}=${target}`)
    }
    if (!have.has(SKY_AT) && at !== undefined && carried(SKY_AT, at)) {
      out.push(`${SKY_AT}=${at}`)
    }
  }
  if (!have.has('place')) {
    const stop = viewStop(view, parts)
    if (stop !== null) {
      out.push(`place=${encode(stop.place)}`)
      if (stop.tab !== null) out.push(`tab=${encode(stop.tab)}`)
    }
  }
  return out.join('&')
}

/** The home address (path and hash) for an old view and its params. */
export function homeUrl(view: string | null, params: string): string {
  const next = homeParams(view, params)
  return next === '' ? '/' : `/#${next}`
}

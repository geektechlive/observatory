/**
 * The destination panel's place in the address (#281, ADR 0036): `/#place=earth&tab=now`.
 * A view's own state is the hash without the view name, so these are two more keys in the home
 * view's hash. This file is only the codec for the two keys; reading and writing the address
 * itself stays in `src/lib/viewRoute.ts` (`readLocation`, `navigate`, `subscribeLocation`).
 * It also holds the codec for the scene time, `t` (#382, `useSceneTime.ts` applies and writes it).
 *
 * Every other key in the hash (`skyat`, `focus`, `layers`) is kept as it was, byte for byte, so a
 * `+` in a year is never turned into a space. An orrery link's `focus=` is read as the place
 * when the address has no `place`, so an old shared link still opens its object.
 */

import { isoSeconds, parseTime } from '@/components/orrery/orreryLink'

import { EARTH_PLACE, isHomeSkyPart, TONIGHT_TAB } from '../earth/skyKeys'

export interface Destination {
  /** What the address names: a plain body name (`earth`) or a scene key (`naif:-31`). */
  place: string | null
  /** A tab id of the place's stop. */
  tab: string | null
}

/** Longer than any catalog key or name, as in an orrery link. */
const MAX_PLACE = 80
const MAX_TAB = 40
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

function placeValue(raw: string): string | null {
  // A hand-typed `Voyager+1` means a space, as in an orrery link.
  const value = decode(raw.replaceAll('+', ' '))?.trim()
  return value && value.length <= MAX_PLACE ? value : null
}

function tabValue(raw: string): string | null {
  const value = decode(raw)?.trim().toLowerCase()
  return value && value.length <= MAX_TAB && TAB_ID.test(value) ? value : null
}

/** The place and tab in a view's raw params (no `#`). Anything missing or not understood is null. */
export function parseDestination(params: string): Destination {
  let place: string | null = null
  let focus: string | null = null
  let tab: string | null = null
  for (const part of params.split('&')) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    const key = part.slice(0, eq)
    const raw = part.slice(eq + 1)
    if (key === 'place') place = placeValue(raw)
    else if (key === 'focus') focus = placeValue(raw)
    else if (key === 'tab') tab = tabValue(raw)
  }
  return { place: place ?? focus, tab }
}

/** The address's word for a scene key: a plain body name in lower case, any other key as is. */
export const placeFromKey = (key: string): string =>
  /^[A-Z][a-z]+$/.test(key) ? key.toLowerCase() : key

/**
 * The params with this place and tab, and every other key kept. No place removes both, because
 * a tab belongs to a place. An orrery link's `focus` goes too: it named the same thing the
 * place now does, and left in it would put the old object back.
 */
export function withDestination(params: string, dest: Destination): string {
  // The sky view's link (`sky`, `skyat`, #283) belongs to Earth's Tonight's sky tab: on any other
  // tab or place it would only be stale, so it goes with the move.
  const keepSky = dest.place?.toLowerCase() === EARTH_PLACE && dest.tab === TONIGHT_TAB
  const kept = params.split('&').filter((part) => {
    if (part === '') return false
    if (isHomeSkyPart(part)) return keepSky
    const key = part.split('=', 1)[0]
    // The place supersedes an orrery link's `focus`, which this home does not keep up to date.
    return key !== 'place' && key !== 'tab' && key !== 'focus'
  })
  if (dest.place !== null) {
    kept.push(`place=${encode(dest.place)}`)
    if (dest.tab !== null) kept.push(`tab=${encode(dest.tab)}`)
  }
  return kept.join('&')
}

/**
 * The scene time in the params (#382): `t=2012-08-25T00:00:00Z`, an old orrery link's key, now the
 * home's. UTC, a bare date meaning midnight, clamped to the clock's range; null when missing or
 * not understood. Only `t`: the sky's own moment is `skyat`.
 */
export function parseSceneTime(params: string): number | null {
  for (const part of params.split('&')) {
    if (!part.startsWith('t=')) continue
    const value = decode(part.slice(2))?.trim()
    return value ? parseTime(value) : null
  }
  return null
}

/**
 * The params with the scene time written (to the second) where `t` is, or last when it was
 * absent; null drops it. Every other part is kept byte for byte.
 */
export function withSceneTime(params: string, t: number | null): string {
  const parts = params.split('&').filter((part) => part !== '')
  const at = parts.findIndex((part) => part.startsWith('t='))
  if (t === null) {
    if (at >= 0) parts.splice(at, 1)
  } else if (at >= 0) {
    parts[at] = `t=${isoSeconds(t)}`
  } else {
    parts.push(`t=${isoSeconds(t)}`)
  }
  return parts.join('&')
}

/** The hash for those params, with its `#`, or '' when there is nothing to write. */
export function destinationHash(params: string, dest: Destination): string {
  const next = withDestination(params, dest)
  return next === '' ? '' : `#${next}`
}

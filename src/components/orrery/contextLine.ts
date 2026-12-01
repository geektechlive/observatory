import type { BodyName } from '@/lib/orrery/bodies'
import { AU_KM } from '@/lib/orrery/units'

/**
 * The one line of context under a destination panel's name (#346): what the object is and, where
 * the card already computes it, how far it is from the Sun. Plain and factual, from data the
 * Inspector already holds; the classic drawer does not draw it.
 */

const LUNAR_DISTANCE_KM = 384_400
const ONE_DECIMAL_BELOW_AU = 100

export const L1_CONTEXT = 'Sun-Earth Lagrange point, 1.5 million km sunward of Earth'

export function auFromSun(au: number): string {
  const text = au < ONE_DECIMAL_BELOW_AU ? au.toFixed(1) : au.toFixed(0)
  return `${text} au from the Sun`
}

const withDistance = (kind: string, au: number | null): string =>
  au === null ? kind : `${kind}, ${auFromSun(au)}`

const PLANET_KIND: Record<Exclude<BodyName, 'Sun'>, string> = {
  Mercury: 'Rocky planet',
  Venus: 'Rocky planet',
  Earth: 'Rocky planet',
  Mars: 'Rocky planet',
  Jupiter: 'Gas giant',
  Saturn: 'Gas giant',
  Uranus: 'Ice giant',
  Neptune: 'Ice giant',
}

export function planetContext(body: BodyName, sunDistanceAu: number | null): string {
  if (body === 'Sun') return 'The star at the centre of the solar system'
  return withDistance(PLANET_KIND[body], sunDistanceAu)
}

const CRAFT_KIND: Record<string, string> = {
  spacecraft: 'Spacecraft',
  space_telescope: 'Space telescope',
  planet: 'Planet',
  moon: 'Moon',
}

export function craftContext(
  track: { category: string; group: string },
  sunDistanceAu: number | null,
): string {
  const kind = CRAFT_KIND[track.category] ?? 'Spacecraft'
  if (track.group === 'l1') return `${kind} at the Sun-Earth L1 point`
  return withDistance(kind, sunDistanceAu)
}

export function moonContext(parent: string): string {
  return parent === 'Earth' ? 'Earth’s Moon' : `Moon of ${parent}`
}

const SMALL_BODY_KIND: Record<string, string> = {
  comets: 'Comet',
  interstellar: 'Interstellar object',
  asteroids: 'Asteroid',
  dwarfs: 'Dwarf planet',
}

export function smallBodyContext(group: string, sunDistanceAu: number | null): string {
  return withDistance(SMALL_BODY_KIND[group] ?? 'Small body', sunDistanceAu)
}

export function approachContext(missDistanceAu: number): string {
  const lunar = (missDistanceAu * AU_KM) / LUNAR_DISTANCE_KM
  const text = lunar.toFixed(1)
  return `Asteroid passing Earth at ${text} lunar ${text === '1.0' ? 'distance' : 'distances'}`
}

import type { ComponentType, ReactNode } from 'react'

import type { SourceName } from '@/lib/health'

import { beyondStop } from '../beyond/beyondStop'
import { earthStop } from '../earth/earthStop'
import { lazyTab } from '../lazyTab'
import { marsStop } from '../mars/marsStop'
import { moonStop } from '../moon/moonStop'
import { nearEarthStop } from '../near/nearStop'
import { earthOrbitStop } from '../orbit/orbitStop'
import { sunStop } from '../sun/sunStop'
import { todayHubStop } from '../today/hubTabs'

/**
 * The destination panel's stops (#281, ADR 0040): a stop is a place the orrery can fly to, and
 * each of its tabs is a full view of that place's data. Plain data, so a later unit adds rows:
 * Earth (#283), Earth orbit (#284), the Sun (#285), the Moon, Mars, Near Earth and Beyond (#286)
 * and the Today hub on home (#287) have landed.
 *
 * Each tab declares what it mounts, by `SourceName` and by panel file name. The coverage test
 * (`tests/unit/destination-coverage.test.ts`) reads these, and fails while a source or a panel is
 * mounted by no stop and is not pending on the issue that will mount it. A unit that adds a tab
 * therefore removes what it mounts from that test's PENDING lists in the same change.
 */

export interface TabContentProps {
  /**
   * Today's Inspector card for the chosen object. The "Now" tab shows it; a stop with its own
   * tabs ignores it.
   */
  children: ReactNode
  /** The chosen object's scene key (`Earth`, `sat:25544`), for a stop that serves many objects. */
  objectKey: string
}

export interface TabDef {
  /** In the address as `tab=`: lowercase words and hyphens. */
  id: string
  label: string
  Content: ComponentType<TabContentProps>
  mounts: {
    /** Data feeds this tab presents in full (health.ts SourceName). */
    sources: readonly SourceName[]
    /** Panel components this tab renders, by file name without the extension. */
    panels: readonly string[]
  }
}

export interface StopDef {
  /** In the address as the stop's own name; unique. */
  id: string
  label: string
  /** Whether this stop is the place for a scene key (`Earth`, `naif:-31`). */
  matches: (key: string) => boolean
  /**
   * The panel's heading is the stop's own name, not the chosen object's (#346): Near Earth and
   * Beyond serve several objects (L1, a craft, an asteroid), so the object moves to the context line.
   */
  headingIsStop?: boolean
  tabs: readonly TabDef[]
}

/**
 * "Now": the card for an object without a stop of its own, in look A (#345): big numbers, one
 * sentence, a short table and the credit line, with today's Inspector card whole behind "Details
 * and sources", so nothing the Inspector shows is lost. The orrery's own feeds are presented here
 * in full (their card is their whole view): the planets and craft, dwarf planets, comets,
 * satellites, ESA DISCOS facts and JPL lookups. The Earth, Mars, Near Earth and Beyond stops end
 * in this same tab; the Sun and the Moon draw the Inspector's card inside their own Now tabs.
 */
const NOW: TabDef = {
  id: 'now',
  label: 'Now',
  Content: lazyTab(() => import('./minor/MinorNowTab').then((m) => ({ default: m.MinorNowTab }))),
  mounts: {
    sources: [
      'orrery-bodies',
      'orrery-dwarfs',
      'orrery-smallbodies',
      'orrery-sats',
      'discos',
      'jpl-lookup',
      'jpl-trajectory',
    ],
    panels: [],
  },
}

/** Every other body or craft: a card of live numbers, plus Follow. */
export const OBJECT_STOP: StopDef = {
  id: 'object',
  label: 'Object',
  matches: () => true,
  tabs: [NOW],
}

/** Earth (#283): six tabs of its data, then "Now". */
export const EARTH_STOP: StopDef = earthStop(NOW)

/**
 * Earth orbit (#284): every satellite (`sat:<NORAD id>`) is in it, the ISS first among them, so the
 * satellite browser and the Space-Track counts stay beside whichever one the visitor chose.
 * `#place=earth-orbit` is the ISS (`orbitPlace.ts`).
 */
export const EARTH_ORBIT_STOP: StopDef = earthOrbitStop()

/** The Sun (#285): Now, Wind and storms, Forecast and Imagery, with the Inspector's card in Now. */
export const SUN_STOP: StopDef = sunStop(NOW)

/** The Moon (#286): Now (phase, rise and set), then the next phases. */
export const MOON_STOP: StopDef = moonStop(NOW)

/** Mars (#286): Curiosity's weather with its reading's age, sunrise and sunset, then "Now". */
export const MARS_STOP: StopDef = marsStop(NOW)

/** Near Earth (#286): L1, the L1 craft and the close approaches, with impact risk and fireballs. */
export const NEAR_EARTH_STOP: StopDef = nearEarthStop(NOW)

/** Beyond (#286): the deep-space craft at the heliopause, with the exoplanets. */
export const BEYOND_STOP: StopDef = beyondStop(NOW)

/**
 * The Today hub on home (#287): Today, Launches, News and the Picture of the day. In the registry's
 * shape so the coverage test reads what it mounts, but not one of `STOPS`: it claims no scene key.
 */
export const TODAY_HUB: StopDef = todayHubStop()

/**
 * The stops that claim particular objects, first match wins. The fallback is last and claims all,
 * so an object no stop names (a planet, a dwarf planet, a comet, a mission craft, a JPL lookup)
 * gets the card of live numbers with Follow.
 */
export const STOPS: readonly StopDef[] = [
  EARTH_STOP,
  EARTH_ORBIT_STOP,
  SUN_STOP,
  MOON_STOP,
  MARS_STOP,
  NEAR_EARTH_STOP,
  BEYOND_STOP,
  OBJECT_STOP,
]

export function stopForKey(key: string, stops: readonly StopDef[] = STOPS): StopDef {
  return stops.find((s) => s.matches(key)) ?? OBJECT_STOP
}

/** The tab an address names, or the stop's first when it names none or an unknown one. */
export function resolveTab(stop: StopDef, id: string | null): TabDef {
  const first = stop.tabs[0]
  if (!first) throw new Error(`stop ${stop.id} has no tabs`)
  return stop.tabs.find((t) => t.id === id) ?? first
}

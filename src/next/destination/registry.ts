import type { ComponentType, ReactNode } from 'react'

import type { SourceName } from '@/lib/health'

import { earthStop } from '../earth/earthStop'
import { earthOrbitStop } from '../orbit/orbitStop'
import { sunStop } from '../sun/sunStop'

/**
 * The destination panel's stops (#281, ADR 0040): a stop is a place the orrery can fly to, and
 * each of its tabs is a full view of that place's data. Plain data, so a later unit adds rows:
 * Earth (#283), Earth orbit (#284) and the Sun (#285) have landed; the Moon, Mars, Near Earth and Beyond (#286)
 * and the Today hub (#287).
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
  tabs: readonly TabDef[]
}

const NowTab = ({ children }: TabContentProps) => children

/**
 * "Now": today's Inspector card of live numbers, unchanged, so nothing the Inspector shows is
 * lost. The orrery's own feeds are presented here in full (their card is their whole view):
 * the planets and craft, dwarf planets, comets, satellites, ESA DISCOS facts and JPL lookups.
 */
const NOW: TabDef = {
  id: 'now',
  label: 'Now',
  Content: NowTab,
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

/** The stops that claim particular objects, first match wins. The fallback is last and claims all. */
export const STOPS: readonly StopDef[] = [EARTH_STOP, EARTH_ORBIT_STOP, SUN_STOP, OBJECT_STOP]

export function stopForKey(key: string, stops: readonly StopDef[] = STOPS): StopDef {
  return stops.find((s) => s.matches(key)) ?? OBJECT_STOP
}

/** The tab an address names, or the stop's first when it names none or an unknown one. */
export function resolveTab(stop: StopDef, id: string | null): TabDef {
  const first = stop.tabs[0]
  if (!first) throw new Error(`stop ${stop.id} has no tabs`)
  return stop.tabs.find((t) => t.id === id) ?? first
}

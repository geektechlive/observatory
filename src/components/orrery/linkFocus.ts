import { isDwarfFocus } from '@/lib/orrery/dwarfs'
import { lookupSpkid } from '@/lib/orrery/lookupTrack'
import { isSmallBodyKey } from '@/lib/orrery/smallBodyView'

import { resolveFocus } from './orreryLink'
import { satIdFromFocus, satLinkStep } from './satLink'

/**
 * What the page offers a link that names an object (#108, #145, #99, #158): enough to ask for
 * the object's data and to tell when it has arrived. `useOrreryLink` and the redesign preview's
 * address (#281) both resolve a focus through `stepFocus`, so a place the catalog does not hold
 * yet (a dwarf planet, a comet, a satellite, a JPL lookup) is requested and waited for the
 * same way in both.
 */
export interface FocusResolver {
  /** `available`: data covers the date (catalog.ts); a looked-up object waits for it. */
  catalog: readonly { key: string; label: string; available?: boolean }[]
  /**
   * The bodies have arrived and the close approaches have answered or failed: a focus not in
   * the catalog now is unknown. A failed bodies fetch is not settled, so a shared link waits
   * for the next one instead of losing its focus.
   */
  settled: boolean
  /**
   * A link to an object looked up at JPL (`lookup:<SPK-ID>`, #145) asks for it here; its
   * catalog entry appears once JPL answers. `lookupFailed`: JPL said no for good.
   */
  requestLookup: (spkid: string) => void
  lookupFailed: boolean
  /**
   * Comets, the interstellar objects and the dwarf planets (`sbc:<SPK-ID>`, #99) load only
   * when asked. A link to such a key the catalog lacks, or to a dwarf planet by name
   * (`focus=pluto`), asks for them and waits until they have answered (`settled`): the
   * comets' payload or the dwarf planets' own, whichever the focus needs. No other focus asks.
   */
  smallBodies?: { request: (focus: string) => void; settled: boolean } | undefined
  /**
   * A link to a satellite (`sat:<NORAD id>`, #158) opens the Earth orbit view, waits for its
   * group, and widens to every group once if it isn't in the loaded ones (see satLinkStep).
   * `version` changes whenever the loaded satellites do.
   */
  sats: {
    has: (key: string) => boolean
    settled: boolean
    allOn: boolean
    version: unknown
    /** `focus` is the link's satellite: the view is its arrival (#349). */
    openOrbit: (focus?: string) => void
    widen: () => void
    /** Puts the switches back as they were before `widen`, keeping the found satellite's group. */
    restore: (focus: string | null) => void
  }
}

/** Still waiting for data, or finished: the scene key found, or null when there is none. */
export type FocusStep = { done: false } | { done: true; key: string | null }

/**
 * One step of resolving a focus: asks for what it needs, and says whether it can answer yet.
 * Called again each time the inputs change, until it is done. `satOpened` is the caller's flag
 * that the Earth orbit view has been opened once for this focus; the step clears it when done.
 */
export function stepFocus(
  o: FocusResolver,
  focus: string,
  satOpened: { current: boolean },
): FocusStep {
  // A looked-up object is fetched for the link (#145), and waits until JPL's samples cover the
  // link's date, so the camera has somewhere to fly; or until JPL says no.
  const spkid = lookupSpkid(focus)
  if (spkid !== null) {
    o.requestLookup(spkid)
    const ready = o.catalog.some((i) => i.key === focus && i.available)
    if (!ready && !o.lookupFailed) return { done: false }
  }
  // A satellite (#158) is found among the loaded groups, not the catalog.
  let key: string | null
  if (satIdFromFocus(focus) !== null) {
    if (!satOpened.current) {
      satOpened.current = true
      o.sats.openOrbit(focus)
    }
    const step = satLinkStep({
      found: o.sats.has(focus),
      settled: o.sats.settled,
      allOn: o.sats.allOn,
    })
    if (step === 'wait') return { done: false }
    if (step === 'widen') {
      o.sats.widen()
      return { done: false }
    }
    key = step === 'select' ? focus : null
    o.sats.restore(key)
  } else {
    key = resolveFocus(focus, o.catalog)
    if (spkid === null && key === null && !o.settled) return { done: false } // still loading
    const wantsSmall = isSmallBodyKey(focus) || isDwarfFocus(focus)
    if (key === null && o.smallBodies && wantsSmall) {
      o.smallBodies.request(focus)
      if (!o.smallBodies.settled) return { done: false }
    }
  }
  satOpened.current = false
  return { done: true, key }
}

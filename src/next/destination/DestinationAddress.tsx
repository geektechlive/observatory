import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import type { DestinationAddressProps } from '@/components/orrery/destinationSlot'
import { navigate, readLocation, subscribeLocation, urlWithHash } from '@/lib/viewRoute'

import { EarthStopHost } from '../earth/EarthStopHost'
import { useSkinNight } from '../earth/useSkinNight'
import { useNearSync } from '../near/nearStore'
import { placeAlias } from '../orbit/orbitPlace'
import { useSatPanelSync } from '../orbit/satPanelStore'
import { useDock } from '../today/dockStore'
import { TodayHome } from '../today/TodayHome'
import { type Destination, destinationHash, parseDestination } from './address'
import { useDestination } from './destinationStore'
import { framePlace } from './placeKeys'
import { resolveTab, stopForKey } from './registry'
import { saysSame, shownDestination } from './shown'
import { useArrivals } from './useArrivals'
import { useSceneTime } from './useSceneTime'

/**
 * Makes the address say what the page shows. A change the visitor made (another object, a tab,
 * Close) is a new history entry, so Back undoes it. Tidying an address the visitor did not change
 * (a junk tab, an unknown place) replaces the entry instead, or Back would step through states
 * nobody chose. `tidy` forces that for a place that named nothing.
 */
function syncAddress(selected: string | null, tab: string | null, tidy: boolean): void {
  const shown = shownDestination(selected, tab)
  const { params } = readLocation()
  const address = parseDestination(params)
  if (saysSame(address, selected, shown)) return
  // The address already names this object: only its tab (or the way it is written) is off.
  const sameObject =
    shown.place !== null && address.place?.toLowerCase() === shown.place.toLowerCase()
  navigate(urlWithHash(destinationHash(params, shown)), { replace: tidy || sameObject })
}

/**
 * Keeps the chosen object and tab in step with the address (#281): `/#place=earth&tab=now`.
 * Renders nothing of its own: the Earth stop's markers (#283) are hosted here, since this is
 * the one preview component the page hands the selection and the renderer.
 *
 * - The address on load, and Back and Forward, choose the object (flying to it, as a click does)
 *   and the tab. The page's shared link step (`step`) asks for data the catalog lacks, so a
 *   dwarf planet, a comet, a satellite or a JPL lookup resolves as in an orrery link. A place
 *   that names nothing is replaced by what is shown.
 * - Nothing is written while an address is still waiting to be applied, or the page's defaults
 *   would overwrite it.
 * - The address is read, written and watched only through `viewRoute` (ADR 0036).
 */
export function DestinationAddress({
  selected,
  select,
  clear,
  home,
  step,
  ready,
  renderer,
  sats,
  approaches,
}: DestinationAddressProps) {
  useSatPanelSync(selected, renderer, sats)
  useArrivals(renderer)
  useSkinNight(renderer)
  useNearSync(selected, approaches, select)
  useSceneTime() // the address's `t` (#382)
  const tab = useDestination((s) => (s.at === selected ? s.tab : null))
  const pending = useRef<Destination | null>(null)
  // The Earth orbit view is opened once per link to a satellite (shared step).
  const satOpened = useRef(false)
  // Bumped when the address brings a new place, to run the apply step again.
  const [seq, setSeq] = useState(0)
  const latest = useRef({ selected, tab, select, clear, home })
  useEffect(() => {
    latest.current = { selected, tab, select, clear, home }
  })

  // Leaving a stop for home (Back out, Back, Esc, a click on empty space) flies the camera back out
  // to the home view, as ADR 0040 says; under reduced motion it cuts (#304). Not while an address
  // still waits to be applied: that is a pick on its way, not a return home.
  const shown = useRef(selected)
  useEffect(() => {
    const left = shown.current !== null && selected === null
    shown.current = selected
    if (!left || pending.current) return
    // After this commit's effects, not in them: the page's own effect (the view inset, which the
    // panel's going changes) refits a pristine preset at once (`refitPreset`, instant), and would
    // cut the flight short. This relies on that inset effect and this one running in the same
    // passive-effect flush, so the microtask lands after it. A later inset change mid-flight (the
    // guide bar growing, a re-measure) would still cut it; a renderer guard that skipped the refit
    // would leave the flight framed for the old inset, so it was not made (#304).
    queueMicrotask(() => {
      if (!pending.current && latest.current.selected === null) latest.current.home()
    })
  }, [selected])

  // The address on load, and whenever it changes (Back, Forward, a typed hash).
  useEffect(() => {
    const read = (first: boolean) => {
      const want = parseDestination(readLocation().params)
      satOpened.current = false
      if (want.place === null) {
        // Back to an address with no place: close what the visitor had open.
        if (!first && latest.current.selected !== null) latest.current.clear()
        pending.current = null
        return
      }
      pending.current = want
      setSeq((n) => n + 1)
    }
    read(true)
    return subscribeLocation(() => {
      read(false)
    })
  }, [])

  // The visitor's choice goes to the address. Declared before the apply step on purpose: on a
  // mount that applies at once (the renderer is already up), this runs first, sees the address
  // still waiting, and writes nothing over it.
  const before = useRef(selected)
  useEffect(() => {
    // A pick made while an address still waits is the visitor's: it replaces the address's.
    if (pending.current && before.current !== selected && selected !== null) pending.current = null
    before.current = selected
    if (pending.current) return
    syncAddress(selected, tab, false)
  }, [selected, tab])

  // Apply it once the 3D view is up and the object can be found.
  useEffect(() => {
    const want = pending.current
    if (!want || want.place === null || !ready) return
    // `earth-orbit` and `iss` are the ISS's key (orbitPlace.ts), and `moon`, `near-earth` and
    // `beyond` the key of their frame's stop (placeKeys.ts); the address is then rewritten.
    const found = step(framePlace(want.place) ?? placeAlias(want.place), satOpened)
    if (!found.done) return // its data is still arriving
    pending.current = null
    const { selected: now, tab: current } = latest.current
    if (found.key === null) {
      syncAddress(now, current, true) // an unknown place: say what is shown instead
      return
    }
    const key = found.key
    const tabId = resolveTab(stopForKey(key), want.tab).id
    // After this commit's effects, not in them: this component's effects run before the page's,
    // and the page hands newly loaded data (a dwarf planet, a comet) to the renderer in one of
    // those. Flying to the object before that finds nothing to fly to.
    queueMicrotask(() => {
      useDestination.getState().setTab(key, tabId)
      if (latest.current.selected !== key) latest.current.select(key)
      syncAddress(key, tabId, true)
    })
  }, [seq, ready, step])

  // The Earth stop's markers and arrival size (#283); nothing until Earth is chosen. The Today hub
  // (#287) is home's own: it shows while no object is chosen and the address names no place, so it
  // is never beside a destination panel; its scene layer (the news pulse and the Deep Space
  // Network lines) is on the renderer only then too, so a stop's own view is not ringed.
  const params = useSyncExternalStore(
    subscribeLocation,
    () => readLocation().params,
    () => '',
  )
  const openingOver = useDock((s) => s.openingOver)
  // Not over the opening sweep's clear stage (it would only slow it), and only with a place unnamed.
  const atHome = openingOver && selected === null && parseDestination(params).place === null
  return (
    <>
      <EarthStopHost renderer={renderer} selected={selected} tab={tab} />
      {/* Only with a 3D view up: a pick flies there, and over the "lost its graphics" notice or the
          WebGL message the hub would cover the Restart button. */}
      {atHome && renderer && <TodayHome renderer={renderer} approaches={approaches} />}
    </>
  )
}

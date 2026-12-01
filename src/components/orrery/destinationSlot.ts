import type { ComponentType, LazyExoticComponent, ReactNode } from 'react'

import type { OrreryApproach } from '@/schemas/orreryNeo'
import type { Reentry } from '@/schemas/spaceTrack'

import type { CatalogItem } from './catalog'
import type { InspectorFrame } from './Inspector'
import type { FocusStep } from './linkFocus'
import type { SatBrowserProps } from './SatBrowser'
import type { SatToggles } from './satToggles'
import type { OrreryRenderer, SatViewState } from './three/OrreryRenderer'

/**
 * What the Earth orbit stop's Satellites tab needs from the page (#284): the satellite switches
 * and what is loaded, as the page's own Earth orbit controls get them. Built once per change
 * (the page memoises it), so a hook can depend on it.
 */
export interface SatPanelInputs {
  state: SatViewState | null
  toggles: SatToggles
  onToggles: (t: SatToggles) => void
  /** Space-Track's re-entries within the week, soonest first (the page's own list). */
  reentries: readonly Reentry[]
  reentryNames: Readonly<Record<string, string>>
  /** Space-Track's catalogue answered (re-entry predictions can be listed). */
  reentriesAvailable: boolean
  select: (key: string) => void
  openOrbit: () => void
  /** The page's own lazy satellite browser (see `LazySatBrowser` in SatControls). */
  Browser: LazyExoticComponent<ComponentType<SatBrowserProps>>
}

/** What the page tells the destination address (#281): the selection, and how to change it. */
export interface DestinationAddressProps {
  /** The chosen object's scene key, or null. */
  selected: string | null
  /** Chooses an object as a click on it does: flies to it and opens its panel. */
  select: (key: string) => void
  /** Deselects. */
  clear: () => void
  /**
   * Takes the camera back to the home view (a flight; a cut under reduced motion), unless the
   * visitor has chosen another view since the pick. Called when a stop is left for home (#304).
   */
  home: () => void
  /**
   * One step of finding the object an address's place names (`earth` is `Earth`, `pluto`,
   * `sat:25544`): it asks for data the catalog lacks and says whether it can answer yet, as a
   * shared orrery link does. Call it again whenever it changes, until it is done; `satOpened` is
   * the caller's flag, kept between calls. A done step with no key means the place is unknown.
   */
  step: (place: string, satOpened: { current: boolean }) => FocusStep
  /** The 3D view is up, so a selection flies there. Nothing is applied before it. */
  ready: boolean
  /** The 3D view, for what a destination draws on it (the Earth stop's markers, #283). */
  renderer: OrreryRenderer | null
  /** The satellite browser's inputs, for the Earth orbit stop (#284). */
  sats: SatPanelInputs
  /**
   * This fortnight's close approaches, as the page loaded them (JPL CAD and Horizons), for the
   * Near Earth stop's list (#286). Handed over so the preview does not fetch `orrery-neo` itself.
   */
  approaches: readonly OrreryApproach[]
}

/**
 * What the page hands the redesign's corner chrome (#288). The page's own pieces come in as
 * elements, so their code stays in the orrery's chunk: the preview's chunk never imports the
 * search box, the clock store or the catalog by value (a second importer would split them onto
 * a file the classic `/orrery/` also fetches, #284).
 */
export interface DestinationChromeProps {
  /** The orrery's own Find box (the same combobox the control rail carries). */
  find: ReactNode
  /** The page's Controls and Guide buttons, which open the rail's panel and the guide. */
  actions: ReactNode
  /** What Find can find: Following names its places from this. */
  items: readonly CatalogItem[]
  /** The simulated moment, refreshed once a second, and whether it is the real one. */
  simMs: number
  realTime: boolean
  /** The chosen object's scene key, or null at home: the stop the LIVE light judges. */
  selected: string | null
  /** The 3D view, for the pause-motion control (#294); null until it is up. */
  renderer: OrreryRenderer | null
}

/**
 * The redesign's destination panel (#281, ADR 0040), passed to the page by the preview home.
 * Its code lives in `src/next/destination/`; the page only holds these slots, so the
 * classic `/orrery/` and a default visitor carry none of it.
 */
export interface DestinationSlot {
  /** Drawn round the Inspector's facts in place of today's drawer. */
  Frame: InspectorFrame
  /** Renders nothing: keeps the selection and the address in step. */
  Address: ComponentType<DestinationAddressProps>
  /** The corners of the stage (#288): wordmark, Find, Following, the clock and the buttons. */
  Chrome: ComponentType<DestinationChromeProps>
}

import { useEffect } from 'react'
import { create } from 'zustand'

import type { SatPanelInputs } from '@/components/orrery/destinationSlot'
import type { SatBrowserProps } from '@/components/orrery/SatBrowser'
import type { SatToggles } from '@/components/orrery/satToggles'
import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'

import { isSatPlace } from './orbitPlace'

/** What the satellite browser is given in the Earth orbit stop's Satellites tab (#284). */
export interface SatPanelValue {
  /** The page's own lazy browser: see `LazySatBrowser`. */
  Browser: SatPanelInputs['Browser']
  browse: Omit<SatBrowserProps, 'toggles' | 'onToggles'>
  toggles: SatToggles
  onToggles: (t: SatToggles) => void
}

interface SatPanelState {
  value: SatPanelValue | null
  set: (value: SatPanelValue | null) => void
}

/** Never persisted: the page owns the switches; this only hands them to the tab. */
export const useSatPanel = create<SatPanelState>((set) => ({
  value: null,
  set: (value) => {
    set({ value })
  },
}))

const NO_GROUP_STATES = {}

/**
 * Keeps the store in step with the page while a satellite is chosen, and empties it otherwise,
 * so the page does no extra work for a visitor who is not in Earth orbit.
 */
export function useSatPanelSync(
  selected: string | null,
  renderer: OrreryRenderer | null,
  sats: SatPanelInputs,
): void {
  const inOrbit = selected !== null && isSatPlace(selected)
  useEffect(() => {
    if (!inOrbit) {
      useSatPanel.getState().set(null)
      return
    }
    useSatPanel.getState().set({
      Browser: sats.Browser,
      browse: {
        field: renderer && sats.state ? renderer.satField() : null,
        groups: sats.state?.groups ?? NO_GROUP_STATES,
        reentries: sats.reentries,
        reentryNames: sats.reentryNames,
        reentriesAvailable: sats.reentriesAvailable,
        onChoose: sats.select,
        onOpenOrbit: sats.openOrbit,
      },
      toggles: sats.toggles,
      onToggles: sats.onToggles,
    })
    return () => {
      useSatPanel.getState().set(null)
    }
  }, [inOrbit, renderer, sats])
}

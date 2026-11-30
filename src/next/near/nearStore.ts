import { useEffect } from 'react'
import { create } from 'zustand'

import type { OrreryApproach } from '@/schemas/orreryNeo'

import { isNearEarthKey } from '../destination/placeKeys'

interface NearState {
  /** This fortnight's close approaches, as the orrery page loaded them. Empty while not open. */
  approaches: readonly OrreryApproach[]
  /** Chooses an approach as a click on it does (flies to it). Null while not open. */
  select: ((key: string) => void) | null
  set: (value: Pick<NearState, 'approaches' | 'select'>) => void
}

const NONE: readonly OrreryApproach[] = []

/** Never persisted: the page owns the data; this only hands it to the Near Earth tabs. */
export const useNear = create<NearState>((set) => ({
  approaches: NONE,
  select: null,
  set: (value) => {
    set(value)
  },
}))

/**
 * Keeps the store in step with the page while a Near Earth object is chosen, and empties it
 * otherwise, so the page does no extra work for a visitor who is elsewhere (as `useSatPanelSync`).
 */
export function useNearSync(
  selected: string | null,
  approaches: readonly OrreryApproach[],
  select: (key: string) => void,
): void {
  const open = selected !== null && isNearEarthKey(selected)
  useEffect(() => {
    if (!open) {
      useNear.getState().set({ approaches: NONE, select: null })
      return
    }
    useNear.getState().set({ approaches, select })
    return () => {
      useNear.getState().set({ approaches: NONE, select: null })
    }
  }, [open, approaches, select])
}

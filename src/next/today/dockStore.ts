import { create } from 'zustand'

/**
 * What the home hands the Today hub (#287), which the destination address draws inside the
 * orrery's stage, out of the home's own reach:
 *
 * - `openingOver`: the opening sweep (#280) has ended or was skipped. The sweep runs over a clear
 *   stage, so the hub and its scene layer are not mounted until then: they would only slow it.
 *
 * (It also held the element the hub portaled into on a phone, a block under the stage. #288 took
 * that block away: the hub is a sheet raised from a handle now.)
 */
interface DockState {
  openingOver: boolean
  setOpeningOver: (over: boolean) => void
}

export const useDock = create<DockState>((set) => ({
  openingOver: false,
  setOpeningOver: (openingOver) => {
    set({ openingOver })
  },
}))

import { create } from 'zustand'

/**
 * What the home hands the Today hub (#287), which the destination address draws inside the
 * orrery's stage, out of the home's own reach:
 *
 * - `openingOver`: the opening sweep (#280) has ended or was skipped. The sweep runs over a clear
 *   stage, so the hub and its scene layer are not mounted until then: they would only slow it.
 * - `sheetRaised`: the phone's Today sheet is up. The corner block steps aside to one row while a
 *   sheet is up (#291), so it reads this.
 *
 * (It also held the element the hub portaled into on a phone, a block under the stage. #288 took
 * that block away: the hub is a sheet raised from a handle now.)
 */
interface DockState {
  openingOver: boolean
  setOpeningOver: (over: boolean) => void
  sheetRaised: boolean
  setSheetRaised: (raised: boolean) => void
}

export const useDock = create<DockState>((set) => ({
  sheetRaised: false,
  setSheetRaised: (sheetRaised) => {
    set({ sheetRaised })
  },
  openingOver: false,
  setOpeningOver: (openingOver) => {
    set({ openingOver })
  },
}))

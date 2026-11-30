import { create } from 'zustand'

/**
 * What the home hands the Today hub (#287), which the destination address draws inside the
 * orrery's stage, out of the home's own reach:
 *
 * - `el`: where the hub sits on a phone, a block under the orrery in the page's own flow (the hub
 *   portals into it). Null until the home has mounted it.
 * - `openingOver`: the opening sweep (#280) has ended or was skipped. The sweep runs over a clear
 *   stage, so the hub and its scene layer are not mounted until then: they would only slow it.
 */
interface DockState {
  el: HTMLElement | null
  openingOver: boolean
  set: (el: HTMLElement | null) => void
  setOpeningOver: (over: boolean) => void
}

export const useDock = create<DockState>((set) => ({
  el: null,
  openingOver: false,
  set: (el) => {
    set({ el })
  },
  setOpeningOver: (openingOver) => {
    set({ openingOver })
  },
}))

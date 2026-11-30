import { create } from 'zustand'

/**
 * Whether About is open (#288). Two places open it, the corner button and the footer's "Sources"
 * link, and the dialog itself is drawn by the home (outside the stage's clipped box), so the
 * state is shared rather than lifted through the orrery page.
 */
interface AboutState {
  open: boolean
  show: () => void
  hide: () => void
}

export const useAbout = create<AboutState>((set) => ({
  open: false,
  show: () => {
    set({ open: true })
  },
  hide: () => {
    set({ open: false })
  },
}))

import { create } from 'zustand'

/**
 * What the destination panel shows about the chosen object (#281): its tab, and whether it is
 * expanded. Both belong to one object (`at`): choosing another starts it at its first tab,
 * collapsed, without anything having to reset them. Never persisted; the address carries the tab.
 */
interface DestinationState {
  at: string | null
  tab: string | null
  expanded: boolean
  setTab: (at: string, tab: string) => void
  setExpanded: (at: string, expanded: boolean) => void
  /** The panel for `at` closed: forget its tab and expansion, so choosing it again starts fresh. */
  reset: (at: string) => void
}

export const useDestination = create<DestinationState>((set) => ({
  at: null,
  tab: null,
  expanded: false,
  setTab: (at, tab) => {
    set((s) => ({ at, tab, expanded: s.at === at ? s.expanded : false }))
  },
  setExpanded: (at, expanded) => {
    set((s) => ({ at, expanded, tab: s.at === at ? s.tab : null }))
  },
  reset: (at) => {
    set((s) => (s.at === at ? { at: null, tab: null, expanded: false } : {}))
  },
}))

/**
 * Whether the open panel is expanded, whichever object it is for: for a stop that serves many
 * objects (every satellite, every close approach), where the one that is open is the one asked.
 */
export const useAnyExpanded = (): boolean => useDestination((s) => s.expanded && s.at !== null)

/** Whether the panel for `at` is expanded now, for a tab that shows more when it is. */
export const useExpanded = (at: string): boolean => useDestination((s) => s.at === at && s.expanded)

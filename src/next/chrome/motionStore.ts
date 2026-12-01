import { create } from 'zustand'

/**
 * The visitor's pause for the preview's looping motion (#294, WCAG 2.2.2): the camera drift and
 * the news pulse. It is kept in this browser, so a visitor who stopped the motion does not have
 * to stop it on every visit. Storage is guarded like Follow's: a blocked store means the pause
 * lasts for the visit.
 */

export const MOTION_PAUSED_KEY = 'observatory.next.motion-paused.v1'

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readPaused(): boolean {
  try {
    return storage()?.getItem(MOTION_PAUSED_KEY) === '1'
  } catch {
    return false
  }
}

function writePaused(paused: boolean): void {
  try {
    if (paused) storage()?.setItem(MOTION_PAUSED_KEY, '1')
    else storage()?.removeItem(MOTION_PAUSED_KEY)
  } catch {
    // Storage is full or blocked: the pause still holds until the page closes.
  }
}

interface MotionState {
  paused: boolean
  toggle: () => void
}

export const useMotion = create<MotionState>((set, get) => ({
  paused: readPaused(),
  toggle: () => {
    const next = !get().paused
    set({ paused: next })
    writePaused(next)
  },
}))

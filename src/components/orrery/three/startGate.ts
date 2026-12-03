/**
 * A start that can be held back (#333). The renderer's live Sun image is not needed for the first
 * frame, so on the preview home it is asked for only after the poster lifts: the page holds the
 * gate while the poster is up and releases it when it lifts. With no hold it is a plain call, so
 * the default site starts the image exactly as before.
 */
export interface StartGate {
  /** Run `start` now, or once the hold ends. */
  request: () => void
  /** Hold (true) or release (false) a start; releasing runs one that was asked for. */
  hold: (held: boolean) => void
  /** Forget a start that was asked for and not yet run (the canvas was detached). */
  cancel: () => void
}

export function createStartGate(start: () => void): StartGate {
  let held = false
  let wanted = false
  return {
    request() {
      wanted = true
      if (!held) start()
    },
    hold(next) {
      held = next
      if (!held && wanted) start()
    },
    cancel() {
      wanted = false
    },
  }
}

/**
 * The view inset eases; it does not cut (#394, ADR 0040 addendum 2026-12-05).
 *
 * `setViewInset` is told the free stage's margins (right, bottom, top) by the page's
 * ResizeObserver, in the frame the panel opens, grows (Expand) or becomes a sheet. The renderer
 * shifts its projection window by them (`camera.setViewOffset`), so applying the new inset at once
 * moved a landed body 228 px sideways at 1440 px in a single frame. The inset the renderer
 * *draws with* now runs from what it drew to what it was asked for over INSET_EASE_MS; the inset
 * it was asked for (`OrreryRenderer.inset`) is untouched, so every refit still plans for the end.
 *
 * Pure: no three, no DOM, no clock of its own (the caller passes ms), so it is tested alone.
 */

export interface Inset {
  readonly right: number
  readonly bottom: number
  readonly top: number
}

/**
 * How long the projection offset takes. It is the destination panel's own slide-in
 * (`panel-in-side`, 320 ms in destination.module.css), so the body moves aside as the panel
 * arrives; and it is far inside the ship's turn (SHIP_TURN_MS 900) and the stop refit's 0.9 s
 * blend (ADR 0040), which it runs under, so it never outlasts the camera move it accompanies.
 */
export const INSET_EASE_MS = 320

/**
 * The longest frame the ease advances by, as MAX_DAMPING_DT_MS does for the drag's glide: a slow
 * frame (a busy machine, a tab coming back) moves it a bounded step, not a jump, and the ease
 * then lasts longer than INSET_EASE_MS in wall time. At 50 ms the first step is 29 percent of the
 * travel at most.
 */
export const MAX_INSET_STEP_MS = 50

/** Ease-out: the body leaves quickly with the panel and settles. Quad, not cubic: a cubic's first frame is 3x the mean speed, a quad's 2x. */
export function easeOutQuad(t: number): number {
  const c = Math.min(Math.max(t, 0), 1)
  return 1 - (1 - c) * (1 - c)
}

const same = (a: Inset, b: Inset): boolean =>
  a.right === b.right && a.bottom === b.bottom && a.top === b.top

const mix = (a: number, b: number, k: number): number => a + (b - a) * k

export class InsetEase {
  private from: Inset
  private to: Inset
  private shown: Inset
  /** Eased time so far, ms (frames counted at most MAX_INSET_STEP_MS each). */
  private elapsed = 0
  private last = 0
  private moving = false

  constructor(initial: Inset) {
    this.from = initial
    this.to = initial
    this.shown = initial
  }

  /** The inset to draw with now. */
  get value(): Inset {
    return this.shown
  }

  /**
   * Aim at `next` from what is drawn now (a change part way continues from there, never from the
   * old target). `instant` (reduced motion) lands on it at once.
   */
  retarget(next: Inset, nowMs: number, instant: boolean): void {
    if (same(next, this.to)) return
    // Already drawn there (an ease that came back to it): nothing to move.
    if (same(next, this.shown)) {
      this.to = next
      this.cut()
      return
    }
    this.to = next
    if (instant) {
      this.cut()
      return
    }
    this.from = this.shown
    this.elapsed = 0
    this.last = nowMs
    this.moving = true
  }

  /** Land on the target at once: a window resize, or reduced motion switched on. */
  cut(): void {
    this.from = this.to
    this.shown = this.to
    this.moving = false
  }

  /**
   * Move to where the ease is at `nowMs`. True when the drawn inset changed (the caller applies it
   * and draws); the last step, onto the target, answers true once, then false.
   */
  step(nowMs: number): boolean {
    if (!this.moving) return false
    // requestAnimationFrame's timestamp is the frame's start, which can precede the performance.now()
    // the change was stamped with: a negative gap counts as none, so the first frame holds the start.
    this.elapsed += Math.min(Math.max(nowMs - this.last, 0), MAX_INSET_STEP_MS)
    this.last = Math.max(this.last, nowMs)
    const t = this.elapsed / INSET_EASE_MS
    if (t >= 1) {
      this.cut()
      return true
    }
    const k = easeOutQuad(t)
    this.shown = {
      right: mix(this.from.right, this.to.right, k),
      bottom: mix(this.from.bottom, this.to.bottom, k),
      top: mix(this.from.top, this.to.top, k),
    }
    return true
  }
}

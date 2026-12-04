/**
 * OrbitControls damping by elapsed time, not by update() call (#275).
 *
 * three's OrbitControls applies `dampingFactor` once per update(): it adds `delta * f` to the
 * camera and keeps `delta * (1 - f)` for next time. The loops call update() once per drawn frame,
 * so a fixed factor made a flick's glide half as long on a 120 Hz screen as on a 60 Hz one. The
 * 60 Hz feel is the designed one. A step of dt ms gets f = 1 - (1 - f60)^(dt / (1000/60)), so the
 * leftover motion after t ms is (1 - f60)^(t / (1000/60)) at any frame rate; and because each
 * update moves the camera by exactly what it takes off the leftover, the travel matches too.
 * Proof: tests/unit/orrery-frame-damping.test.ts (a flick through the real OrbitControls).
 */

/** The damping the orrery and the Look closer view were designed with, per 60 Hz frame. */
export const ORBIT_DAMPING_60 = 0.08

/** The longest frame timed as it really was; longer ones count as one 60 Hz frame. */
export const MAX_DAMPING_DT_MS = 50

const FRAME_60_MS = 1000 / 60

/** The damping factor for one update `dtMs` after the last, from the per-60-Hz-frame `base60`. */
export function frameDamping(base60: number, dtMs: number): number {
  const dt = Math.min(Math.max(dtMs, 0), MAX_DAMPING_DT_MS)
  return 1 - (1 - base60) ** (dt / FRAME_60_MS)
}

/**
 * Times the loop's update() calls. Never answers 0: with a factor of 0 update() reports no change
 * and the loop would stop with the glide still pending. No previous frame, a dt that is not a
 * positive number, or a gap past MAX_DAMPING_DT_MS (the loop was idle, or the tab was hidden) gets
 * one 60 Hz step, today's first step after input, not a capped long one.
 */
export class DampingClock {
  private last: number | null = null
  private readonly base60: number

  constructor(base60: number) {
    this.base60 = base60
  }

  /** The factor for the loop's update() at `now` (a requestAnimationFrame timestamp, ms). */
  factorAt(now: number): number {
    const dt = this.last === null ? Number.NaN : now - this.last
    this.last = now
    if (!(dt > 0) || dt > MAX_DAMPING_DT_MS) return this.base60
    return frameDamping(this.base60, dt)
  }
}

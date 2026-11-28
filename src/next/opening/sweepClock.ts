/**
 * The opening sweep's clock (#280, ADR 0040): sim time over a wall-clock run, a monotone cubic
 * (Fritsch-Carlson) through keyframes of wall fraction and sim time. It lands on the wall clock
 * at the end with zero speed on the curve, so the sweep settles into real time.
 *
 * Pure: the caller passes the wall moment it started and how long it has run, so there is no
 * hidden clock to fake in a test. No imports.
 */

/** A keyframe: the wall fraction (0 to 1) and the sim ms there, given the end moment (the wall
 * clock when the sweep finishes) for keys that sit "a year before now". */
export type SweepKey = readonly [number, (endMs: number) => number]

export interface SweepClock {
  /** The wall clock (epoch ms) at the moment the sweep finishes. */
  readonly endMs: number
  /** Sim epoch ms after `elapsedMs` of wall time: never past the wall clock. */
  sim(elapsedMs: number): number
  /** Sim ms per wall second after `elapsedMs`: 1000 once it is on the wall clock. */
  rate(elapsedMs: number): number
  /** The curve itself before the wall clamp, at wall fraction `u`: sim ms and ms per unit u. */
  curve(u: number): { value: number; slope: number }
  done(elapsedMs: number): boolean
}

export function createSweepClock(
  keys: readonly SweepKey[],
  durMs: number,
  startWallMs: number,
): SweepClock {
  const n = keys.length
  if (!(durMs > 0)) throw new RangeError('sweep duration must be positive')
  if (n < 2) throw new RangeError('a sweep needs at least two keys')
  const xs = keys.map((k) => k[0])
  if (xs[0] !== 0 || xs[n - 1] !== 1) throw new RangeError('keys must run from 0 to 1')
  for (let i = 1; i < n; i += 1) {
    if ((xs[i] ?? 0) <= (xs[i - 1] ?? 0)) throw new RangeError('keys must be increasing')
  }
  const endMs = startWallMs + durMs
  const ys = keys.map((k) => k[1](endMs))
  for (let i = 1; i < n; i += 1) {
    if ((ys[i] ?? 0) < (ys[i - 1] ?? 0)) throw new RangeError('sim time must not run backwards')
  }

  // Secant slopes, then Fritsch-Carlson tangents: zero at the last key (so it settles) and
  // clipped so no segment overshoots.
  const d: number[] = []
  for (let i = 0; i < n - 1; i += 1) {
    d.push(((ys[i + 1] ?? 0) - (ys[i] ?? 0)) / ((xs[i + 1] ?? 1) - (xs[i] ?? 0)))
  }
  const m = xs.map((_, i) =>
    i === 0 ? (d[0] ?? 0) : i === n - 1 ? 0 : ((d[i - 1] ?? 0) + (d[i] ?? 0)) / 2,
  )
  for (let i = 0; i < n - 1; i += 1) {
    const di = d[i] ?? 0
    if (di === 0) {
      m[i] = 0
      m[i + 1] = 0
      continue
    }
    const a = (m[i] ?? 0) / di
    const b = (m[i + 1] ?? 0) / di
    const s = a * a + b * b
    if (s > 9) {
      const t = 3 / Math.sqrt(s)
      m[i] = t * a * di
      m[i + 1] = t * b * di
    }
  }

  const curve = (x: number) => {
    const u = Math.min(1, Math.max(0, x))
    let i = 0
    while (i < n - 2 && u > (xs[i + 1] ?? 1)) i += 1
    const x0 = xs[i] ?? 0
    const h = (xs[i + 1] ?? 1) - x0
    const t = (u - x0) / h
    const t2 = t * t
    const t3 = t2 * t
    const y0 = ys[i] ?? 0
    const y1 = ys[i + 1] ?? 0
    const m0 = m[i] ?? 0
    const m1 = m[i + 1] ?? 0
    const value =
      (2 * t3 - 3 * t2 + 1) * y0 +
      (t3 - 2 * t2 + t) * h * m0 +
      (-2 * t3 + 3 * t2) * y1 +
      (t3 - t2) * h * m1
    const slope =
      ((6 * t2 - 6 * t) * y0 +
        (3 * t2 - 4 * t + 1) * h * m0 +
        (-6 * t2 + 6 * t) * y1 +
        (3 * t2 - 2 * t) * h * m1) /
      h
    return { value, slope }
  }

  return {
    endMs,
    curve,
    sim(elapsedMs) {
      const wall = startWallMs + elapsedMs
      if (elapsedMs >= durMs) return wall
      // Zero speed at the end of the curve against a wall clock that keeps moving: the curve would
      // sit a little ahead of "now" for the last instants, so the wall clock is the ceiling.
      return Math.min(curve(elapsedMs / durMs).value, wall)
    },
    rate(elapsedMs) {
      if (elapsedMs >= durMs) return 1000
      const { value, slope } = curve(elapsedMs / durMs)
      if (value >= startWallMs + elapsedMs) return 1000
      return (slope / durMs) * 1000
    },
    done: (elapsedMs) => elapsedMs >= durMs,
  }
}

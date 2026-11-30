import type { FocusPreset } from './framing'

/**
 * How a pick arrives in the redesign preview (#283, #285, #286): a radius on screen in px, or a
 * frame (`FocusPreset`). Pure helpers, so the choice the renderer makes at a pick can be tested
 * without WebGL.
 */
export type Arrival = number | FocusPreset

/** What a pick does: take a frame, fly to a body that big on screen, or nothing special. */
export type ArrivalPlan =
  { kind: 'frame'; preset: FocusPreset } | { kind: 'px'; px: number } | { kind: 'none' }

/** The frame comes first; then a positive radius for any body; anything else is the classic. */
export function arrivalPlan(arrival: Arrival | undefined): ArrivalPlan {
  if (typeof arrival === 'string') return { kind: 'frame', preset: arrival }
  if (typeof arrival === 'number' && arrival > 0) return { kind: 'px', px: arrival }
  return { kind: 'none' }
}

/**
 * A sphere of radius r looks `px` big (radius) from r times this far off: k is the distance, in
 * radii, at which the view's half height holds `px`, and the camera sits sqrt(1 + k squared) out.
 */
export function arrivalFactor(px: number, heightPx: number, fovDeg: number): number {
  const k = heightPx / 2 / (Math.tan(((fovDeg / 2) * Math.PI) / 180) * px)
  return Math.sqrt(1 + k * k)
}

/** The camera distance for a body of radius `r` that should look `px` big. */
export const bodyArrivalDistance = (
  r: number,
  px: number,
  heightPx: number,
  fovDeg: number,
): number => r * arrivalFactor(px, heightPx, fovDeg)

const SOLVE_ITERATIONS = 60

/**
 * The camera distance at which a body looks `px` big when its radius depends on where the camera
 * is (#311): Earth is drawn at its closed radius far off and at the open Earth frame's unit near,
 * so the distance and the radius settle each other. Solves d = radiusAt(d) times the factor by
 * bisection; `radiusAt` grows with d (a body never shrinks as the camera backs off), so d is
 * bracketed by the radius at 0 and by doubling. A radius that ignores the camera is passed as a
 * number and is the plain `bodyArrivalDistance`, with no solving. Where more than one distance
 * holds `px`, any one of them does.
 */
export function arrivalDistance(
  radiusAt: number | ((distance: number) => number),
  px: number,
  heightPx: number,
  fovDeg: number,
): number {
  if (typeof radiusAt === 'number') return bodyArrivalDistance(radiusAt, px, heightPx, fovDeg)
  const factor = arrivalFactor(px, heightPx, fovDeg)
  const gap = (d: number) => factor * radiusAt(d) - d
  let lo = 0
  let hi = factor * radiusAt(0)
  for (let i = 0; i < SOLVE_ITERATIONS && gap(hi) > 0; i += 1) {
    lo = hi
    hi *= 2
  }
  for (let i = 0; i < SOLVE_ITERATIONS; i += 1) {
    const mid = (lo + hi) / 2
    if (gap(mid) > 0) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

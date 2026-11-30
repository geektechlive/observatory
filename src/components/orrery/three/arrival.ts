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

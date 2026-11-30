/**
 * Whether the camera really moved in an OrbitControls update (#310).
 *
 * `controls.update()` answers "changed", and the orrery's loop keeps animating while it does. But
 * with the camera sitting exactly on a distance limit (Mars's arrival is deeper than the nearest
 * the camera may come) update() rebuilds the offset, clamps its length and compares the two floats
 * with `!=`: a one-ulp difference says "changed" on about every other frame, forever, with nothing
 * moving. A real move, even the last of a damped glide, is many orders of magnitude above that.
 */

interface Point {
  readonly x: number
  readonly y: number
  readonly z: number
}

/**
 * Squared distance, scene units: 1e-9 units. The closest camera is Proportional's, about 1e-3
 * units from a body (earthFrame.ts, 10 units/au): there one pixel (900 px tall, 30 degree view,
 * framing.ts) is about 6e-7 units, so this is under a hundredth of a pixel; everywhere else it is
 * far less. Float noise is around 1e-16.
 */
const MOVED_SQ = 1e-18

const distSq = (a: Point, b: Point): number =>
  (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2

/** True when the camera or its target moved by more than float noise. */
export function cameraMoved(
  positionBefore: Point,
  positionAfter: Point,
  targetBefore: Point,
  targetAfter: Point,
): boolean {
  return (
    distSq(positionBefore, positionAfter) > MOVED_SQ || distSq(targetBefore, targetAfter) > MOVED_SQ
  )
}

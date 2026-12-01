/**
 * A body between the camera and the stop must not cover it (#347, ADR 0038). At the Sun stop
 * Venus, drawn big on the line in, sat over the Sun's face as a flat disc; the ship's slow
 * drift (shipDrift.ts) turns the camera round the target, so a body that is clear on arrival
 * crosses the line a few seconds later. The camera is never moved for it (ADR 0038: it keeps
 * the visitor's angle and turns "only when a body sits on that line in", and a drift that
 * swung round a body would be a swing); the body that covers the stop fades out instead, and
 * comes back when it no longer does.
 *
 * Pure: the cover test is geometry and `OccluderFade` is timing, so both are tested without
 * WebGL. The renderer decides when a stop is active and applies the opacity.
 */
import type { Material, Vector3 } from 'three'

/** A drawn body that could stand between the camera and the stop: its centre and radius. */
export interface Occluder {
  readonly position: Vector3
  readonly radius: number
}

/**
 * The target's drawn disc counts this much wider: a body grazing its edge still reads as
 * sitting on it. The caller passes the radius as drawn (the Sun's is its corona's reach).
 */
const COVER_MARGIN = 1.1

/**
 * Whether, from the camera at `target + dir * distance` (`dir` unit, from the target to the
 * camera), `other` covers the target: it is nearer the camera than the target's centre and its
 * disc overlaps the target's. A body the camera sits inside covers it too.
 */
export function targetCovered(
  target: Vector3,
  targetRadius: number,
  dir: Vector3,
  distance: number,
  other: Occluder,
): boolean {
  const camera = target.clone().addScaledVector(dir, distance)
  const toTarget = target.clone().sub(camera)
  const targetRange = toTarget.length()
  if (!(targetRange > 0)) return false
  const axis = toTarget.divideScalar(targetRange)
  const toOther = other.position.clone().sub(camera)
  const range = toOther.length()
  if (range <= other.radius) return true
  // Behind the target's centre (or level with it) hides nothing of it.
  if (toOther.dot(axis) >= targetRange) return false
  const targetAngle = Math.asin(Math.min(1, (targetRadius * COVER_MARGIN) / targetRange))
  const otherAngle = Math.asin(Math.min(1, other.radius / range))
  return toOther.angleTo(axis) < targetAngle + otherAngle
}

/**
 * Draw a material at `opacity`, 1 opaque to 0 gone. Three compiles an opaque material with its
 * alpha fixed at 1 (the OPAQUE define), so crossing 1 recompiles it once (the program is cached
 * after the first time); steps between do not. Below 1 it stops writing depth, so what is behind
 * it shows.
 */
export function applyOpacity(material: Material, opacity: number): void {
  const transparent = opacity < 1
  if (material.transparent !== transparent) {
    material.transparent = transparent
    material.needsUpdate = true
  }
  material.opacity = opacity
  material.depthWrite = !transparent
}

/** A covering body fades out over this long, and back in over the same. */
export const OCCLUDER_FADE_MS = 400

interface Level {
  value: number
  at: number
}

/**
 * Each body's opacity, 1 drawn to 0 gone, easing toward what it should be: gone while it
 * covers the stop, drawn otherwise. `easing` is true only while some fade runs, so the
 * renderer asks for frames only then and the loop stops (#91). Reduced motion cuts.
 */
export class OccluderFade {
  private readonly levels = new Map<string, Level>()
  private readonly running = new Set<string>()

  get easing(): boolean {
    return this.running.size > 0
  }

  step(key: string, covered: boolean, now: number, reducedMotion: boolean): number {
    const to = covered ? 0 : 1
    const level = this.levels.get(key) ?? { value: 1, at: now }
    const dt = Math.max(0, now - level.at)
    const value = reducedMotion
      ? to
      : level.value < to
        ? Math.min(to, level.value + dt / OCCLUDER_FADE_MS)
        : Math.max(to, level.value - dt / OCCLUDER_FADE_MS)
    this.levels.set(key, { value, at: now })
    if (value === to) this.running.delete(key)
    else this.running.add(key)
    return value
  }
}

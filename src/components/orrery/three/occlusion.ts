/**
 * A body between the camera and the stop must not cover it (#347, ADR 0038). At the Sun stop
 * Venus, drawn big on the line in, sat over the Sun's face as a flat disc; the ship's slow
 * drift (shipDrift.ts) turns the camera round the target, so a body that is clear on arrival
 * crosses the line a few seconds later. The camera is never moved for it (ADR 0038: it keeps
 * the visitor's compass side, raised to the stop's arrival elevation since the 2026-11-30
 * addendum, and turns "only when a body sits on that line in", and a drift that
 * swung round a body would be a swing); the body that covers the stop fades out instead, and
 * comes back when it no longer does.
 *
 * Pure: the cover test is geometry and `OccluderFade` is timing, so both are tested without
 * WebGL. The renderer decides when a stop is active and applies the opacity.
 */
import { type Material, type Mesh, type Object3D, type Sprite, Vector3 } from 'three'

const cameraAt = new Vector3()
const axisTo = new Vector3()
const toOtherScratch = new Vector3()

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
  // Scratch vectors: this runs for every candidate every drawn frame, and allocates nothing.
  const camera = cameraAt.copy(target).addScaledVector(dir, distance)
  const toTarget = axisTo.copy(target).sub(camera)
  const targetRange = toTarget.length()
  if (!(targetRange > 0)) return false
  const axis = toTarget.divideScalar(targetRange)
  const toOther = toOtherScratch.copy(other.position).sub(camera)
  const range = toOther.length()
  if (range <= other.radius) return true
  // Behind the target's centre (or level with it) hides nothing of it.
  if (toOther.dot(axis) >= targetRange) return false
  const targetAngle = Math.asin(Math.min(1, (targetRadius * COVER_MARGIN) / targetRange))
  const otherAngle = Math.asin(Math.min(1, other.radius / range))
  return toOther.angleTo(axis) < targetAngle + otherAngle
}

/** The stop and the camera's line to it: where it is, how big it draws, and the view on it. */
export interface Stop {
  readonly position: Vector3
  readonly drawnRadius: number
  /** Unit, from the stop to the camera. */
  readonly dir: Vector3
  readonly distance: number
}

/**
 * Which drawn things cover the stop this frame (#360): planets, moons and craft alike, by key. A
 * moon that names its planet is covered whenever the planet is (a faded planet's moons go with
 * it, or they would hang in the air), wherever the moon itself sits. Parents are tested before
 * their moons. Reused every frame: the set only grows to the number of keys.
 */
export class CoverSet {
  private readonly covering = new Set<string>()

  test(stop: Stop | null, key: string, other: Occluder, parent?: string): boolean {
    const covered =
      stop !== null &&
      ((parent !== undefined && this.covering.has(parent)) ||
        targetCovered(stop.position, stop.drawnRadius, stop.dir, stop.distance, other))
    if (covered) this.covering.add(key)
    else this.covering.delete(key)
    return covered
  }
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

/**
 * Fades one moon or craft without touching the others: they share a material per layer (moons) or
 * per silhouette (craft), so a faded one is given a clone of its own, and gets the shared one back
 * at full strength. The clone is made when a fade starts and freed when it ends; a frame at rest
 * allocates nothing. Never changes `visible`, which the layers own: gone is opacity 0.
 */
export class MeshFades {
  private readonly shared = new WeakMap<Object3D, Material>()

  /** `mesh` drawn at `opacity`; its material is cloned or restored only when that is needed. */
  set(mesh: Mesh | Sprite, opacity: number): void {
    const original = this.shared.get(mesh)
    if (opacity >= 1) {
      if (!original) return
      const own = mesh.material as Material
      mesh.material = original
      own.dispose()
      this.shared.delete(mesh)
      return
    }
    if (!original) {
      this.shared.set(mesh, mesh.material as Material)
      mesh.material = (mesh.material as Material).clone()
    }
    applyOpacity(mesh.material as Material, opacity)
  }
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
    let level = this.levels.get(key)
    if (!level) {
      level = { value: 1, at: now }
      this.levels.set(key, level)
    }
    const dt = Math.max(0, now - level.at)
    const value = reducedMotion
      ? to
      : level.value < to
        ? Math.min(to, level.value + dt / OCCLUDER_FADE_MS)
        : Math.max(to, level.value - dt / OCCLUDER_FADE_MS)
    // Mutated in place: a frame allocates nothing.
    level.value = value
    level.at = now
    if (value === to) this.running.delete(key)
    else this.running.add(key)
    return value
  }
}

import { Vector3 } from 'three'

import type { FocusPreset } from './framing'

/**
 * The angle above the orbit plane a stop is seen from on arrival (#348, ADR 0038 addendum
 * 2026-11-30), the same for every stop. The approved stills show a body from well above its
 * equator and well short of straight down: 40 is the middle of 35 to 45, where the orbits of the
 * other planets run behind the body rather than across it.
 */
export const STOP_ELEVATION_DEG = 40

/** `dir` (from a target to the camera) turned to `deg` above the plane, keeping its compass side. */
export function raiseToElevation(dir: Vector3, deg: number): Vector3 {
  const rad = (deg * Math.PI) / 180
  const flat = Math.hypot(dir.x, dir.z)
  // Straight above or below has no side: come from +z, the home view's own.
  const [sx, sz] = flat > 1e-9 ? [dir.x / flat, dir.z / flat] : [0, 1]
  return new Vector3(sx * Math.cos(rad), Math.sin(rad), sz * Math.cos(rad))
}

const SIDE_STEP_DEG = 10
/**
 * A line in is on the lit side when its angle to the Sun is under 70 degrees (a dot product above
 * this). At a 40 degree elevation the nearest it can come to a Sun in the plane is 40, so the
 * old fallback's 35 degree limit cannot hold for a stop; the sunlit hemisphere is the guarantee.
 */
const LIT_MIN_DOT = Math.cos((70 * Math.PI) / 180)

/**
 * The stop's line in: `dir` lifted to `deg` once, always at that elevation, then the compass side
 * turned by as little as it takes, tried alternately either way in 10 degree steps, to a side
 * that is lit (`toSun`, unit, from the stop to the Sun: the sunlit hemisphere faces the camera)
 * and clear (`isClear`: the Sun's corona is off the stop). The visitor's own side is kept when it
 * is already both (no swing). If lit and clear cannot both hold, lit wins, then clear; if neither
 * can, it is the plain lifted line. The judgement is on the lifted line, so nothing lifted
 * afterwards can undo what was cleared.
 */
export function liftedClearDirection(
  dir: Vector3,
  deg: number,
  isClear: (lifted: Vector3) => boolean,
  toSun?: Vector3,
): Vector3 {
  const lifted = raiseToElevation(dir, deg)
  const isLit = (d: Vector3) => !toSun || d.dot(toSun) > LIT_MIN_DOT
  if (isLit(lifted) && isClear(lifted)) return lifted
  const axis = new Vector3(0, 1, 0)
  const sides: Vector3[] = []
  for (let step = SIDE_STEP_DEG; step <= 180; step += SIDE_STEP_DEG) {
    for (const sign of [1, -1]) {
      sides.push(lifted.clone().applyAxisAngle(axis, sign * ((step * Math.PI) / 180)))
    }
  }
  return (
    sides.find((d) => isLit(d) && isClear(d)) ??
    (isLit(lifted) ? lifted : undefined) ??
    sides.find(isLit) ??
    sides.find(isClear) ??
    lifted
  )
}

/** A direction's angle above the orbit plane (the scene's y is the ecliptic's normal), degrees. */
export function elevationDeg(dir: Vector3): number {
  const len = dir.length()
  return len > 0 ? (Math.asin(dir.y / len) * 180) / Math.PI : 0
}

/**
 * How a pick arrives in the redesign preview (#283, #285, #286): a radius on screen in px, or a
 * frame (`FocusPreset`). Pure helpers, so the choice the renderer makes at a pick can be tested
 * without WebGL.
 */
export type Arrival = number | FocusPreset | HaloArrival

/**
 * What a body draws beyond its disc (#372): a glow that reaches `radii` body radii from the
 * centre (the Sun's corona), drawn on a sprite lifted `lift` body radii toward the camera, so it
 * projects wider than the same reach on the sphere would.
 */
export interface Halo {
  readonly radii: number
  readonly lift: number
}

/** A radius on screen, px, for a body whose glow must stay in the stage as well as its disc. */
export interface HaloArrival {
  readonly px: number
  readonly halo: Halo
}

/** What a pick does: take a frame, fly to a body that big on screen, or nothing special. */
export type ArrivalPlan =
  | { kind: 'frame'; preset: FocusPreset }
  | { kind: 'px'; px: number; halo?: Halo }
  | { kind: 'none' }

/** The frame comes first; then a positive radius for any body; anything else is the classic. */
export function arrivalPlan(arrival: Arrival | undefined): ArrivalPlan {
  if (typeof arrival === 'string') return { kind: 'frame', preset: arrival }
  if (typeof arrival === 'number' && arrival > 0) return { kind: 'px', px: arrival }
  if (typeof arrival === 'object' && arrival.px > 0) {
    return { kind: 'px', px: arrival.px, halo: arrival.halo }
  }
  return { kind: 'none' }
}

/** A stop's disc may fill this share of the stage the panels leave (the rest is its margin). */
export const STOP_FIT_SHARE = 0.9
/** Below this much free stage across or down there is nothing to fit to (a phone's Expand). */
export const STOP_MIN_STAGE_PX = 120

/**
 * The radius, px, a stop may arrive at in the stage the panels leave (#301): the arrival size,
 * unless the disc would not fit the free width or height, then the one that does with a margin.
 * Expand widens the panel to most of the stage (about 390 px left at 1440, against a 200 px
 * radius). It never grows a body. With no stage left (a phone's Expand takes the whole screen)
 * there is nothing to fit to, so the arrival size stands and the camera is left as it was.
 * `inset` is the view inset (the panel's right and bottom, the guide bar's or corner's top);
 * `reserveBottomPx` is the time bar's strip. A body with a `halo` (the Sun's corona, #372) is fitted
 * by what it draws: the largest disc whose glow, not only its disc, stays inside that margin.
 * `view` is the camera's height and field of view, which that projection needs.
 */
export function stopFitPx(
  px: number,
  stage: { readonly width: number; readonly height: number },
  inset: { readonly right: number; readonly bottom: number; readonly top: number },
  reserveBottomPx: number,
  view?: { readonly halo: Halo; readonly heightPx: number; readonly fovDeg: number },
): number {
  const freeWidth = stage.width - inset.right
  const freeHeight = stage.height - Math.max(inset.bottom, reserveBottomPx) - inset.top
  if (freeWidth < STOP_MIN_STAGE_PX || freeHeight < STOP_MIN_STAGE_PX) return px
  const reach = STOP_FIT_SHARE * 0.5 * Math.min(freeWidth, freeHeight)
  if (!view) return Math.min(px, reach)
  const drawn = (disc: number) => haloPx(disc, view.halo, view.heightPx, view.fovDeg)
  if (drawn(px) <= reach) return px
  // The glow grows with the disc: bisect for the disc whose glow just fills the margin.
  let lo = 0
  let hi = px
  for (let i = 0; i < SOLVE_ITERATIONS; i += 1) {
    const mid = (lo + hi) / 2
    if (drawn(mid) > reach) hi = mid
    else lo = mid
  }
  return lo
}

/**
 * The radius, px, a body's halo is drawn at when its disc is `discPx` (#372). The camera stands
 * where the disc looks `discPx` big (`arrivalFactor`); the halo is a flat sprite `lift` radii
 * nearer, `radii` wide from the centre, so it projects at that reach over its own, smaller depth.
 */
export function haloPx(discPx: number, halo: Halo, heightPx: number, fovDeg: number): number {
  // The sprite's depth in radii; at or inside zero the camera is in it and no stage holds it.
  const depth = arrivalFactor(discPx, heightPx, fovDeg) - halo.lift
  const focalPx = heightPx / 2 / Math.tan(((fovDeg / 2) * Math.PI) / 180)
  return depth > 0 ? (halo.radii * focalPx) / depth : Number.POSITIVE_INFINITY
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

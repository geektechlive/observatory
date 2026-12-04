/**
 * The ship camera's flight (#279, ADR 0038 addendum, ADR 0040): "you are a ship with a
 * camera". To a new target it turns to face it where it is, then flies straight in; flying
 * out is the same two legs the other way round (fly straight out, eyes on where you were,
 * then turn to the new view). It never swings round the scene (the owner rejected a 108 to
 * 180 degree swing, 2026-11-20): while the camera moves, its position is a straight line
 * (or, round a body in the way, one gentle arc) and its gaze is held on one point.
 *
 * Pure maths on the same camera + target pair the renderer's `flight` already lerps, so the
 * renderer has one animator: `flight` carries a plan when the style is `ship`.
 */
import { Quaternion, Vector3 } from 'three'

import { rotateAbout } from './shipDrift'

export type FlightStyle = 'classic' | 'ship'

/** `classic` is the pre-flip flight and the option's default; the home (`NextHome`) asks for `ship`. */
export function resolveFlightStyle(style: FlightStyle | undefined): FlightStyle {
  return style === 'ship' ? 'ship' : 'classic'
}

/**
 * Whether a move is a ship flight: a pick or a preset (`pick`) in the ship style, or any move
 * made while a ship plan is still running (an inspector opening mid-flight re-aims the plan; it
 * does not turn it into a classic blend that would drop it).
 */
export function usesShipFlight(style: FlightStyle, pick: boolean, planActive: boolean): boolean {
  return style === 'ship' && (pick || planActive)
}

/**
 * Where a refit's camera goes with the drift's angle so far kept, so opening the inspector
 * during an orbit does not turn the camera back to its pre-drift bearing. Inputs unchanged.
 */
export function refitPose(position: Vector3, target: Vector3, angle: number): Vector3 {
  const out = position.clone()
  rotateAbout(out, target, angle)
  return out
}

export interface ShipPose {
  position: Vector3
  target: Vector3
}

/** A sphere the camera's path must not enter: the Sun's corona, or the body it is leaving. */
export interface Keepout {
  center: Vector3
  radius: number
}

export interface ShipPlan {
  /** In: turn, then fly. Out (the range grows): fly, then turn. */
  order: 'turn-fly' | 'fly-turn'
  from: ShipPose
  to: ShipPose
  turnMs: number
  flyMs: number
  /** A quadratic arc's control point when the straight line met a keepout; else null. */
  control: Vector3 | null
}

/** The approved prototype's timings (2026-11-26): a full turn, the way in, the way out. */
export const SHIP_TURN_MS = 900
export const SHIP_IN_MS = 3400
export const SHIP_OUT_MS = 2800
/** A turn shorter than this is not made; a short one never takes less than SHIP_TURN_MIN_MS. */
const TURN_MIN_RAD = (0.5 * Math.PI) / 180
const SHIP_TURN_MIN_MS = 350
/** Nothing to fly when the camera ends where it began (scene units). */
const NO_TRAVEL = 1e-7
/** How far past a keepout's edge a bent path keeps. */
const KEEPOUT_MARGIN = 1.15

/** The classic flight's ease, so a ship's legs start and stop the same way. */
export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

const unit = (a: Vector3, from: Vector3, out: Vector3): number => {
  out.copy(a).sub(from)
  const len = out.length()
  if (len > 0) out.divideScalar(len)
  return len
}

/** The turn's angle at `pivot` from facing `a` to facing `b`; 0 when either is the pivot. */
function turnAngle(pivot: Vector3, a: Vector3, b: Vector3): number {
  const u = new Vector3()
  const v = new Vector3()
  if (unit(a, pivot, u) === 0 || unit(b, pivot, v) === 0) return 0
  return u.angleTo(v)
}

/** Where the straight leg meets a keepout, as the arc's control point; null when it is clear. */
function bend(from: Vector3, to: Vector3, avoid: readonly Keepout[]): Vector3 | null {
  const seg = to.clone().sub(from)
  const len2 = seg.lengthSq()
  if (len2 === 0) return null
  let worst: { t: number; away: Vector3; need: number } | null = null
  for (const k of avoid) {
    // A keepout round either end is where the camera already is: not this one's to bend.
    if (from.distanceTo(k.center) <= k.radius || to.distanceTo(k.center) <= k.radius) continue
    const t = Math.min(1, Math.max(0, k.center.clone().sub(from).dot(seg) / len2))
    const closest = from.clone().addScaledVector(seg, t)
    const gap = closest.distanceTo(k.center)
    if (gap >= k.radius) continue
    const away = closest.clone().sub(k.center)
    if (away.lengthSq() < 1e-18) {
      // Dead centre: bend over the top (the ecliptic's normal), or sideways for a vertical leg.
      away.set(0, 1, 0).addScaledVector(seg, -seg.y / len2)
      if (away.lengthSq() < 1e-18) away.set(1, 0, 0)
    }
    away.normalize()
    const need = (k.radius - gap) * KEEPOUT_MARGIN
    if (!worst || need > worst.need) worst = { t, away, need }
  }
  // One arc, for the keepout it enters deepest. The renderer passes two (the Sun's corona and the
  // body being left), which are usually far apart (the body is where the flight starts), and an
  // arc round one has not been seen to enter the other (not proven). A path that does is not
  // re-bent: that would need a second control point.
  if (!worst) return null
  // A quadratic arc is offset from its chord by 2t(1-t) times its control's offset.
  const weight =
    2 * Math.min(0.95, Math.max(0.05, worst.t)) * (1 - Math.min(0.95, Math.max(0.05, worst.t)))
  return from
    .clone()
    .addScaledVector(seg, 0.5)
    .addScaledVector(worst.away, worst.need / weight)
}

export function planShipFlight(
  from: ShipPose,
  to: ShipPose,
  avoid: readonly Keepout[] = [],
): ShipPlan {
  const rangeFrom = from.position.distanceTo(from.target)
  const rangeTo = to.position.distanceTo(to.target)
  const order = rangeTo > rangeFrom ? 'fly-turn' : 'turn-fly'
  // The turn happens where the camera is when it is made: here before the flight, there after.
  const angle =
    order === 'turn-fly'
      ? turnAngle(from.position, from.target, to.target)
      : turnAngle(to.position, from.target, to.target)
  const turnMs =
    angle < TURN_MIN_RAD
      ? 0
      : Math.min(SHIP_TURN_MS, Math.max(SHIP_TURN_MIN_MS, (SHIP_TURN_MS * angle) / (Math.PI / 2)))
  const travels = from.position.distanceTo(to.position) > NO_TRAVEL
  const flyMs = !travels ? 0 : order === 'turn-fly' ? SHIP_IN_MS : SHIP_OUT_MS
  return {
    order,
    from,
    to,
    turnMs,
    flyMs,
    control: travels ? bend(from.position, to.position, avoid) : null,
  }
}

export function shipDuration(plan: ShipPlan): number {
  return plan.turnMs + plan.flyMs
}

/**
 * How much of the followed body's motion a flight carries `elapsedMs` into `totalMs` (#295): 0 at
 * the start, so the camera leaves from where it is, and 1 at arrival, so the follow takes over
 * with no jump. The flight's own ease, so it starts and ends at rest like the legs.
 */
export function followWeight(elapsedMs: number, totalMs: number): number {
  if (!(totalMs > 0)) return 1
  return easeInOutCubic(Math.min(1, Math.max(0, elapsedMs / totalMs)))
}

/**
 * The followed body's motion since the flight began (`drawn` less `anchor`, where it was drawn at
 * the pick) times `weight`, written into `out` (#295). Added to the camera and its target alike, a
 * plain translation: it never turns the view. Only where the body has been drawn, never ahead.
 */
export function followedShift(
  anchor: Vector3,
  drawn: Vector3,
  weight: number,
  out: Vector3,
): Vector3 {
  return out.copy(drawn).sub(anchor).multiplyScalar(weight)
}

const qTurn = new Quaternion()
const qStep = new Quaternion()
const qNone = new Quaternion()
const dirFrom = new Vector3()
const dirTo = new Vector3()

/**
 * The gaze while turning in place at `pivot`: the direction slerps from facing `a` to facing
 * `b` and the range changes geometrically, so a turn between near and far targets stays smooth.
 */
function turnAt(pivot: Vector3, a: Vector3, b: Vector3, s: number, out: Vector3): void {
  const r0 = unit(a, pivot, dirFrom)
  const r1 = unit(b, pivot, dirTo)
  if (r0 === 0 || r1 === 0 || s >= 1) {
    out.copy(b)
    return
  }
  qTurn.setFromUnitVectors(dirFrom, dirTo)
  qStep.copy(qNone.identity()).slerp(qTurn, s)
  out
    .copy(dirFrom)
    .applyQuaternion(qStep)
    .multiplyScalar(r0 * (r1 / r0) ** s)
    .add(pivot)
}

const flightAt = (plan: ShipPlan, s: number, out: Vector3): void => {
  const { from, to, control } = plan
  if (!control) {
    out.lerpVectors(from.position, to.position, s)
    return
  }
  const u = 1 - s
  out
    .copy(from.position)
    .multiplyScalar(u * u)
    .addScaledVector(control, 2 * u * s)
    .addScaledVector(to.position, s * s)
}

/**
 * The camera at `elapsedMs` into the plan, written into `out`. True once the plan is over,
 * when `out` is exactly the arrival pose.
 */
export function shipPoseAt(plan: ShipPlan, elapsedMs: number, out: ShipPose): boolean {
  const total = shipDuration(plan)
  if (elapsedMs >= total) {
    out.position.copy(plan.to.position)
    out.target.copy(plan.to.target)
    return true
  }
  const e = Math.max(0, elapsedMs)
  const inward = plan.order === 'turn-fly'
  const turnStart = inward ? 0 : plan.flyMs
  const flyStart = inward ? plan.turnMs : 0
  if (e >= turnStart && e < turnStart + plan.turnMs) {
    // Turning in place: at the start for a flight in, at the end for a flight out.
    const pivot = inward ? plan.from.position : plan.to.position
    out.position.copy(pivot)
    turnAt(
      pivot,
      plan.from.target,
      plan.to.target,
      easeInOutCubic((e - turnStart) / plan.turnMs),
      out.target,
    )
    return false
  }
  // Flying: the gaze is held on the new target going in, on the old one coming out.
  const s = plan.flyMs === 0 ? 1 : easeInOutCubic(Math.min(1, (e - flyStart) / plan.flyMs))
  flightAt(plan, s, out.position)
  out.target.copy(inward ? plan.to.target : plan.from.target)
  return false
}

/**
 * A ship flight carries the followed body's motion (#295). The flight's end is fixed when the
 * visitor picks, and the follow is off while it flies, so with the clock at a day per second the
 * body moved on during the 3.4 to 4.3 s flight and the camera snapped after it on arrival (150 to
 * 500 px, measured on a real GPU). Now the flight adds the body's motion since the pick, weighted
 * from 0 at the start to 1 at arrival, so the follow takes over with no jump. Pure maths, the way
 * the renderer's frame loop uses it: the flight reads where the body was drawn last frame, and
 * the follow (`followShift`) moves the camera to where it is drawn now.
 */
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { followShift } from '@/components/orrery/three/followShift'
import {
  followedShift,
  followWeight,
  planShipFlight,
  shipDuration,
  type ShipPose,
  shipPoseAt,
} from '@/components/orrery/three/shipFlight'

const STEP_MS = 16

const pose = (p: Vector3, t: Vector3): ShipPose => ({ position: p.clone(), target: t.clone() })

/** The home view, and a planet picked from it: the arrival is on the line in, 6 units out. */
const HOME = pose(new Vector3(0, 40, 55), new Vector3(0, 0, 0))
const PLANET = new Vector3(-22, 0, 8)
const ARRIVAL = pose(
  PLANET.clone().addScaledVector(HOME.position.clone().sub(PLANET).normalize(), 6),
  PLANET,
)
/** The planet's motion per frame at a fast clock: about 15 units over a 4.3 s flight. */
const VELOCITY = new Vector3(0.04, 0, -0.03)
const STEP = VELOCITY.length()

interface Frame {
  position: Vector3
  target: Vector3
  landed: boolean
}

/**
 * Frames of a flight to the moving planet and a second after it, as the renderer draws them:
 * `drawnAt(i)` is where the planet is drawn in frame i.
 */
function fly(anchor: Vector3, drawnAt: (frame: number) => Vector3): Frame[] {
  const plan = planShipFlight(HOME, ARRIVAL)
  const total = shipDuration(plan)
  const out = pose(new Vector3(), new Vector3())
  const shift = new Vector3()
  const frames: Frame[] = []
  let landed = false
  const camera = new Vector3()
  const target = new Vector3()
  for (let i = 0; i < Math.ceil(total / STEP_MS) + 60; i += 1) {
    if (!landed) {
      const elapsed = i * STEP_MS
      // The flight branch runs before this frame places the bodies: last frame's drawn place.
      const done = shipPoseAt(plan, elapsed, out)
      followedShift(anchor, drawnAt(Math.max(0, i - 1)), followWeight(elapsed, total), shift)
      camera.copy(out.position).add(shift)
      target.copy(out.target).add(shift)
      landed = done
    }
    // The follow, after the bodies are placed: only once the flight is over.
    if (landed) {
      const move = followShift(drawnAt(i), target)
      if (move) {
        camera.add(move)
        target.copy(drawnAt(i))
      }
    }
    frames.push({ position: camera.clone(), target: target.clone(), landed })
  }
  return frames
}

const moving = (i: number) => PLANET.clone().addScaledVector(VELOCITY, i)

function frameAt(frames: readonly Frame[], i: number): Frame {
  const frame = frames[i]
  if (!frame) throw new Error(`no frame ${String(i)}`)
  return frame
}

describe('a ship flight to a body the fast clock moves (#295)', () => {
  it('lands with no jump: the frame it lands moves the target no more than the body moves', () => {
    const frames = fly(PLANET, moving)
    const at = frames.findIndex((f) => f.landed)
    expect(at).toBeGreaterThan(0)
    const before = frameAt(frames, at - 1)
    const landing = frameAt(frames, at)
    // Without the shift this is the planet's whole motion in the flight, about 270 frames of it.
    // With it, two frames' motion: the flight read last frame's place, the follow reads this one.
    expect(landing.target.distanceTo(before.target)).toBeLessThan(STEP * 2.5)
    // The camera's offset from its target carries on, it does not reset.
    const offsetBefore = before.position.clone().sub(before.target)
    const offsetAt = landing.position.clone().sub(landing.target)
    expect(offsetAt.distanceTo(offsetBefore)).toBeLessThan(STEP * 2.5)
  })

  it('no frame from the end of the turn to a second after landing jumps', () => {
    const plan = planShipFlight(HOME, ARRIVAL)
    const frames = fly(PLANET, moving)
    const from = Math.ceil(plan.turnMs / STEP_MS) + 1
    let worst = 0
    for (let i = from; i < frames.length; i += 1) {
      worst = Math.max(worst, frameAt(frames, i).target.distanceTo(frameAt(frames, i - 1).target))
    }
    // The body's own step (0.05) times the weight, plus the weight's growth times the motion so
    // far. The ease is steepest at mid-flight, 3 per flight length, when the motion so far is
    // about 6.7 units: 3 x 16 / 4300 x 6.7 is about 0.075, so about 0.1 a frame in all.
    expect(worst).toBeLessThan(STEP * 3)
  })

  it('starts where the camera is, even when the body is drawn elsewhere than the pick aimed', () => {
    // Near Earth the pick aims into the frame forced open; the first frames draw it closed. The
    // weight is 0 at the start, so that difference cannot move the camera at the pick.
    const closedBy = new Vector3(3, 0, 0)
    const frames = fly(PLANET, (i) =>
      moving(i).add(closedBy.clone().multiplyScalar(i < 60 ? 1 : 0)),
    )
    expect(frameAt(frames, 0).position.distanceTo(HOME.position)).toBeLessThan(1e-9)
    expect(frameAt(frames, 0).target.distanceTo(HOME.target)).toBeLessThan(1e-9)
    expect(frameAt(frames, 1).position.distanceTo(frameAt(frames, 0).position)).toBeLessThan(
      STEP * 2,
    )
  })

  it('weighs nothing at the start and everything at arrival', () => {
    expect(followWeight(0, 4300)).toBe(0)
    expect(followWeight(4300, 4300)).toBe(1)
    expect(followWeight(9999, 4300)).toBe(1)
    expect(followWeight(0, 0)).toBe(1)
    const shift = followedShift(new Vector3(1, 2, 3), new Vector3(3, 2, 1), 0.5, new Vector3())
    expect(shift.toArray()).toEqual([1, 0, -1])
  })
})

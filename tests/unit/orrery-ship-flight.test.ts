/**
 * The ship camera's flight (#279, ADR 0038 addendum): to a new target the camera first turns
 * to face it where it is, then flies straight in; flying out is the same in reverse, and
 * neither swings round the scene (the owner rejected a 108 to 180 degree swing, 2026-11-20).
 * Pure maths in `shipFlight.ts`, the same style as the follow-focus tests.
 */
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import {
  type Keepout,
  planShipFlight,
  refitPose,
  SHIP_IN_MS,
  SHIP_OUT_MS,
  SHIP_TURN_MS,
  shipDuration,
  type ShipPose,
  shipPoseAt,
  usesShipFlight,
} from '@/components/orrery/three/shipFlight'

const DEG = Math.PI / 180
const STEP_MS = 16

const pose = (p: [number, number, number], t: [number, number, number]): ShipPose => ({
  position: new Vector3(...p),
  target: new Vector3(...t),
})

/** The home view: high over the system, looking at the Sun. */
const HOME = pose([0, 40, 55], [0, 0, 0])
/** Saturn, and the arrival: on the line in from where the camera is, a few units out. */
const SATURN = new Vector3(-22, 0, 8)
const ARRIVE_RANGE = 6
const incoming = HOME.position.clone().sub(SATURN).normalize()
const ARRIVAL = pose(
  SATURN.clone().addScaledVector(incoming, ARRIVE_RANGE).toArray(),
  SATURN.toArray(),
)

function sample(plan: ReturnType<typeof planShipFlight>) {
  const out: { t: number; position: Vector3; target: Vector3 }[] = []
  const total = shipDuration(plan)
  for (let t = 0; t <= total + STEP_MS; t += STEP_MS) {
    const p = pose([0, 0, 0], [0, 0, 0])
    shipPoseAt(plan, Math.min(t, total), p)
    out.push({ t: Math.min(t, total), position: p.position.clone(), target: p.target.clone() })
  }
  return out
}

const heading = (s: { position: Vector3; target: Vector3 }) =>
  s.target.clone().sub(s.position).normalize()

describe('planShipFlight: flying in', () => {
  const plan = planShipFlight(HOME, ARRIVAL)

  it('turns first, then flies, and takes the approved prototype timings', () => {
    expect(plan.order).toBe('turn-fly')
    expect(plan.turnMs).toBeGreaterThan(0)
    expect(plan.turnMs).toBeLessThanOrEqual(SHIP_TURN_MS)
    expect(plan.flyMs).toBe(SHIP_IN_MS)
    expect(shipDuration(plan)).toBe(plan.turnMs + SHIP_IN_MS)
  })

  it('does not move the camera at all while it turns', () => {
    for (const s of sample(plan).filter((x) => x.t <= plan.turnMs)) {
      expect(s.position.distanceTo(HOME.position)).toBeLessThan(1e-9)
    }
  })

  it('converges its heading on the target as the turn ends, before any translation', () => {
    const samples = sample(plan)
    const want = ARRIVAL.target.clone().sub(HOME.position).normalize()
    const turning = samples.filter((x) => x.t <= plan.turnMs)
    const angles = turning.map((s) => heading(s).angleTo(want))
    // Never turns back on itself.
    for (let i = 1; i < angles.length; i++) {
      expect(angles[i] ?? 0).toBeLessThanOrEqual((angles[i - 1] ?? 0) + 1e-9)
    }
    // At the end of the turn the gaze is on the target, and the camera has not moved.
    const end = pose([0, 0, 0], [0, 0, 0])
    shipPoseAt(plan, plan.turnMs, end)
    expect(heading(end).angleTo(want)).toBeLessThan(1e-9)
    expect(end.target.distanceTo(ARRIVAL.target)).toBeLessThan(1e-9)
    expect(end.position.distanceTo(HOME.position)).toBeLessThan(1e-9)
  })

  it('flies straight in: the camera keeps its bearing from the target, never swinging round it', () => {
    const travel = sample(plan).filter((x) => x.t >= plan.turnMs)
    let worst = 0
    for (const s of travel) {
      const bearing = s.position.clone().sub(s.target).normalize()
      worst = Math.max(worst, bearing.angleTo(incoming) / DEG)
    }
    expect(worst).toBeLessThan(2)
  })

  it('sweeps round the scene centre no further than its end points are apart, never back', () => {
    const travel = sample(plan)
    let swept = 0
    for (let i = 1; i < travel.length; i++) {
      const a = (travel[i - 1] as { position: Vector3 }).position
      const b = (travel[i] as { position: Vector3 }).position
      swept += a.angleTo(b)
    }
    expect(swept).toBeLessThanOrEqual(HOME.position.angleTo(ARRIVAL.position) + 1e-6)
  })

  it('ends exactly on the arrival pose', () => {
    const end = pose([0, 0, 0], [0, 0, 0])
    expect(shipPoseAt(plan, shipDuration(plan), end)).toBe(true)
    expect(end.position.distanceTo(ARRIVAL.position)).toBeLessThan(1e-9)
    expect(end.target.distanceTo(ARRIVAL.target)).toBeLessThan(1e-9)
    expect(shipPoseAt(plan, shipDuration(plan) / 2, end)).toBe(false)
  })

  it('the classic arrival on the sunlit side does swing, so the bound above catches a swing', () => {
    // The classic flight lerps position and target to an arrival that can lie on the far side
    // of the target: here 150 degrees round from the line in.
    const swung = incoming
      .clone()
      .applyAxisAngle(new Vector3(0, 1, 0), 150 * DEG)
      .multiplyScalar(ARRIVE_RANGE)
      .add(SATURN)
    let worst = 0
    for (let k = 0; k <= 1; k += 0.01) {
      const p = HOME.position.clone().lerp(swung, k)
      const t = HOME.target.clone().lerp(SATURN, k)
      worst = Math.max(worst, p.sub(t).normalize().angleTo(incoming) / DEG)
    }
    expect(worst).toBeGreaterThan(20)
  })

  it('has no turn to make when already facing the target', () => {
    const facing = pose([0, 0, 30], [0, 0, 0])
    const closer = pose([0, 0, 10], [0, 0, 0])
    const p = planShipFlight(facing, closer)
    expect(p.turnMs).toBe(0)
    expect(p.flyMs).toBeGreaterThan(0)
  })

  it('is a cut when nothing changes', () => {
    expect(shipDuration(planShipFlight(HOME, pose([0, 40, 55], [0, 0, 0])))).toBe(0)
  })
})

describe('planShipFlight: flying out is the mirror image', () => {
  const inward = planShipFlight(HOME, ARRIVAL)
  const outward = planShipFlight(ARRIVAL, HOME)

  it('flies first, keeping its eyes on where it was, then turns at the far end', () => {
    expect(outward.order).toBe('fly-turn')
    expect(outward.flyMs).toBe(SHIP_OUT_MS)
    for (const s of sample(outward).filter((x) => x.t <= outward.flyMs)) {
      expect(s.target.distanceTo(ARRIVAL.target)).toBeLessThan(1e-9)
    }
    for (const s of sample(outward).filter((x) => x.t >= outward.flyMs)) {
      expect(s.position.distanceTo(HOME.position)).toBeLessThan(1e-9)
    }
  })

  it('retraces the flight in, in reverse, at the same fractions of each leg', () => {
    for (const f of [0, 0.1, 0.35, 0.5, 0.8, 1]) {
      const a = pose([0, 0, 0], [0, 0, 0])
      const b = pose([0, 0, 0], [0, 0, 0])
      // The out flight's travel leg at f is the in flight's travel leg at 1 - f.
      shipPoseAt(outward, f * outward.flyMs, a)
      shipPoseAt(inward, inward.turnMs + (1 - f) * inward.flyMs, b)
      expect(a.position.distanceTo(b.position)).toBeLessThan(1e-9)
      expect(a.target.distanceTo(b.target)).toBeLessThan(1e-9)
      // And its turn leg at f is the in flight's turn leg at 1 - f.
      shipPoseAt(outward, outward.flyMs + f * outward.turnMs, a)
      shipPoseAt(inward, (1 - f) * inward.turnMs, b)
      expect(a.position.distanceTo(b.position)).toBeLessThan(1e-9)
      expect(a.target.distanceTo(b.target)).toBeLessThan(1e-9)
    }
  })

  it('never goes through the body it leaves, even after a long orbit put the camera behind it', () => {
    // 170 degrees round Saturn from the line in: the straight way home crosses the planet.
    const behind = SATURN.clone().addScaledVector(incoming, -ARRIVE_RANGE)
    const drifted = pose(behind.toArray(), SATURN.toArray())
    const body: Keepout = { center: SATURN.clone(), radius: ARRIVE_RANGE * 0.5 }
    const minDistance = (plan: ReturnType<typeof planShipFlight>) =>
      Math.min(...sample(plan).map((s) => s.position.distanceTo(body.center)))
    expect(minDistance(planShipFlight(drifted, HOME))).toBeLessThan(body.radius)
    const clear = planShipFlight(drifted, HOME, [body])
    expect(minDistance(clear)).toBeGreaterThanOrEqual(body.radius - 1e-6)
    // The bend is one arc: it still ends exactly on the preset pose.
    const end = pose([0, 0, 0], [0, 0, 0])
    shipPoseAt(clear, shipDuration(clear), end)
    expect(end.position.distanceTo(HOME.position)).toBeLessThan(1e-9)
  })

  it('leaves a path that does not touch a keepout alone', () => {
    const away: Keepout = { center: new Vector3(500, 0, 0), radius: 5 }
    expect(planShipFlight(HOME, ARRIVAL, [away]).control).toBeNull()
  })
})

describe('edge cases (review fixes, #279)', () => {
  const minDistance = (plan: ReturnType<typeof planShipFlight>, c: Vector3) =>
    Math.min(...sample(plan).map((s) => s.position.distanceTo(c)))

  it('turns a full 180 degrees in place without moving, and ends facing the target', () => {
    const behind = planShipFlight(pose([0, 0, 0], [0, 0, -10]), pose([0, 0, 0], [0, 0, 10]))
    // A turn this big takes the longest a turn ever does.
    expect(behind.turnMs).toBe(SHIP_TURN_MS)
    const turn = sample(behind)
    for (const s of turn) {
      expect(s.position.length()).toBeLessThan(1e-9)
      expect(Number.isFinite(s.target.x + s.target.y + s.target.z)).toBe(true)
    }
    const mid = pose([0, 0, 0], [0, 0, 0])
    shipPoseAt(behind, behind.turnMs / 2, mid)
    // Half way round: a right angle from where it began, and from where it is going.
    expect(heading(mid).angleTo(new Vector3(0, 0, -1)) / DEG).toBeCloseTo(90, 0)
    const end = pose([0, 0, 0], [0, 0, 0])
    shipPoseAt(behind, behind.turnMs, end)
    expect(end.target.distanceTo(new Vector3(0, 0, 10))).toBeLessThan(1e-6)
  })

  it('bends round a corona dead ahead on the straight line, over the top', () => {
    const from = pose([-100, 0, 0], [-100, 0, -10])
    const to = pose([100, 0, 0], [100, 0, -10])
    const sun: Keepout = { center: new Vector3(0, 0, 0), radius: 20 }
    const plan = planShipFlight(from, to, [sun])
    expect(plan.control).not.toBeNull()
    expect(plan.control?.y ?? 0).toBeGreaterThan(0)
    expect(minDistance(plan, sun.center)).toBeGreaterThanOrEqual(sun.radius - 1e-6)
  })

  it('bends round a corona on the far side of the target, off the straight line', () => {
    const from = pose([0, 0, 100], [0, 0, 90])
    const to = pose([0, 0, -100], [0, 0, -90])
    const sun: Keepout = { center: new Vector3(2, 0, 0), radius: 15 }
    const plan = planShipFlight(from, to, [sun])
    expect(minDistance(plan, sun.center)).toBeGreaterThanOrEqual(sun.radius - 1e-6)
    const end = pose([0, 0, 0], [0, 0, 0])
    shipPoseAt(plan, shipDuration(plan), end)
    expect(end.position.distanceTo(to.position)).toBeLessThan(1e-9)
  })

  it('a flight interrupted mid-turn can be replanned from where the camera is, with no jump', () => {
    const first = planShipFlight(HOME, ARRIVAL)
    const mid = pose([0, 0, 0], [0, 0, 0])
    shipPoseAt(first, first.turnMs / 2, mid)
    const away = pose([30, 5, -20], [30, 0, -60])
    const second = planShipFlight(
      { position: mid.position.clone(), target: mid.target.clone() },
      away,
    )
    const start = pose([0, 0, 0], [0, 0, 0])
    shipPoseAt(second, 0, start)
    expect(start.position.distanceTo(mid.position)).toBeLessThan(1e-9)
    expect(start.target.distanceTo(mid.target)).toBeLessThan(1e-9)
    const end = pose([0, 0, 0], [0, 0, 0])
    expect(shipPoseAt(second, shipDuration(second), end)).toBe(true)
    expect(end.target.distanceTo(away.target)).toBeLessThan(1e-9)
  })
})

describe('usesShipFlight and refitPose (review fixes, #279)', () => {
  it('a pick flies as a ship in the ship style; a refit does not, unless a plan is in progress', () => {
    expect(usesShipFlight('ship', true, false)).toBe(true)
    expect(usesShipFlight('ship', false, false)).toBe(false)
    expect(usesShipFlight('ship', false, true)).toBe(true)
    expect(usesShipFlight('classic', true, false)).toBe(false)
    expect(usesShipFlight('classic', false, true)).toBe(false)
  })

  it('a refit keeps the drift: the new pose is turned by the angle so far, and nothing is mutated', () => {
    const position = new Vector3(10, 3, 0)
    const target = new Vector3(0, 0, 0)
    const turned = refitPose(position, target, 90 * DEG)
    expect(turned.x).toBeCloseTo(0, 9)
    expect(turned.z).toBeCloseTo(-10, 9)
    expect(turned.y).toBeCloseTo(3, 9)
    expect(position.toArray()).toEqual([10, 3, 0])
    expect(refitPose(position, target, 0).toArray()).toEqual([10, 3, 0])
  })
})

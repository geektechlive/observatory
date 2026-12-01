/**
 * The slow drift (#279): about 1.2 degrees a second round the target on arrival and at home,
 * paused by input, never under reduced motion, and no frame requested unless it is drifting.
 */
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import {
  DRIFT_DEG_PER_S,
  DRIFT_IDLE_MS,
  DRIFT_MAX_DT_MS,
  DRIFT_STEP_MS,
  type DriftGate,
  driftRadians,
  DriftState,
  driftWanted,
  isRealTime,
  LIVE_SLACK_MS,
  rotateAbout,
} from '@/components/orrery/three/shipDrift'

const DEG = Math.PI / 180

const ready: DriftGate = {
  enabled: true,
  reducedMotion: false,
  held: false,
  hidden: false,
  flying: false,
  flyIn: false,
  context: 'arrival',
  realTime: true,
}

describe('the drift rate', () => {
  it('is about 1.2 degrees a second', () => {
    expect(DRIFT_DEG_PER_S).toBeCloseTo(1.2, 5)
    expect(driftRadians(100) / DEG).toBeCloseTo(0.12, 5)
    expect(driftRadians(50) / DEG).toBeCloseTo(0.06, 5)
    // Ten 100 ms steps are one second.
    expect((10 * driftRadians(100)) / DEG).toBeCloseTo(1.2, 5)
  })

  it('does not lurch after a stalled or hidden stretch: one step is capped', () => {
    expect(driftRadians(60_000)).toBeCloseTo(driftRadians(DRIFT_MAX_DT_MS), 12)
    expect(driftRadians(-5)).toBe(0)
  })

  it('turns the camera round the up axis through the target, keeping its range and height', () => {
    const target = new Vector3(5, 2, -3)
    const position = new Vector3(5 + 10, 2 + 4, -3)
    const range = position.distanceTo(target)
    const azimuth = () => Math.atan2(position.z - target.z, position.x - target.x)
    const before = azimuth()
    for (let i = 0; i < 100; i++) rotateAbout(position, target, driftRadians(10))
    // Round the vertical, so the sweep is read in azimuth.
    const swept = Math.abs(azimuth() - before) / DEG
    expect(position.distanceTo(target)).toBeCloseTo(range, 9)
    expect(position.y).toBeCloseTo(6, 9)
    // 100 steps of 10 ms is one second.
    expect(swept).toBeCloseTo(1.2, 3)
  })
})

describe('driftWanted: when the loop may be kept alive for the drift', () => {
  it('runs on arrival, and at home only at real time', () => {
    expect(driftWanted(ready)).toBe(true)
    expect(driftWanted({ ...ready, context: 'home' })).toBe(true)
    expect(driftWanted({ ...ready, context: 'home', realTime: false })).toBe(false)
    // An arrival orbit does not care about the clock.
    expect(driftWanted({ ...ready, realTime: false })).toBe(true)
  })

  it('does not run when it is not asked for, or has no context', () => {
    expect(driftWanted({ ...ready, enabled: false })).toBe(false)
    expect(driftWanted({ ...ready, context: null })).toBe(false)
  })

  it('stops for input, a hidden page and a flight', () => {
    expect(driftWanted({ ...ready, held: true })).toBe(false)
    expect(driftWanted({ ...ready, hidden: true })).toBe(false)
    expect(driftWanted({ ...ready, flying: true })).toBe(false)
    expect(driftWanted({ ...ready, flyIn: true })).toBe(false)
  })

  it('never runs under reduced motion, whatever else is true', () => {
    expect(driftWanted({ ...ready, reducedMotion: true })).toBe(false)
    expect(driftWanted({ ...ready, reducedMotion: true, context: 'home' })).toBe(false)
  })
})

describe('DriftState (review fixes, #279)', () => {
  const gate = {
    flying: false,
    flyIn: false,
    hidden: false,
    context: 'arrival' as const,
    realTime: true,
  }

  it('honours reduced motion switched on while running, and off again', () => {
    const s = new DriftState(true, false, 0)
    expect(s.step(100, gate).wanted).toBe(true)
    s.setReducedMotion(true)
    expect(s.step(200, gate)).toEqual({ wanted: false, rad: 0 })
    s.setReducedMotion(false)
    expect(s.step(300, gate).wanted).toBe(true)
  })

  it('is never wanted when the renderer was not asked to drift', () => {
    expect(new DriftState(false, false, 0).step(100, gate).wanted).toBe(false)
  })

  it('steps no faster than DRIFT_STEP_MS, and by the time that passed', () => {
    const s = new DriftState(true, false, 0)
    expect(s.step(10, gate)).toEqual({ wanted: true, rad: 0 })
    expect(s.step(DRIFT_STEP_MS, gate).rad).toBeCloseTo(driftRadians(DRIFT_STEP_MS), 12)
  })

  it('is held by input until an arrival of any kind, which also clears the angle', () => {
    const s = new DriftState(true, false, 0)
    s.step(100, gate)
    s.hold(150)
    expect(s.step(200, gate).wanted).toBe(false)
    s.arrive(300)
    expect(s.angle).toBe(0)
    expect(s.step(400, gate).wanted).toBe(true)
  })

  it('pauses while the pointer is over a label and resumes when it leaves', () => {
    const s = new DriftState(true, false, 0)
    s.setHover(true)
    expect(s.step(100, gate).wanted).toBe(false)
    s.setHover(false)
    expect(s.step(200, gate).wanted).toBe(true)
  })

  it('stops after DRIFT_IDLE_MS with no input and stays stopped until the next arrival', () => {
    const s = new DriftState(true, false, 0)
    expect(s.step(DRIFT_IDLE_MS - 1, gate).wanted).toBe(true)
    expect(s.step(DRIFT_IDLE_MS + 1, gate).wanted).toBe(false)
    expect(s.step(DRIFT_IDLE_MS + 5000, gate).wanted).toBe(false)
    s.arrive(DRIFT_IDLE_MS + 6000)
    expect(s.step(DRIFT_IDLE_MS + 6100, gate).wanted).toBe(true)
  })

  it('a page coming back into view starts the idle count again', () => {
    const s = new DriftState(true, false, 0)
    s.restart(DRIFT_IDLE_MS * 2)
    expect(s.step(DRIFT_IDLE_MS * 2 + 100, gate).wanted).toBe(true)
  })

  // The visitor's own pause (#294, WCAG 2.2.2): nothing but the control changes it.
  it('a visitor pause survives an arrival, which frees only an input hold', () => {
    const s = new DriftState(true, false, 0)
    s.setPaused(true, 100)
    expect(s.step(200, gate).wanted).toBe(false)
    s.arrive(300)
    expect(s.step(400, gate).wanted).toBe(false)
    expect(s.paused).toBe(true)
  })

  it('a visitor pause survives the idle window and a page coming back into view', () => {
    const s = new DriftState(true, false, 0)
    s.setPaused(true, 0)
    expect(s.step(DRIFT_IDLE_MS + 1, gate).wanted).toBe(false)
    s.restart(DRIFT_IDLE_MS + 2)
    expect(s.step(DRIFT_IDLE_MS + 100, gate).wanted).toBe(false)
  })

  it('resuming also frees an input hold (the press on the button holds it first)', () => {
    const s = new DriftState(true, false, 0)
    s.setPaused(true, 100)
    s.hold(150)
    s.setPaused(false, 200)
    expect(s.paused).toBe(false)
    expect(s.step(200 + DRIFT_STEP_MS, gate).wanted).toBe(true)
  })

  it('resuming does not lurch for the time spent paused', () => {
    const s = new DriftState(true, false, 0)
    s.setPaused(true, 100)
    s.step(60_000, gate)
    s.setPaused(false, 60_000)
    const { rad } = s.step(60_000 + DRIFT_STEP_MS, gate)
    expect(rad).toBeCloseTo(driftRadians(DRIFT_STEP_MS), 12)
  })

  it('keeps its angle inside one turn', () => {
    const s = new DriftState(true, false, 0)
    // 4,000 steps of 100 ms at 1.2 deg/s is 480 degrees: more than a turn if not wrapped.
    for (let i = 1; i <= 4000; i++) {
      s.restart(i * 100 - 100)
      s.step(i * 100, gate)
    }
    expect(s.angle).toBeGreaterThanOrEqual(0)
    expect(s.angle).toBeLessThan(2 * Math.PI)
    expect(s.angle).toBeCloseTo((480 * Math.PI) / 180 - 2 * Math.PI, 3)
  })
})

describe('isRealTime: LIVE at home', () => {
  const wall = 1_800_000_000_000
  it('is a playing 1x clock within a couple of seconds of the wall clock', () => {
    expect(isRealTime({ playing: true, rate: 1 }, wall, wall)).toBe(true)
    expect(isRealTime({ playing: true, rate: 1 }, wall + LIVE_SLACK_MS - 1, wall)).toBe(true)
  })

  it('is not a paused, fast, or scrubbed clock', () => {
    expect(isRealTime({ playing: false, rate: 1 }, wall, wall)).toBe(false)
    expect(isRealTime({ playing: true, rate: 60 }, wall, wall)).toBe(false)
    expect(isRealTime({ playing: true, rate: 1 }, wall - 86_400_000, wall)).toBe(false)
  })
})

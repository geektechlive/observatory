/**
 * The choice a pick makes between a frame, a body that big on screen and the classic framing
 * (#286), as pure arithmetic: no WebGL. The numbers are the renderer's own (FOV 30, height of the
 * stage), so Mars's distance is the one the flight is worked out from.
 */
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import {
  arrivalFactor,
  arrivalPlan,
  bodyArrivalDistance,
  elevationDeg,
  liftedClearDirection,
  raiseToElevation,
  STOP_ELEVATION_DEG,
} from '@/components/orrery/three/arrival'
import { FOV, sunClearOfTarget } from '@/components/orrery/three/framing'

describe('the arrival elevation (#348)', () => {
  const degrees = (d: Vector3) => elevationDeg(d)

  it('is a named angle between 30 and 50 degrees above the orbit plane', () => {
    expect(STOP_ELEVATION_DEG).toBeGreaterThanOrEqual(30)
    expect(STOP_ELEVATION_DEG).toBeLessThanOrEqual(50)
  })

  it('lifts a level line in to the target angle, keeping the side it came from', () => {
    const level = new Vector3(3, 0, 4).normalize()

    const raised = raiseToElevation(level, STOP_ELEVATION_DEG)

    expect(degrees(raised)).toBeCloseTo(STOP_ELEVATION_DEG, 6)
    expect(raised.length()).toBeCloseTo(1, 10)
    // The compass bearing is unchanged: the same x to z ratio.
    expect(raised.x / raised.z).toBeCloseTo(3 / 4, 10)
  })

  it('raises a line that was below the plane to the same angle above it', () => {
    const below = new Vector3(0, -0.5, 1).normalize()

    expect(degrees(raiseToElevation(below, STOP_ELEVATION_DEG))).toBeCloseTo(STOP_ELEVATION_DEG, 6)
  })

  it('keeps the Sun’s corona off the planet on the lifted line, at the same angle', () => {
    // The Sun sits straight behind the planet on the lifted line in: lifting alone would put its
    // corona over the planet, and a fallback that is lifted afterwards would not fix that.
    const target = new Vector3(0, 0, 0)
    const level = new Vector3(1, 0, 0)
    const lifted = raiseToElevation(level, STOP_ELEVATION_DEG)
    const sun = lifted.clone().multiplyScalar(-10)
    const clear = { distance: 3, sunClearance: 1 }
    const isClear = (d: Vector3) => sunClearOfTarget(target, sun, d, clear)
    expect(isClear(lifted)).toBe(false)

    const chosen = liftedClearDirection(level, STOP_ELEVATION_DEG, isClear)

    expect(isClear(chosen)).toBe(true)
    expect(degrees(chosen)).toBeCloseTo(STOP_ELEVATION_DEG, 6)
  })

  describe('the lit side', () => {
    const target = new Vector3(0, 0, 0)
    const toSun = new Vector3(1, 0, 0)
    const sun = toSun.clone().multiplyScalar(10)
    const clear = { distance: 3, sunClearance: 1 }
    const isClear = (d: Vector3) => sunClearOfTarget(target, sun, d, clear)
    const lit = (d: Vector3) => d.dot(toSun)

    it('turns a night-side approach round to the sunlit hemisphere, at the stop elevation', () => {
      const night = new Vector3(-1, 0, 0.2).normalize()

      const chosen = liftedClearDirection(night, STOP_ELEVATION_DEG, isClear, toSun)

      expect(lit(chosen)).toBeGreaterThan(0)
      expect(degrees(chosen)).toBeCloseTo(STOP_ELEVATION_DEG, 6)
      expect(isClear(chosen)).toBe(true)
    })

    it('keeps the visitor’s own side when it is already lit: no swing', () => {
      const side = new Vector3(0.6, 0, 0.8).normalize()

      const chosen = liftedClearDirection(side, STOP_ELEVATION_DEG, isClear, toSun)

      expect(chosen.distanceTo(raiseToElevation(side, STOP_ELEVATION_DEG))).toBeLessThan(1e-12)
    })

    it('is lit and corona-clear when the two pull apart: lift, lit side, then nudge round', () => {
      // Straight sunward and lifted, the corona sits over the planet; the answer nudges round the
      // vertical axis until it is clear and stays on the lit hemisphere.
      const blocked = raiseToElevation(toSun, STOP_ELEVATION_DEG)
      const farSun = blocked.clone().multiplyScalar(-10)
      const blockedClear = (d: Vector3) => sunClearOfTarget(target, farSun, d, clear)
      const sunward = farSun.clone().normalize().multiplyScalar(-1)
      expect(blockedClear(blocked)).toBe(false)

      const chosen = liftedClearDirection(toSun, STOP_ELEVATION_DEG, blockedClear, sunward)

      expect(blockedClear(chosen)).toBe(true)
      expect(chosen.dot(sunward)).toBeGreaterThan(0)
    })
  })

  it('is the plain lifted line when nothing is in the way', () => {
    const level = new Vector3(3, 0, 4).normalize()

    const chosen = liftedClearDirection(level, STOP_ELEVATION_DEG, () => true)

    expect(chosen.distanceTo(raiseToElevation(level, STOP_ELEVATION_DEG))).toBeLessThan(1e-12)
  })

  it('looks down for a line that comes from straight overhead, with some side chosen', () => {
    const overhead = new Vector3(0, 1, 0)

    const raised = raiseToElevation(overhead, STOP_ELEVATION_DEG)

    expect(degrees(raised)).toBeCloseTo(STOP_ELEVATION_DEG, 6)
    expect(Number.isFinite(raised.x + raised.z)).toBe(true)
  })
})

describe('arrivalPlan', () => {
  it('takes a frame first, whatever else is set', () => {
    expect(arrivalPlan('earth')).toEqual({ kind: 'frame', preset: 'earth' })
    expect(arrivalPlan('heliosphere')).toEqual({ kind: 'frame', preset: 'heliosphere' })
  })

  it('takes a positive radius for any body, Mars included', () => {
    expect(arrivalPlan(200)).toEqual({ kind: 'px', px: 200 })
    expect(arrivalPlan(67)).toEqual({ kind: 'px', px: 67 })
  })

  it('is the classic framing for nothing, zero or a negative', () => {
    expect(arrivalPlan(undefined)).toEqual({ kind: 'none' })
    expect(arrivalPlan(0)).toEqual({ kind: 'none' })
    expect(arrivalPlan(-5)).toEqual({ kind: 'none' })
  })
})

describe('the distance for a body that looks px big', () => {
  const HEIGHT = 900

  it('puts the camera at r times sqrt(1 + k squared), k from the half height and the field of view', () => {
    const k = HEIGHT / 2 / (Math.tan(((FOV / 2) * Math.PI) / 180) * 200)
    expect(arrivalFactor(200, HEIGHT, FOV)).toBeCloseTo(Math.sqrt(1 + k * k), 10)
  })

  it('scales with the body’s radius, so Mars (any radius) arrives the size Earth and the Sun do', () => {
    const marsR = 0.0034 // a scene radius: only the ratio matters
    const sunR = 0.5
    const ratio = bodyArrivalDistance(sunR, 200, HEIGHT, FOV) / sunR
    expect(bodyArrivalDistance(marsR, 200, HEIGHT, FOV) / marsR).toBeCloseTo(ratio, 10)
  })

  it('looks the same size at that distance: a sphere of radius r at d spans px on screen', () => {
    const r = 1
    const d = bodyArrivalDistance(r, 200, HEIGHT, FOV)
    // The limb's angle is asin(r/d); the screen holds tan(FOV/2) for half the height.
    const angle = Math.asin(r / d)
    const px = (Math.tan(angle) * HEIGHT) / 2 / Math.tan(((FOV / 2) * Math.PI) / 180)
    expect(px).toBeCloseTo(200, 6)
  })

  it('is closer for a bigger body on screen, and farther for a smaller one', () => {
    expect(bodyArrivalDistance(1, 200, HEIGHT, FOV)).toBeLessThan(
      bodyArrivalDistance(1, 67, HEIGHT, FOV),
    )
  })
})

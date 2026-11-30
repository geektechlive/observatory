/**
 * An arrival by px (#311) sizes the camera for the radius the body will have WHEN the camera
 * is there, not for a radius it has now. Earth's radius depends on the open Earth frame, which
 * in turn depends on how near the camera is, so the distance is solved, not computed. Pure
 * arithmetic: no WebGL.
 */
import { describe, expect, it } from 'vitest'

import { arrivalDistance, bodyArrivalDistance } from '@/components/orrery/three/arrival'
import { FOV } from '@/components/orrery/three/framing'
import { EARTH_FRAME_UNIT, earthRadiusAt } from '@/lib/orrery/earthFrame'

const CLOSED_EARTH = 0.048 // the exaggerated radius the closed frame draws
const TRUE_EARTH = 4.26e-5 // a true-scale radius: 6,371 km at LINEAR_K per au, order of magnitude

/** Radius on screen, px, of a sphere of radius r at distance d. */
function pxAt(r: number, d: number, heightPx: number): number {
  const angle = Math.asin(r / d)
  return (Math.tan(angle) * heightPx) / 2 / Math.tan(((FOV / 2) * Math.PI) / 180)
}

describe('earthRadiusAt', () => {
  it('is the closed radius when the frame cannot open, however near the camera is', () => {
    expect(earthRadiusAt(TRUE_EARTH, 5 * EARTH_FRAME_UNIT, 0)).toBe(TRUE_EARTH)
  })

  it('is the frame unit when the frame can open and the camera is inside it', () => {
    expect(earthRadiusAt(CLOSED_EARTH, 20 * EARTH_FRAME_UNIT, 1)).toBe(EARTH_FRAME_UNIT)
  })

  it('is the closed radius when the frame can open but the camera is far', () => {
    expect(earthRadiusAt(CLOSED_EARTH, 1000 * EARTH_FRAME_UNIT, 1)).toBe(CLOSED_EARTH)
  })
})

describe('arrivalDistance', () => {
  for (const [label, height, px] of [
    ['desktop', 900, 200],
    ['phone', 844, 67],
  ] as const) {
    it(`closed frame (Proportional): Earth's drawn radius is ${px} px on a ${label}`, () => {
      const radiusAt = (d: number) => earthRadiusAt(TRUE_EARTH, d, 0)

      const d = arrivalDistance(radiusAt, px, height, FOV)

      expect(pxAt(radiusAt(d), d, height)).toBeCloseTo(px, 3)
    })

    it(`open frame (default mode): Earth's drawn radius is ${px} px on a ${label}, as before`, () => {
      const radiusAt = (d: number) => earthRadiusAt(CLOSED_EARTH, d, 1)

      const d = arrivalDistance(radiusAt, px, height, FOV)

      expect(radiusAt(d)).toBe(EARTH_FRAME_UNIT)
      expect(pxAt(radiusAt(d), d, height)).toBeCloseTo(px, 3)
    })
  }

  it('is exactly the plain body distance for a radius given as a number', () => {
    expect(arrivalDistance(0.5, 200, 900, FOV)).toBe(bodyArrivalDistance(0.5, 200, 900, FOV))
  })

  it('is the plain body distance when the radius does not depend on the camera', () => {
    const d = arrivalDistance(() => 0.5, 200, 900, FOV)

    expect(pxAt(0.5, d, 900)).toBeCloseTo(200, 3)
  })

  it('solves a radius that grows with the camera distance: the answer holds px at its own radius', () => {
    const radiusAt = (d: number) => 0.001 + 0.0005 * d

    const d = arrivalDistance(radiusAt, 200, 900, FOV)

    expect(pxAt(radiusAt(d), d, 900)).toBeCloseTo(200, 3)
    // The radius at the camera's start (0) is the wrong one to size for.
    expect(d).toBeGreaterThan(arrivalDistance(() => radiusAt(0), 200, 900, FOV))
  })

  it('keeps the closed radius for a small Earth far off, where the open frame is not reached', () => {
    // 5 px puts the camera about 1,900 frame units out, beyond where the frame starts to open.
    const radiusAt = (d: number) => earthRadiusAt(CLOSED_EARTH, d, 1)

    const d = arrivalDistance(radiusAt, 5, 900, FOV)

    expect(radiusAt(d)).toBe(CLOSED_EARTH)
    expect(pxAt(CLOSED_EARTH, d, 900)).toBeCloseTo(5, 3)
  })
})

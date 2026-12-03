/**
 * A stop arrives at a radius on screen (200 px at 1440), but never wider than the stage the
 * panels leave (#301): Expand widens the panel to most of the stage and the body must stay whole.
 */
import { describe, expect, it } from 'vitest'

import { haloPx, STOP_MIN_STAGE_PX, stopFitPx } from '@/components/orrery/three/arrival'
import { FOV } from '@/components/orrery/three/framing'

const NO_INSET = { right: 0, bottom: 0, top: 0 }

describe('stopFitPx', () => {
  it('leaves the arrival size alone when the stage that is left holds it', () => {
    // 1440 x 900 with the 440 px panel: 976 px free across.
    expect(stopFitPx(200, { width: 1440, height: 900 }, { ...NO_INSET, right: 464 }, 76)).toBe(200)
    expect(stopFitPx(200, { width: 1440, height: 900 }, NO_INSET, 76)).toBe(200)
  })

  it('shrinks the radius to fit the stage Expand leaves, with a margin', () => {
    // Expanded at 1440: about 388 px free. A 200 px radius is 400 px across: cut.
    const px = stopFitPx(200, { width: 1440, height: 900 }, { ...NO_INSET, right: 1053 }, 76)
    expect(px).toBeLessThan(200)
    expect(px * 2).toBeLessThanOrEqual(1440 - 1053)
    expect(px).toBeCloseTo(0.9 * 0.5 * (1440 - 1053), 6)
  })

  it('is bounded by the free height as well as the width', () => {
    const px = stopFitPx(200, { width: 1440, height: 400 }, { right: 0, bottom: 0, top: 100 }, 0)
    expect(px).toBeCloseTo(0.9 * 0.5 * 300, 6)
  })

  it('counts the time bar when it reaches higher than a sheet', () => {
    const withBar = stopFitPx(200, { width: 1440, height: 400 }, NO_INSET, 200)
    expect(withBar).toBeCloseTo(0.9 * 0.5 * 200, 6)
  })

  it('leaves the size alone when no stage is left (a phone Expand covers the screen)', () => {
    expect(stopFitPx(67, { width: 390, height: 844 }, { right: 0, bottom: 844, top: 0 }, 90)).toBe(
      67,
    )
    expect(
      stopFitPx(
        200,
        { width: 1440, height: 900 },
        { ...NO_INSET, right: 1440 - STOP_MIN_STAGE_PX + 1 },
        0,
      ),
    ).toBe(200)
  })

  it('never grows a body past the arrival size', () => {
    expect(stopFitPx(67, { width: 1440, height: 900 }, NO_INSET, 0)).toBe(67)
  })
})

describe('stopFitPx with a halo (#372)', () => {
  const view = { heightPx: 900, fovDeg: FOV }
  const expanded = { ...NO_INSET, right: 1053 }
  const stage = { width: 1440, height: 900 }

  it('draws the halo wider than the disc, and wider still when the sprite is lifted toward the camera', () => {
    const flat = haloPx(100, { radii: 1.5, lift: 0 }, view.heightPx, view.fovDeg)
    const lifted = haloPx(100, { radii: 1.5, lift: 1 }, view.heightPx, view.fovDeg)
    // Not exactly 1.5: the disc's edge is the sphere's tangent, a little nearer than its centre.
    expect(flat).toBeGreaterThan(149)
    expect(flat).toBeLessThanOrEqual(150)
    expect(lifted).toBeGreaterThan(flat)
  })

  it('keeps the whole halo inside the stage Expand leaves, not only the disc', () => {
    const halo = { radii: 1.278, lift: 1.05 }
    const px = stopFitPx(200, stage, expanded, 76, { halo, ...view })
    const free = 1440 - 1053
    expect(px).toBeLessThan(stopFitPx(200, stage, expanded, 76))
    expect(haloPx(px, halo, view.heightPx, view.fovDeg)).toBeCloseTo(0.9 * 0.5 * free, 3)
    expect(haloPx(px, halo, view.heightPx, view.fovDeg) * 2).toBeLessThanOrEqual(free)
  })

  it('leaves the arrival size alone when the halo already fits', () => {
    const halo = { radii: 1.278, lift: 1.05 }
    expect(stopFitPx(200, stage, { ...NO_INSET, right: 464 }, 76, { halo, ...view })).toBe(200)
  })

  it('is the plain fit for a body with no halo', () => {
    expect(stopFitPx(200, stage, expanded, 76, undefined)).toBe(stopFitPx(200, stage, expanded, 76))
  })
})

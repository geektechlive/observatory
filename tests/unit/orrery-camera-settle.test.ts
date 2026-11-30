/**
 * Whether OrbitControls' "the camera changed" answer is a real move (#310). Its update() says
 * "changed" when the camera sits exactly on a distance limit: it rebuilds the offset, clamps its
 * length, and compares the two floats with `!=`, so a one-ulp difference counts. The orrery's loop
 * kept that as "still animating" and ran at rest for seconds. Pure arithmetic: no WebGL.
 */
import { describe, expect, it } from 'vitest'

import { cameraMoved } from '@/components/orrery/three/cameraSettle'

const POSE = { x: -0.74415, y: 0.28014, z: -1.2675 }
const TARGET = { x: -0.76761, y: 0.054725, z: -1.7132 }

describe('cameraMoved', () => {
  it('is false for a camera and target that did not move', () => {
    expect(cameraMoved(POSE, { ...POSE }, TARGET, { ...TARGET })).toBe(false)
  })

  it('is false for float noise at a distance limit (about 1e-16 of the distance)', () => {
    const noisy = { x: POSE.x + 1.1e-16, y: POSE.y - 2.2e-16, z: POSE.z + 1.1e-16 }
    const noisyTarget = { x: TARGET.x - 1.1e-16, y: TARGET.y, z: TARGET.z + 2.2e-16 }
    expect(cameraMoved(POSE, noisy, TARGET, noisyTarget)).toBe(false)
  })

  it('is true when the camera moves by a visible step', () => {
    expect(cameraMoved(POSE, { ...POSE, x: POSE.x + 1e-4 }, TARGET, { ...TARGET })).toBe(true)
  })

  it('is true when only the target moves', () => {
    expect(cameraMoved(POSE, { ...POSE }, TARGET, { ...TARGET, y: TARGET.y + 1e-4 })).toBe(true)
  })

  it('is true for the tail of a damped glide (a step a thousandth of a pixel-sized move)', () => {
    expect(cameraMoved(POSE, { ...POSE, z: POSE.z + 1e-7 }, TARGET, { ...TARGET })).toBe(true)
  })
})

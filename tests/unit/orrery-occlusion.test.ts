/**
 * A body between the camera and the stop must not cover it (#347). Pure geometry and the fade's
 * timing, no WebGL. The positions are the shape of the Sun stop that failed: Venus drawn big,
 * on the line from the camera to the Sun (from the numbers a real GPU run logged: Sun at the
 * origin, Venus 0.045 across at about half the camera's distance).
 */
import { MeshBasicMaterial, MeshLambertMaterial, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import {
  applyOpacity,
  CoverSet,
  type Occluder,
  OCCLUDER_FADE_MS,
  OccluderFade,
  type Stop,
  targetCovered,
} from '@/components/orrery/three/occlusion'

const SUN = new Vector3(0, 0, 0)
const SUN_RADIUS = 0.5
const DISTANCE = 3
const DIR = new Vector3(0, 0, 1)
const venusAt = (x: number, y: number, z: number): Occluder => ({
  position: new Vector3(x, y, z),
  radius: 0.045,
})

describe('targetCovered', () => {
  it('is true when a body sits on the line from the camera to the target', () => {
    const covered = targetCovered(SUN, SUN_RADIUS, DIR, DISTANCE, venusAt(0, 0, 1.5))

    expect(covered).toBe(true)
  })

  it('is true when a body overlaps only the edge of the target disc', () => {
    // One unit off the camera, 0.18 off the axis: its disc just reaches the Sun's disc.
    const covered = targetCovered(SUN, SUN_RADIUS, DIR, DISTANCE, venusAt(0.18, 0, 2))

    expect(covered).toBe(true)
  })

  it('is false for a body behind the target', () => {
    expect(targetCovered(SUN, SUN_RADIUS, DIR, DISTANCE, venusAt(0, 0, -2))).toBe(false)
  })

  it('is false for a body well to the side of the line', () => {
    expect(targetCovered(SUN, SUN_RADIUS, DIR, DISTANCE, venusAt(2, 0, 1.5))).toBe(false)
  })

  it('is true when the camera would sit inside the body', () => {
    const inside: Occluder = { position: new Vector3(0, 0, 3), radius: 0.2 }

    expect(targetCovered(SUN, SUN_RADIUS, DIR, DISTANCE, inside)).toBe(true)
  })

  it('uses the camera where it is, not only the arrival direction', () => {
    // The drift turns the camera about the vertical: Venus, clear on arrival, crosses the line.
    const venus = venusAt(0, 0, 1.5)
    const turned = DIR.clone().applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)

    expect(targetCovered(SUN, SUN_RADIUS, turned, DISTANCE, venus)).toBe(false)
    expect(targetCovered(SUN, SUN_RADIUS, DIR, DISTANCE, venus)).toBe(true)
  })
})

describe('CoverSet: what covers the stop (#360)', () => {
  const stop: Stop = { position: SUN, drawnRadius: SUN_RADIUS, dir: DIR, distance: DISTANCE }
  const moonAt = (x: number, y: number, z: number): Occluder => ({
    position: new Vector3(x, y, z),
    radius: 0.02,
  })

  it('reports a moon on the line of sight as covering the stop', () => {
    const covers = new CoverSet()

    expect(covers.test(stop, 'Moon', moonAt(0, 0, 1.5))).toBe(true)
  })

  it('reports a craft on the line of sight as covering the stop', () => {
    const covers = new CoverSet()

    expect(covers.test(stop, 'Juno', { position: new Vector3(0.05, 0, 2), radius: 0.03 })).toBe(
      true,
    )
  })

  it('does not report a moon behind the stop or off to the side', () => {
    const covers = new CoverSet()

    expect(covers.test(stop, 'Moon', moonAt(0, 0, -2))).toBe(false)
    expect(covers.test(stop, 'Moon', moonAt(2, 0, 1.5))).toBe(false)
  })

  it('takes a moon with its planet when the planet covers the stop, wherever the moon is', () => {
    const covers = new CoverSet()
    covers.test(stop, 'Jupiter', venusAt(0, 0, 1.5))

    expect(covers.test(stop, 'Io', moonAt(3, 0, -2), 'Jupiter')).toBe(true)
  })

  it('leaves a moon alone when its planet does not cover the stop', () => {
    const covers = new CoverSet()
    covers.test(stop, 'Jupiter', venusAt(2, 0, 1.5))

    expect(covers.test(stop, 'Io', moonAt(3, 0, -2), 'Jupiter')).toBe(false)
  })

  it('covers nothing when there is no stop', () => {
    const covers = new CoverSet()

    expect(covers.test(null, 'Moon', moonAt(0, 0, 1.5))).toBe(false)
  })

  it('forgets a body that no longer covers', () => {
    const covers = new CoverSet()
    covers.test(stop, 'Jupiter', venusAt(0, 0, 1.5))
    covers.test(stop, 'Jupiter', venusAt(2, 0, 1.5))

    expect(covers.test(stop, 'Io', moonAt(3, 0, -2), 'Jupiter')).toBe(false)
  })
})

describe('applyOpacity', () => {
  it('makes a material see-through below 1 and recompiles it once, not on every step', () => {
    const material = new MeshLambertMaterial()
    const before = material.version

    applyOpacity(material, 0.6)
    const afterFirst = material.version
    applyOpacity(material, 0.3)

    expect(material.opacity).toBe(0.3)
    expect(material.transparent).toBe(true)
    expect(material.depthWrite).toBe(false)
    // Three compiles an opaque material with its alpha fixed at 1 (the OPAQUE define), so the
    // first step below 1 must recompile or the fade never shows; later steps must not.
    expect(afterFirst).toBeGreaterThan(before)
    expect(material.version).toBe(afterFirst)
  })

  it('puts a material back exactly as an opaque one, recompiled once', () => {
    const material = new MeshBasicMaterial()
    applyOpacity(material, 0.5)
    const faded = material.version

    applyOpacity(material, 1)

    expect(material.opacity).toBe(1)
    expect(material.transparent).toBe(false)
    expect(material.depthWrite).toBe(true)
    expect(material.version).toBeGreaterThan(faded)
  })

  it('leaves an untouched opaque material alone', () => {
    const material = new MeshBasicMaterial()
    const before = material.version

    applyOpacity(material, 1)

    expect(material.version).toBe(before)
  })
})

describe('OccluderFade', () => {
  it('draws a body that covers nothing at full strength', () => {
    const fade = new OccluderFade()

    const opacity = fade.step('Venus', false, 0, false)

    expect(opacity).toBe(1)
    expect(fade.easing).toBe(false)
  })

  it('fades a covering body to nothing over the fade time, not at once', () => {
    const fade = new OccluderFade()
    fade.step('Venus', false, 0, false)

    const half = fade.step('Venus', true, OCCLUDER_FADE_MS / 2, false)
    const done = fade.step('Venus', true, OCCLUDER_FADE_MS * 2, false)

    expect(half).toBeGreaterThan(0)
    expect(half).toBeLessThan(1)
    expect(done).toBe(0)
    expect(fade.easing).toBe(false)
  })

  it('asks for frames only while a fade is running', () => {
    const fade = new OccluderFade()
    fade.step('Venus', false, 0, false)

    fade.step('Venus', true, 10, false)

    expect(fade.easing).toBe(true)
  })

  it('brings a body back once it no longer covers', () => {
    const fade = new OccluderFade()
    fade.step('Venus', false, 0, false)
    fade.step('Venus', true, 10, false)
    fade.step('Venus', true, OCCLUDER_FADE_MS * 2, false)

    fade.step('Venus', false, OCCLUDER_FADE_MS * 2 + 10, false)
    const back = fade.step('Venus', false, OCCLUDER_FADE_MS * 4, false)

    expect(back).toBe(1)
  })

  it('cuts under reduced motion: hidden or shown at once', () => {
    const fade = new OccluderFade()
    fade.step('Venus', false, 0, true)

    expect(fade.step('Venus', true, 1, true)).toBe(0)
    expect(fade.step('Venus', false, 2, true)).toBe(1)
    expect(fade.easing).toBe(false)
  })

  it('keeps each body’s own fade', () => {
    const fade = new OccluderFade()
    fade.step('Venus', false, 0, false)
    fade.step('Mercury', false, 0, false)

    fade.step('Venus', true, OCCLUDER_FADE_MS * 2, false)

    expect(fade.step('Mercury', false, OCCLUDER_FADE_MS * 2, false)).toBe(1)
  })
})

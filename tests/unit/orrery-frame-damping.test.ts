/**
 * A drag's glide lasts the same time at any refresh rate (#275).
 *
 * three's OrbitControls damps per update() call, not per unit time: each call adds
 * `delta * f` to the camera angle (OrbitControls.js:715-716, the pan at :760) and then keeps
 * `delta * (1 - f)` (:799-802), with the same f in both lines. So angle + delta is conserved:
 * the travel so far is always D - delta for a flick of D. If delta decays at the 60 Hz rate per
 * millisecond, travel matches at every moment too. With f(dt) = 1 - (1 - f60)^(dt / (1000/60)),
 * delta after t ms is D * (1 - f60)^(t / (1000/60)) at any frame rate.
 *
 * The flick runs through the real OrbitControls (no WebGL needed), so the test checks three's own
 * update math, not a copy of it.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { afterEach, describe, expect, it } from 'vitest'

import {
  DampingClock,
  frameDamping,
  MAX_DAMPING_DT_MS,
  ORBIT_DAMPING_60,
} from '@/components/orrery/three/frameDamping'

const FRAME_60 = 1000 / 60
const FLICK = 0.5
const WINDOW_MS = 500

const made: OrbitControls[] = []
afterEach(() => {
  for (const c of made.splice(0)) c.dispose()
})

function controlsWithFlick(): OrbitControls {
  const camera = new PerspectiveCamera(45, 1, 0.1, 100)
  camera.position.set(0, 0, 5)
  const controls = new OrbitControls(camera, document.createElement('div'))
  made.push(controls)
  controls.enableDamping = true
  // rotateLeft() runs update() itself: with a factor of 0 that step moves nothing, so the
  // whole flick is left pending for the frames below.
  controls.dampingFactor = 0
  controls.rotateLeft(FLICK)
  return controls
}

/** Travel (rad) at each frame over the window, frame times k * 1000 / hz, never summed. */
function glide(hz: number, factorAt: (now: number) => number): { t: number; travel: number }[] {
  const controls = controlsWithFlick()
  const start = controls.getAzimuthalAngle()
  const frames = Math.round((WINDOW_MS * hz) / 1000)
  const out: { t: number; travel: number }[] = []
  for (let k = 1; k <= frames; k += 1) {
    const t = (k * 1000) / hz
    controls.dampingFactor = factorAt(t)
    controls.update()
    out.push({ t, travel: Math.abs(controls.getAzimuthalAngle() - start) })
  }
  return out
}

/** The designed feel: the travel a 60 Hz screen gives after t ms. */
const designed = (t: number) => FLICK * (1 - (1 - ORBIT_DAMPING_60) ** (t / FRAME_60))

function clockGlide(hz: number) {
  const clock = new DampingClock(ORBIT_DAMPING_60)
  // The frame before the flick, so every frame in the window has a real dt.
  clock.factorAt(0)
  return glide(hz, (t) => clock.factorAt(t))
}

describe('frameDamping (#275)', () => {
  it('is the base factor for one 60 Hz frame', () => {
    expect(frameDamping(ORBIT_DAMPING_60, FRAME_60)).toBeCloseTo(ORBIT_DAMPING_60, 12)
  })

  it('compounds to the same decay over two 120 Hz frames as one 60 Hz frame', () => {
    const f = frameDamping(ORBIT_DAMPING_60, FRAME_60 / 2)
    expect((1 - f) ** 2).toBeCloseTo(1 - ORBIT_DAMPING_60, 12)
  })

  it('caps a long frame', () => {
    expect(frameDamping(ORBIT_DAMPING_60, 10_000)).toBe(
      frameDamping(ORBIT_DAMPING_60, MAX_DAMPING_DT_MS),
    )
  })
})

describe('DampingClock (#275)', () => {
  it('gives one 60 Hz step, never 0, with no previous frame or a bad dt', () => {
    // A factor of 0 makes update() report no change, and both loops would stop mid-glide.
    expect(new DampingClock(ORBIT_DAMPING_60).factorAt(1234)).toBe(ORBIT_DAMPING_60)
    const same = new DampingClock(ORBIT_DAMPING_60)
    same.factorAt(100)
    expect(same.factorAt(100)).toBe(ORBIT_DAMPING_60)
    const back = new DampingClock(ORBIT_DAMPING_60)
    back.factorAt(100)
    expect(back.factorAt(50)).toBe(ORBIT_DAMPING_60)
    const nan = new DampingClock(ORBIT_DAMPING_60)
    nan.factorAt(100)
    expect(nan.factorAt(Number.NaN)).toBe(ORBIT_DAMPING_60)
  })

  it('gives one 60 Hz step after idle, not a capped long one', () => {
    const clock = new DampingClock(ORBIT_DAMPING_60)
    clock.factorAt(0)
    // A second of rest (the 1x clock's wake), then input: today's first step, not 3 steps' worth.
    expect(clock.factorAt(1000)).toBe(ORBIT_DAMPING_60)
  })

  it('uses the real dt between frames', () => {
    const clock = new DampingClock(ORBIT_DAMPING_60)
    clock.factorAt(0)
    expect(clock.factorAt(FRAME_60 / 2)).toBeCloseTo(
      frameDamping(ORBIT_DAMPING_60, FRAME_60 / 2),
      12,
    )
  })
})

describe('a flick through OrbitControls (#275)', () => {
  it.each([60, 120, 144])('at %i Hz glides like the 60 Hz design at every frame', (hz) => {
    for (const { t, travel } of clockGlide(hz)) {
      expect(Math.abs(travel - designed(t))).toBeLessThan(1e-9)
    }
  })

  it('leaves the same remaining motion and total travel after 500 ms at 60, 120 and 144 Hz', () => {
    const ends = [60, 120, 144].map((hz) => clockGlide(hz).at(-1))
    for (const end of ends) {
      expect(end?.t).toBeCloseTo(WINDOW_MS, 9)
      expect(Math.abs((end?.travel ?? 0) - designed(WINDOW_MS))).toBeLessThan(1e-9)
      // Remaining motion is what is left of the flick: D - travel.
      expect(Math.abs(FLICK - (end?.travel ?? 0) - (FLICK - designed(WINDOW_MS)))).toBeLessThan(
        1e-9,
      )
    }
  })

  it('has teeth: the old fixed 0.08 per update ends the glide early at 120 Hz', () => {
    const fixed120 = glide(120, () => ORBIT_DAMPING_60)
    const at100 = fixed120.find((s) => Math.abs(s.t - 100) < 1e-6)
    // After 100 ms, 12 steps instead of 6: about 63% of the flick travelled, not 39%.
    expect(at100?.travel ?? 0).toBeGreaterThan(designed(100) * 1.4)
  })
})

describe('both renderers time their damping (#275)', () => {
  const read = (file: string) =>
    readFileSync(resolve(import.meta.dirname, '../../src/components/orrery/three', file), 'utf8')

  it.each(['OrreryRenderer.ts', 'DetailScene.ts'])(
    '%s sets dampingFactor from a DampingClock, never a fixed number',
    (file) => {
      const src = read(file)
      expect(src).toMatch(/new DampingClock\(ORBIT_DAMPING_60\)/)
      expect(src).toMatch(/dampingFactor = \w+(\.\w+)*\.factorAt\(now\)/)
      expect(src).not.toMatch(/dampingFactor = \d/)
    },
  )
})

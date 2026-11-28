import { describe, expect, it } from 'vitest'

import { CRAFT } from '@/lib/orrery/craft'
import { captionIndexAt, OPENING_CAPTIONS } from '@/next/opening/captions'
import { createSweepClock } from '@/next/opening/sweepClock'
import {
  CAMERA_HOLD,
  cameraAt,
  type CameraPose,
  SWEEP_KEYS,
  SWEEP_MS,
  SWEEP_START_MS,
} from '@/next/opening/sweepPlan'

const find = (re: RegExp) => OPENING_CAPTIONS.findIndex((c) => re.test(c.text))

describe('opening captions', () => {
  it('cover the four flybys, New Horizons and the heliosphere, in date order', () => {
    expect(find(/Jupiter/)).toBeGreaterThanOrEqual(0)
    expect(find(/Saturn/)).toBeGreaterThan(find(/Jupiter/))
    expect(find(/Uranus/)).toBeGreaterThan(find(/Saturn/))
    expect(find(/Neptune/)).toBeGreaterThan(find(/Uranus/))
    expect(find(/New Horizons/)).toBeGreaterThan(find(/Neptune/))
    expect(find(/heliosphere/)).toBeGreaterThan(find(/New Horizons/))
    for (let i = 1; i < OPENING_CAPTIONS.length; i += 1) {
      expect(OPENING_CAPTIONS[i]?.atMs).toBeGreaterThan(OPENING_CAPTIONS[i - 1]?.atMs ?? 0)
    }
  })

  it("dates New Horizons' launch from NASA, a day off the craft data's span seed", () => {
    const nh = CRAFT.find((c) => c.name === 'New Horizons')
    const caption = OPENING_CAPTIONS[find(/New Horizons/)]
    // NASA: 19 Jan 2006, 19:00 UT. craft.ts says its launch dates only seed the mission span.
    expect(caption?.atMs).toBe(Date.UTC(2006, 0, 19, 19, 0))
    expect(caption?.source).toMatch(/NASA/)
    expect(
      Math.abs((caption?.atMs ?? 0) - Date.parse(`${nh?.launch ?? ''}T00:00:00Z`)),
    ).toBeLessThan(86_400_000)
  })

  it('has the sweep clock pass each caption date at its key', () => {
    const keyed = SWEEP_KEYS.slice(1, 1 + OPENING_CAPTIONS.length).map((k) => k[1](0))
    expect(keyed).toEqual(OPENING_CAPTIONS.map((c) => c.atMs))
  })

  it('has every caption inside the sweep, between its start and now', () => {
    for (const c of OPENING_CAPTIONS) {
      expect(c.atMs).toBeGreaterThan(SWEEP_START_MS)
      expect(c.atMs).toBeLessThan(Date.now())
      expect(c.text).not.toMatch(/—|–/)
      expect(c.source.length).toBeGreaterThan(10)
    }
  })

  it('names no caption before the first date, then the latest one passed', () => {
    const first = OPENING_CAPTIONS[0]?.atMs ?? 0
    expect(captionIndexAt(first - 1)).toBe(-1)
    expect(captionIndexAt(first)).toBe(0)
    expect(captionIndexAt(Number.MAX_SAFE_INTEGER)).toBe(OPENING_CAPTIONS.length - 1)
    const second = OPENING_CAPTIONS[1]?.atMs ?? 0
    expect(captionIndexAt(second - 1)).toBe(0)
    expect(captionIndexAt(second)).toBe(1)
  })

  it('reaches every caption during the sweep, each one readable for over a second', () => {
    const c = createSweepClock(SWEEP_KEYS, SWEEP_MS, Date.now())
    // The first wall time each caption is the latest one.
    const firstAt = OPENING_CAPTIONS.map(() => -1)
    for (let t = 0; t <= SWEEP_MS; t += 5) {
      const i = captionIndexAt(c.sim(t))
      if (i >= 0 && firstAt[i] === -1) firstAt[i] = t
    }
    expect(firstAt.every((t) => t >= 0)).toBe(true)
    for (let i = 1; i < firstAt.length; i += 1) {
      expect((firstAt[i] ?? 0) - (firstAt[i - 1] ?? 0)).toBeGreaterThanOrEqual(1200)
    }
    // The last caption (the heliosphere) still has time to be read before the sweep settles.
    expect(SWEEP_MS - (firstAt[firstAt.length - 1] ?? 0)).toBeGreaterThanOrEqual(2000)
    // And the first one is not at the very start.
    expect(firstAt[0]).toBeGreaterThan(300)
  })
})

describe('the sweep plan', () => {
  it('pulls the camera out without swinging round: direction blends, distance is geometric', () => {
    const from: CameraPose = { position: [0, 2, 4], target: [0, 0, 0] }
    const to: CameraPose = { position: [0, 40, 80], target: [0, 0, 10] }
    const at = (u: number) => cameraAt(u, from, to)
    expect(at(0)).toEqual(from)
    expect(at(CAMERA_HOLD)).toEqual(from)
    const end = at(1)
    expect(end.position[2]).toBeCloseTo(80, 6)
    expect(end.target[2]).toBeCloseTo(10, 6)
    const dist = (p: CameraPose) =>
      Math.hypot(
        p.position[0] - p.target[0],
        p.position[1] - p.target[1],
        p.position[2] - p.target[2],
      )
    let last = 0
    for (let u = 0; u <= 1; u += 0.02) {
      const d = dist(at(u))
      expect(d).toBeGreaterThanOrEqual(last - 1e-9)
      last = d
      // The camera stays on the near side of the target: no swing round it.
      expect(at(u).position[2] - at(u).target[2]).toBeGreaterThan(0)
    }
  })

  it('runs about 14 seconds from September 1977', () => {
    expect(SWEEP_MS).toBe(14_000)
    expect(new Date(SWEEP_START_MS).getUTCFullYear()).toBe(1977)
    expect(new Date(SWEEP_START_MS).getUTCMonth()).toBe(8)
  })
})

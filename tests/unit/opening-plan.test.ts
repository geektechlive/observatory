import { describe, expect, it } from 'vitest'

import { rateText } from '@/next/opening/rateText'
import { CAMERA_HOLD, cameraAt, type CameraPose } from '@/next/opening/sweepPlan'

const DAY_MS = 86_400_000
const YEAR_MS = 365.25 * DAY_MS

describe('rateText', () => {
  it('says real time at and near one second a second', () => {
    expect(rateText(1000)).toBe('Real time')
    expect(rateText(1500)).toBe('Real time')
  })

  it('says slowing to now between real time and a day and a half a second', () => {
    expect(rateText(60_000)).toBe('Slowing to now')
    expect(rateText(DAY_MS)).toBe('Slowing to now')
  })

  it('counts days, months and years a second', () => {
    expect(rateText(3 * DAY_MS)).toBe('3 days a second')
    expect(rateText(90 * DAY_MS)).toBe('3 months a second')
    expect(rateText(5 * YEAR_MS)).toBe('5 years a second')
  })

  it('steps down through the words as the clock slows', () => {
    const order = ['years', 'months', 'days', 'Slowing', 'Real']
    const words = [8 * YEAR_MS, 6 * 30.44 * DAY_MS, 4 * DAY_MS, 10_000, 1000].map(rateText)
    words.forEach((w, i) => {
      expect(w).toContain(order[i] ?? '')
    })
  })
})

describe('cameraAt', () => {
  const from: CameraPose = { position: [0, 3, 6], target: [0, 0, 0] }
  const to: CameraPose = { position: [10, 60, 120], target: [2, 0, 5] }

  it('holds the opening view, then arrives exactly on the home view', () => {
    expect(cameraAt(0, from, to)).toEqual(from)
    expect(cameraAt(CAMERA_HOLD / 2, from, to)).toEqual(from)
    const end = cameraAt(1, from, to)
    expect(end.target).toEqual([2, 0, 5])
    end.position.forEach((v, i) => {
      expect(v).toBeCloseTo(to.position[i] ?? 0, 6)
    })
  })

  it('clamps outside 0 to 1', () => {
    expect(cameraAt(-3, from, to)).toEqual(from)
    expect(cameraAt(7, from, to)).toEqual(cameraAt(1, from, to))
  })

  it('moves the target and the range smoothly, never backwards', () => {
    let lastZ = -Infinity
    for (let u = 0; u <= 1; u += 0.05) {
      const z = cameraAt(u, from, to).target[2]
      expect(z).toBeGreaterThanOrEqual(lastZ)
      lastZ = z
    }
  })
})

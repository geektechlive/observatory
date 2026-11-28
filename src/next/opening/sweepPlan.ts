/**
 * The opening sweep's plan (#280): how long it runs, where the clock goes, and how the camera
 * pulls out. The clock's keys are the captions' own dates (captions.ts), placed so each caption
 * is the latest one for more than a second, with the heliosphere last and time left to read it.
 */
import { OPENING_CAPTIONS } from './captions'
import type { SweepKey } from './sweepClock'

/** About 14 seconds (spec: docs/design-history/orrery-home-2026-11/README.md, Motion). */
export const SWEEP_MS = 14_000

/** Voyager 1's launch: 5 Sep 1977, 12:56:01 UT (NASA, Voyager 1 mission page). */
export const SWEEP_START_MS = Date.UTC(1977, 8, 5, 12, 56, 1)

const YEAR_MS = 365.25 * 86_400_000

/**
 * The wall fraction at which each caption's moment passes, in `OPENING_CAPTIONS` order: even-ish
 * steps through the flybys, so each caption is the latest one for over a second.
 */
const CAPTION_FRACTIONS = [0.09, 0.2, 0.35, 0.5, 0.66, 0.79] as const

if (CAPTION_FRACTIONS.length !== OPENING_CAPTIONS.length) {
  throw new Error('sweepPlan: one wall fraction per caption')
}

/** Wall fraction and sim time: the captions' own dates, then the long run to now. */
export const SWEEP_KEYS: readonly SweepKey[] = [
  [0, () => SWEEP_START_MS],
  ...OPENING_CAPTIONS.map((c, i): SweepKey => [CAPTION_FRACTIONS[i] ?? 1, () => c.atMs]),
  [0.93, (end) => end - 0.4 * YEAR_MS],
  [1, (end) => end],
]

/** The camera starts to pull out this far into the sweep (a short hold on the inner system). */
export const CAMERA_HOLD = 0.12

type Vec = readonly [number, number, number]
export interface CameraPose {
  readonly position: Vec
  readonly target: Vec
}

const ease = (x: number) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, x))) / 2

/**
 * The camera at wall fraction `u`: from the opening view to the home view. The distance to the
 * target grows geometrically (a pull-out reads as steady) while the direction and target
 * blend, so there is no swing round the scene.
 */
export function cameraAt(u: number, from: CameraPose, to: CameraPose): CameraPose {
  const k = ease((u - CAMERA_HOLD) / (1 - CAMERA_HOLD))
  const lerp = (a: number, b: number) => a + (b - a) * k
  const target: [number, number, number] = [
    lerp(from.target[0], to.target[0]),
    lerp(from.target[1], to.target[1]),
    lerp(from.target[2], to.target[2]),
  ]
  const offset = (p: CameraPose) =>
    [p.position[0] - p.target[0], p.position[1] - p.target[1], p.position[2] - p.target[2]] as const
  const a = offset(from)
  const b = offset(to)
  const la = Math.hypot(...a) || 1e-9
  const lb = Math.hypot(...b) || 1e-9
  const dir = [lerp(a[0] / la, b[0] / lb), lerp(a[1] / la, b[1] / lb), lerp(a[2] / la, b[2] / lb)]
  const dl = Math.hypot(dir[0] ?? 0, dir[1] ?? 0, dir[2] ?? 0) || 1
  const dist = la * (lb / la) ** k
  return {
    target,
    position: [
      target[0] + ((dir[0] ?? 0) / dl) * dist,
      target[1] + ((dir[1] ?? 0) / dl) * dist,
      target[2] + ((dir[2] ?? 0) / dl) * dist,
    ],
  }
}

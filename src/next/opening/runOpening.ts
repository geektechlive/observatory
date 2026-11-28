/**
 * Runs the opening sweep on the orrery's renderer (#280, ADR 0040, preview only): the sim time
 * follows `sweepClock`, the camera pulls out from the outer view to the home view, and the
 * Voyager 1, Voyager 2 and New Horizons trails draw out. The renderer asks this driver for the
 * time and the pose each frame it draws (`startOpening`), so nothing here requests a frame:
 * `schedule()` stays the one place that does (#91), and once the sweep ends the renderer's own
 * loop settles as it always does.
 */
import type { OpeningDriver, OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'

import { captionIndexAt } from './captions'
import { createSweepClock } from './sweepClock'
import { cameraAt, SWEEP_KEYS, SWEEP_MS } from './sweepPlan'

/** The craft whose trails draw out (their keys in the orrery's craft layer). */
export const OPENING_TRAILS = ['naif:-31', 'naif:-32', 'naif:-98'] as const

export type SweepEnd = 'done' | 'skipped'

export interface SweepTick {
  /** The sim time on screen, epoch ms. */
  simMs: number
  /** Sim ms per wall second. */
  rate: number
  /** The latest caption passed (captions.ts), or -1. */
  caption: number
}

export interface OpeningHandle {
  /** Cut straight to LIVE. */
  skip: () => void
  /** Stop without a word (the page went away, the renderer was lost). Same effect on the stage. */
  cancel: () => void
}

interface Hooks {
  onTick: (tick: SweepTick) => void
  onEnd: (how: SweepEnd) => void
}

/** `data-orrery-sweep` on the canvas, for the e2e checks: running, done or skipped. */
const report = (r: OrreryRenderer, value: 'running' | SweepEnd) => {
  r.canvas.dataset['orrerySweep'] = value
}

/** Motion is reduced: there is no sweep, and the canvas says so. */
export function markSkipped(r: OrreryRenderer): void {
  report(r, 'skipped')
}

export function runOpening(r: OrreryRenderer, hooks: Hooks): OpeningHandle {
  // Both views are framed from the craft where they are now, before the clock moves them.
  const from = r.viewFor('outer')
  const to = r.viewFor('heliosphere')
  const clock = createSweepClock(SWEEP_KEYS, SWEEP_MS, Date.now())
  const t0 = performance.now()
  const elapsed = () => performance.now() - t0
  let over = false

  const end = (how: SweepEnd) => {
    if (over) return
    over = true
    report(r, how)
    hooks.onEnd(how)
  }

  const driver: OpeningDriver = {
    simTime: () => clock.sim(elapsed()),
    frame: () => {
      if (over) return false
      const e = elapsed()
      if (clock.done(e)) {
        end('done')
        return false
      }
      const pose = cameraAt(e / SWEEP_MS, from, to)
      r.openingPose(pose.position, pose.target)
      const simMs = clock.sim(e)
      hooks.onTick({ simMs, rate: clock.rate(e), caption: captionIndexAt(simMs) })
      return true
    },
  }

  r.setOpeningTrails(OPENING_TRAILS)
  r.startOpening(driver)
  report(r, 'running')

  const stop = (how: SweepEnd) => {
    end(how)
    r.endOpening(driver)
  }
  const cut = () => {
    stop('skipped')
  }
  return { skip: cut, cancel: cut }
}

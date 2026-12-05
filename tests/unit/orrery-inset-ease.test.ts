/**
 * The view inset eases instead of cutting (#394). The projection offset the renderer draws moves
 * from the inset it had to the inset it is asked for over INSET_EASE_MS, so a panel that opens
 * (or Expand, or a phone's sheet) moves the body aside over the panel's own 320 ms slide, not in
 * the one frame the ResizeObserver reports it. Reduced motion, and a window resize, are cuts.
 */
import { describe, expect, it } from 'vitest'

import {
  easeOutQuad,
  INSET_EASE_MS,
  InsetEase,
  MAX_INSET_STEP_MS,
} from '@/components/orrery/three/insetEase'

const FRAME_MS = 1000 / 60
const NONE = { right: 0, bottom: 0, top: 0 }
const PANEL = { right: 456, bottom: 0, top: 0 }
/** The projection offset is half the inset, so a 456 px inset is a 228 px body shift. */
const SHIFT = 228

/** Runs frames at `frameMs` from `t0`, collecting the drawn right inset after each. */
function run(ease: InsetEase, t0: number, frameMs: number, frames: number): number[] {
  const drawn = [ease.value.right]
  for (let i = 1; i <= frames; i += 1) {
    ease.step(t0 + i * frameMs)
    drawn.push(ease.value.right)
  }
  return drawn
}

describe('InsetEase', () => {
  it('starts at the inset it was given, with nothing to ease', () => {
    const ease = new InsetEase(PANEL)
    expect(ease.value).toEqual(PANEL)
    expect(ease.step(100)).toBe(false)
  })

  it('does not jump in the frame the inset changes', () => {
    const ease = new InsetEase(NONE)
    ease.retarget(PANEL, 1000, false)
    expect(ease.value.right).toBe(0)
    ease.step(1000 + FRAME_MS)
    // One 60 Hz frame of a 320 ms ease-out: the first step is the steepest, 2 / 19.2 of it.
    expect(ease.value.right).toBeLessThan(PANEL.right * 0.12)
    expect(ease.value.right).toBeGreaterThan(0)
  })

  it('moves by a bounded amount per frame, at 60 Hz and at 120 Hz', () => {
    for (const frameMs of [FRAME_MS, 1000 / 120]) {
      const ease = new InsetEase(NONE)
      ease.retarget(PANEL, 0, false)
      const drawn = run(ease, 0, frameMs, Math.ceil(INSET_EASE_MS / frameMs) + 2)
      let worst = 0
      for (let i = 1; i < drawn.length; i += 1) {
        worst = Math.max(worst, Math.abs((drawn[i] ?? 0) - (drawn[i - 1] ?? 0)))
      }
      // Ease-out quad starts at twice the mean speed: the worst frame is 2 * frameMs / INSET_EASE_MS
      // of the distance, never the whole of it. A body shifts half of that.
      const bound = (PANEL.right * 2 * frameMs) / INSET_EASE_MS
      expect(worst).toBeLessThanOrEqual(bound + 1e-9)
      expect(worst / 2).toBeLessThan(SHIFT / 8)
    }
  })

  it('reaches the target and then reports no more movement', () => {
    const ease = new InsetEase(NONE)
    ease.retarget(PANEL, 0, false)
    run(ease, 0, FRAME_MS, Math.ceil(INSET_EASE_MS / FRAME_MS) + 1)
    expect(ease.value).toEqual(PANEL)
    expect(ease.step(INSET_EASE_MS * 2)).toBe(false)
  })

  it('answers true once for the last step, which lands on the target', () => {
    const ease = new InsetEase(NONE)
    ease.retarget(PANEL, 0, false)
    let steps = 0
    let now = 0
    while (ease.step((now += FRAME_MS))) steps += 1
    // 320 ms of 16.7 ms frames: the last step counted is the one that reached 1.
    expect(steps).toBe(Math.ceil(INSET_EASE_MS / FRAME_MS))
    expect(ease.value).toEqual(PANEL)
  })

  it('a slow frame advances the ease by at most MAX_INSET_STEP_MS, never a jump', () => {
    const ease = new InsetEase(NONE)
    ease.retarget(PANEL, 0, false)
    ease.step(2000)
    const share = ease.value.right / PANEL.right
    expect(share).toBeCloseTo(easeOutQuad(MAX_INSET_STEP_MS / INSET_EASE_MS), 9)
    expect(share).toBeLessThan(0.3)
    expect(ease.value.right).toBeLessThan(PANEL.right)
  })

  it('eases each of right, bottom and top (a phone sheet and its top inset)', () => {
    const ease = new InsetEase(NONE)
    ease.retarget({ right: 0, bottom: 400, top: 80 }, 0, false)
    ease.step(INSET_EASE_MS / 2)
    const { bottom, top } = ease.value
    expect(bottom).toBeGreaterThan(0)
    expect(bottom).toBeLessThan(400)
    expect(top).toBeGreaterThan(0)
    expect(top).toBeLessThan(80)
    // Both legs run on the same curve: they arrive together.
    expect(bottom / 400).toBeCloseTo(top / 80, 9)
  })

  it('is an immediate cut under reduced motion', () => {
    const ease = new InsetEase(NONE)
    ease.retarget(PANEL, 0, true)
    expect(ease.value).toEqual(PANEL)
    expect(ease.step(FRAME_MS)).toBe(false)
  })

  it('cut() lands on the target at once (a window resize)', () => {
    const ease = new InsetEase(NONE)
    ease.retarget(PANEL, 0, false)
    ease.step(FRAME_MS)
    ease.cut()
    expect(ease.value).toEqual(PANEL)
    expect(ease.step(2 * FRAME_MS)).toBe(false)
  })

  it('a change part way starts from what is drawn, not from the old target', () => {
    const ease = new InsetEase(NONE)
    ease.retarget(PANEL, 0, false)
    ease.step(INSET_EASE_MS / 2)
    const midway = ease.value.right
    ease.retarget(NONE, INSET_EASE_MS / 2, false)
    expect(ease.value.right).toBe(midway)
    ease.step(INSET_EASE_MS / 2 + FRAME_MS)
    expect(Math.abs(ease.value.right - midway)).toBeLessThan(midway * 0.15)
  })

  it('a frame stamped before the change leaves the start where it was', () => {
    // requestAnimationFrame's timestamp is the frame's start, which can precede performance.now().
    const ease = new InsetEase(NONE)
    ease.retarget(PANEL, 1000, false)
    ease.step(990)
    expect(ease.value.right).toBe(0)
  })

  it('a target equal to what is drawn lands at once, with no ease to run', () => {
    const ease = new InsetEase(NONE)
    // Aim at the panel, then back at the value being drawn: the ease stops there.
    ease.retarget(PANEL, 1000, false)
    const drawn = ease.value
    ease.retarget(drawn, 1000, false)
    expect(ease.step(1000 + FRAME_MS)).toBe(false)
    expect(ease.value).toEqual(drawn)
  })

  it('asking for the inset already in force does not start an ease', () => {
    const ease = new InsetEase(PANEL)
    ease.retarget({ ...PANEL }, 0, false)
    expect(ease.step(FRAME_MS)).toBe(false)
    expect(ease.value).toEqual(PANEL)
  })

  it('the curve runs 0 to 1, rising and slowing', () => {
    expect(easeOutQuad(0)).toBe(0)
    expect(easeOutQuad(1)).toBe(1)
    expect(easeOutQuad(0.5)).toBeGreaterThan(0.5)
    expect(easeOutQuad(-1)).toBe(0)
    expect(easeOutQuad(2)).toBe(1)
  })
})

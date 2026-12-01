/**
 * Watching the preview's camera from a spec: where it is (`data-orrery-camera`), where every draw
 * since a mark put it, and when it has stopped. Shared by the return-home (#304), flight re-aim
 * (#336) and resize-to-a-frame (#365) specs.
 */
import { expect, type Page } from '@playwright/test'

export type Vec = readonly [number, number, number]

/**
 * Records the camera's position (the offset from its target plus the target, the six numbers of
 * `data-orrery-camera`) at every draw after `__markClose()`. A cut puts the camera at its end in
 * the first drawn step; a flight is drawn part way along. (The offset's own length is no guide: a
 * ship flight turns toward the destination first, which changes it at once.)
 */
export async function watchCamera(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __positions: Vec[]; __markClose: () => void }
    const at = (raw: string): Vec => {
      const [ox = 0, oy = 0, oz = 0, tx = 0, ty = 0, tz = 0] = raw.split(',').map(Number)
      return [ox + tx, oy + ty, oz + tz]
    }
    w.__positions = []
    let marked = false
    w.__markClose = () => {
      w.__positions = []
      marked = true
    }
    new MutationObserver((records) => {
      if (!marked) return
      for (const r of records) {
        w.__positions.push(at((r.target as HTMLElement).getAttribute('data-orrery-camera') ?? ''))
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-orrery-camera'],
    })
  })
}

export const cameraNow = (page: Page): Promise<{ position: Vec; offset: number }> =>
  page.evaluate(() => {
    const raw = document
      .querySelector('canvas[data-orrery-webgl]')
      ?.getAttribute('data-orrery-camera')
    const [ox = 0, oy = 0, oz = 0, tx = 0, ty = 0, tz = 0] = (raw ?? '').split(',').map(Number)
    return {
      position: [ox + tx, oy + ty, oz + tz] as [number, number, number],
      offset: Math.hypot(ox, oy, oz),
    }
  })

export const drawnPositions = (page: Page): Promise<Vec[]> =>
  page.evaluate(() => (window as unknown as { __positions: Vec[] }).__positions)

export const gap = (a: Vec, b: Vec): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Waits until the camera has stopped moving in and out (a state, not a time), and says where. */
export async function settled(page: Page): Promise<{ position: Vec; offset: number }> {
  let previous = -1
  await expect
    .poll(
      async () => {
        const { offset } = await cameraNow(page)
        const still = previous > 0 && Math.abs(offset - previous) <= previous * 1e-3
        previous = offset
        return still
      },
      { intervals: [250], timeout: 30_000 },
    )
    .toBe(true)
  return cameraNow(page)
}

/** How far the camera is from `from` now. */
export const awayFrom = async (page: Page, from: Vec): Promise<number> =>
  gap(from, (await cameraNow(page)).position)

/** Starts recording the camera's draws afresh (after `watchCamera`). */
export async function markDraws(page: Page): Promise<void> {
  await page.evaluate(() => {
    ;(window as unknown as { __markClose: () => void }).__markClose()
  })
}

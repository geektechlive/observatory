/**
 * Closing a stop, or pressing Back from one, flies the camera back out to home (#304, ADR 0040:
 * "flying back out returns you to the solar system"), behind the `?next=1` preview. Home is the
 * heliosphere frame, which a fresh load and the opening's end both settle on. Under reduced motion
 * the return is a cut. The classic `/orrery/` keeps its camera where it was when the inspector
 * closes (#265).
 */
import { expect, type Page, test } from '@playwright/test'

import { serveNearFeeds } from './nearPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { serveOrbitFeeds } from './orbitPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const HOME = 'heliosphere'
const panel = (page: Page) => page.locator('aside[data-destination]')
const close = (page: Page) =>
  panel(page).getByRole('button', { name: 'Back out to the solar system', exact: true })
const hash = (page: Page) => page.evaluate(() => window.location.hash)

/** Home, settled: the opening skipped, the camera on the home frame, no panel. */
async function openHome(page: Page, feeds: 'near' | 'orbit' = 'near'): Promise<void> {
  await offlineSun(page)
  if (feeds === 'orbit') await serveOrbitFeeds(page, { history: false })
  else await serveNearFeeds(page)
  await gotoPreview(page, { craft: false })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', HOME, { timeout: 60_000 })
  await expect(panel(page)).toHaveCount(0)
}

/** A visitor's pick: a new history entry, as a click on the object makes. */
async function pick(page: Page, place: string, focus: string | null): Promise<void> {
  await page.evaluate((p) => {
    window.location.hash = `#place=${p}`
  }, place)
  await expect(panel(page)).toBeVisible({ timeout: 60_000 })
  if (focus === null)
    await expect(orreryCanvas(page)).not.toHaveAttribute('data-orrery-focus', HOME)
  else
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', focus, {
      timeout: 60_000,
    })
}

// Earth is a body focus, Mars another, the Moon's stop is the Earth-Moon preset.
const STOPS = [
  ['earth', 'Earth'],
  ['mars', 'Mars'],
  ['moon', 'earth'],
] as const

test.describe('the camera returns home (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  for (const [place, focus] of STOPS) {
    test(`Close on ${place} flies back out to the home frame`, async ({ page }) => {
      await openHome(page)
      await pick(page, place, focus)
      await close(page).click()
      await expect(panel(page)).toHaveCount(0)
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', HOME, {
        timeout: 30_000,
      })
    })

    test(`Back from ${place} flies back out to the home frame`, async ({ page }) => {
      await openHome(page)
      await pick(page, place, focus)
      await page.goBack()
      await expect(panel(page)).toHaveCount(0)
      await expect.poll(() => hash(page)).toBe('')
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', HOME, {
        timeout: 30_000,
      })
    })
  }

  // The Earth orbit stop applies the `orbit` preset itself, which must not read as the visitor's
  // own choice of view.
  test('Close on the Earth orbit stop flies back out to the home frame', async ({ page }) => {
    await openHome(page, 'orbit')
    await pick(page, 'earth-orbit', null)
    await close(page).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', HOME, { timeout: 30_000 })
  })

  // Beyond arrives at the heliosphere frame, which is home's: nothing to fly, and nothing breaks.
  test('Close on Beyond leaves the camera on the home frame', async ({ page }) => {
    await openHome(page)
    await pick(page, 'beyond', HOME)
    await close(page).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', HOME)
  })

  test('a preset the visitor chose while a stop was open is not overridden by Close', async ({
    page,
  }) => {
    await openHome(page)
    await pick(page, 'mars', 'Mars')
    await page.getByRole('button', { name: 'Controls' }).click()
    await page
      .getByRole('button', { name: /^Outer/ })
      .first()
      .click()
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'outer')
    await close(page).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'outer')
  })
})

type Vec = readonly [number, number, number]

/**
 * Records the camera's position (the offset from its target plus the target, the six numbers of
 * `data-orrery-camera`) at every draw after `__markClose()`. A cut puts the camera at its end in
 * the first drawn step; a flight is drawn part way along. (The offset's own length is no guide: a
 * ship flight turns toward the destination first, which changes it at once.)
 */
async function watchCamera(page: Page): Promise<void> {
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

const cameraNow = (page: Page): Promise<{ position: Vec; offset: number }> =>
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

const drawnPositions = (page: Page): Promise<Vec[]> =>
  page.evaluate(() => (window as unknown as { __positions: Vec[] }).__positions)

const gap = (a: Vec, b: Vec): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Waits until the camera has stopped moving in and out (a state, not a time), and says where. */
async function settled(page: Page): Promise<{ position: Vec; offset: number }> {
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
const awayFrom = async (page: Page, from: Vec): Promise<number> =>
  gap(from, (await cameraNow(page)).position)

/**
 * Open Mars, let the camera arrive, close it, and let it settle. How far it travelled between the
 * two, and how far from Mars each draw after the click was. Each end is waited for twice: until
 * the camera is well away from where it was (a flight that has not begun, or is turning, reads as
 * stopped), then until it has stopped.
 */
async function closeMars(page: Page): Promise<{ travelled: number; fromStart: number[] }> {
  await watchCamera(page)
  await openHome(page)
  const home = (await settled(page)).position
  await pick(page, 'mars', 'Mars')
  await expect.poll(() => awayFrom(page, home), { timeout: 30_000 }).toBeGreaterThan(10)
  const start = (await settled(page)).position
  await page.evaluate(() => {
    ;(window as unknown as { __markClose: () => void }).__markClose()
  })
  await close(page).click()
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', HOME, { timeout: 30_000 })
  await expect.poll(() => awayFrom(page, start), { timeout: 30_000 }).toBeGreaterThan(10)
  const end = (await settled(page)).position
  const drawn = await drawnPositions(page)
  return { travelled: gap(start, end), fromStart: drawn.map((d) => gap(start, d)) }
}

/** The draws that were neither at Mars nor at home: a flight leaves some, a cut none. */
const partWay = (travelled: number, fromStart: readonly number[]): number =>
  fromStart.filter((d) => d > travelled * 0.1 && d < travelled * 0.9).length

test.describe('under reduced motion the return is a cut', () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })

  test('Close on Mars draws the camera at home in one step, with no flight', async ({ page }) => {
    const { travelled, fromStart } = await closeMars(page)
    expect(travelled).toBeGreaterThan(10)
    // No draw part way, and the last one is at home. (A clock tick's draw between the mark and
    // the click may still show Mars, so the first draw is not asked to be at home.)
    expect(partWay(travelled, fromStart)).toBe(0)
    expect(fromStart.at(-1) ?? 0).toBeGreaterThan(travelled * 0.9)
    // And the loop is really idle, not just reporting it (as moon-mars-near-beyond checks).
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
      timeout: 30_000,
    })
    const draws = async () => Number(await orreryCanvas(page).getAttribute('data-orrery-draws'))
    const before = await draws()
    await page.waitForTimeout(2000)
    expect(await draws()).toBeLessThanOrEqual(before + 3)
  })
})

test.describe('without reduced motion the return is a flight', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('Close on Mars draws the camera part way out on the way to home', async ({ page }) => {
    const { travelled, fromStart } = await closeMars(page)
    expect(travelled).toBeGreaterThan(10)
    expect(partWay(travelled, fromStart)).toBeGreaterThan(0)
  })
})

test.describe('the classic /orrery/ keeps its camera on Close', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('Close on the inspector leaves the camera on the object', async ({ page }) => {
    await offlineSun(page)
    await serveNearFeeds(page)
    await page.goto('/orrery/#focus=Mars')
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Mars', {
      timeout: 60_000,
    })
    await page.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Mars', exact: true })).toHaveCount(0)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
      timeout: 30_000,
    })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Mars')
  })
})

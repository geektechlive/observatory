/**
 * Closing a stop, or pressing Back from one, flies the camera back out to home (#304, ADR 0040:
 * "flying back out returns you to the solar system"), behind the `?next=1` preview. Home is the
 * heliosphere frame, which a fresh load and the opening's end both settle on. Under reduced motion
 * the return is a cut. The classic `/orrery/` keeps its camera where it was when the inspector
 * closes (#265).
 */
import { expect, type Page, test } from '@playwright/test'

import { awayFrom, drawnPositions, gap, markDraws, settled, watchCamera } from './cameraWatch'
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
  await markDraws(page)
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

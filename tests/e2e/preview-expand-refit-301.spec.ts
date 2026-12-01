/**
 * Expand keeps the destination body whole (#301, ADR 0040), behind `?next=1`. Expand widens the
 * panel to most of the stage; the camera used to keep its arrival framing, so the body (200 px in
 * radius at 1440) was cut off by the panel with about 380 px of stage left. The renderer now refits
 * the stop's distance to the stage the view inset leaves (a cut under reduced motion, one eased
 * blend otherwise), and Collapse brings the arrival size back.
 *
 * The body is read from `data-orrery-focus-px` ("x,y,radiusPx", canvas px, drawn through the view
 * offset) and the stage the panel leaves from `data-orrery-inset` ("right,bottom,top").
 *
 * On a phone Expand takes the whole screen (the sheet is `inset: 0` and opaque), so there is no
 * stage left to fit and the camera keeps its framing; what a phone must keep is the body whole in
 * the stage above the lifted sheet, before Expand and after Collapse.
 */
import { expect, type Page, test } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { gotoPreview } from './openingPayload'
import { waitForPanel } from './panelHelpers'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const panel = (page: Page) => page.locator('aside[data-destination]')

interface Disc {
  x: number
  y: number
  r: number
}

async function disc(page: Page): Promise<Disc> {
  const raw = (await canvas(page).getAttribute('data-orrery-focus-px')) ?? ''
  const [x = Number.NaN, y = Number.NaN, r = Number.NaN] = raw.split(',').map(Number)
  return { x, y, r }
}

async function inset(page: Page): Promise<{ right: number; bottom: number; top: number }> {
  const raw = (await canvas(page).getAttribute('data-orrery-inset')) ?? '0,0,0'
  const [right = 0, bottom = 0, top = 0] = raw.split(',').map(Number)
  return { right, bottom, top }
}

/** Whether the whole disc lies in the stage the panel leaves (1 px of slack for rounding). */
async function insideStage(page: Page, width: number, height: number): Promise<boolean> {
  const d = await disc(page)
  const i = await inset(page)
  return (
    d.x - d.r >= -1 &&
    d.x + d.r <= width - i.right + 1 &&
    d.y - d.r >= i.top - 1 &&
    d.y + d.r <= height - i.bottom + 1
  )
}

/** Resolves with the disc once two reads 400 ms apart agree: the flight and any refit are done. */
async function settled(page: Page): Promise<Disc> {
  let last: Disc = { x: Number.NaN, y: Number.NaN, r: Number.NaN }
  await expect
    .poll(
      async () => {
        const now = await disc(page)
        // A blend eases in: its first 150 ms barely move, so equal reads are not enough. The loop
        // must also be idle (nothing flying, the drift held).
        const idle = (await canvas(page).getAttribute('data-orrery-animating')) === 'false'
        const stable =
          idle &&
          now.r > 10 &&
          Math.abs(now.r - last.r) < 0.5 &&
          Math.abs(now.x - last.x) < 1 &&
          Math.abs(now.y - last.y) < 1
        last = now
        return stable
      },
      { timeout: 60_000, intervals: [400] },
    )
    .toBe(true)
  return last
}

async function openStop(page: Page, place: string, key: string): Promise<void> {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await gotoPreview(page)
  // Pause motion, so the disc is steady to measure and the loop idles: a key press would hold the
  // drift only until the stop's arrival, which frees it.
  // (Under reduced motion there is no control and no motion.)
  const pause = page.getByRole('button', { name: 'Pause motion' })
  if ((await pause.count()) > 0) await pause.click()
  await page.evaluate((p) => {
    window.location.hash = `#place=${p}`
  }, place)
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', key, { timeout: 60_000 })
  await waitForPanel(page)
}

const expand = (page: Page) => panel(page).getByRole('button', { name: 'Expand' })
const collapse = (page: Page) => panel(page).getByRole('button', { name: 'Collapse' })

test.describe('1440 px', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  // Earth and the Sun arrive 200 px in radius, more than the stage Expand leaves; Jupiter arrives
  // 54 px and already fits, so it must be left exactly as it was.
  for (const stop of [
    { place: 'earth', key: 'Earth', shrinks: true },
    { place: 'sun', key: 'Sun', shrinks: true },
    { place: 'jupiter', key: 'Jupiter', shrinks: false },
  ]) {
    test(`${stop.key}: Expand refits the body into the stage that is left, and Collapse brings it back`, async ({
      page,
    }) => {
      await openStop(page, stop.place, stop.key)
      const before = await settled(page)
      expect(await insideStage(page, 1440, 900)).toBe(true)
      const landed = await canvas(page).getAttribute('data-orrery-landed')
      expect(landed).toBe(stop.key)

      await expand(page).click()
      await expect(panel(page)).toHaveAttribute('data-expanded', '')
      await expect.poll(async () => (await inset(page)).right).toBeGreaterThan(900)
      const wide = await settled(page)
      expect(await insideStage(page, 1440, 900)).toBe(true)
      // Smaller, so it fits, but still a body and not a speck; one that already fits is untouched.
      if (stop.shrinks) {
        expect(wide.r).toBeLessThan(before.r)
        expect(wide.r).toBeGreaterThan(60)
      } else {
        expect(Math.abs(wide.r - before.r)).toBeLessThan(1)
      }
      // The panel stays open on the same pick: a refit is not a new landing.
      await expect(panel(page)).toBeVisible()
      expect(await canvas(page).getAttribute('data-orrery-landed')).toBe(landed)

      await collapse(page).click()
      await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
      await expect.poll(async () => (await inset(page)).right).toBeLessThan(700)
      const after = await settled(page)
      expect(Math.abs(after.r - before.r)).toBeLessThan(1)
      expect(await insideStage(page, 1440, 900)).toBe(true)
    })
  }
})

test.describe('1440 px, changes that come while a refit or a flight is running', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('Expand then Collapse at once ends at the arrival size, not the expanded one', async ({
    page,
  }) => {
    await openStop(page, 'earth', 'Earth')
    const before = await settled(page)
    await expand(page).click()
    // Inside the Expand's 0.9 s blend.
    await collapse(page).click()
    await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
    const after = await settled(page)
    expect(Math.abs(after.r - before.r)).toBeLessThan(1)
    expect(await insideStage(page, 1440, 900)).toBe(true)
  })

  test('Collapse then Expand at once ends whole', async ({ page }) => {
    await openStop(page, 'earth', 'Earth')
    await settled(page)
    await expand(page).click()
    await collapse(page).click()
    await expand(page).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    await expect.poll(async () => (await inset(page)).right).toBeGreaterThan(900)
    await settled(page)
    expect(await insideStage(page, 1440, 900)).toBe(true)
  })

  test('picking another stop with the panel expanded arrives whole', async ({ page }) => {
    await openStop(page, 'earth', 'Earth')
    await settled(page)
    await expand(page).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    await page.evaluate(() => {
      window.location.hash = '#place=sun'
    })
    await expect(canvas(page)).toHaveAttribute('data-orrery-landed', 'Sun', { timeout: 60_000 })
    await waitForPanel(page)
    await settled(page)
    expect(await insideStage(page, 1440, 900)).toBe(true)
  })

  test('a window that shrinks while expanded keeps the body whole', async ({ page }) => {
    await openStop(page, 'earth', 'Earth')
    await settled(page)
    await expand(page).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    await settled(page)
    await page.setViewportSize({ width: 1100, height: 900 })
    await expect.poll(async () => (await inset(page)).right).toBeGreaterThan(700)
    await settled(page)
    expect(await insideStage(page, 1100, 900)).toBe(true)
  })
})

test.describe('1440 px, reduced motion', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('Earth: Expand cuts to the refit, with no blend', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openStop(page, 'earth', 'Earth')
    const before = await settled(page)
    await expand(page).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    await expect.poll(async () => (await inset(page)).right).toBeGreaterThan(900)
    // A cut: the next frame already has it whole, and the loop is not left flying.
    await expect.poll(() => insideStage(page, 1440, 900), { timeout: 3000 }).toBe(true)
    expect((await disc(page)).r).toBeLessThan(before.r)
    await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
      timeout: 5000,
    })
  })
})

test.describe('390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  for (const stop of [
    { place: 'earth', key: 'Earth' },
    { place: 'sun', key: 'Sun' },
    { place: 'jupiter', key: 'Jupiter' },
  ]) {
    test(`${stop.key}: whole above the lifted sheet, and the same after Expand and Collapse`, async ({
      page,
    }) => {
      await openStop(page, stop.place, stop.key)
      const before = await settled(page)
      expect(await insideStage(page, 390, 844)).toBe(true)

      // Expand takes the whole screen: there is no stage to fit, so the framing is left alone.
      await expand(page).click()
      await expect(panel(page)).toHaveAttribute('data-expanded', '')
      await page.waitForTimeout(1500)
      await collapse(page).click()
      await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
      await expect.poll(async () => (await inset(page)).bottom).toBeLessThan(700)
      const after = await settled(page)
      expect(Math.abs(after.r - before.r)).toBeLessThan(1)
      expect(await insideStage(page, 390, 844)).toBe(true)
    })
  }
})

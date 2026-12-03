/**
 * The Sun's corona stays in the stage after Expand (#372, ADR 0040), behind `?next=1`. #301 refits
 * the disc to the stage the expanded panel leaves, but the live Sun draws a glow wider than its
 * disc, so at 1440 x 900 the disc fit and the glow ran off both edges. The fit now counts the
 * halo (`stopFitPx`).
 *
 * The live frame is served as an all-white SUVI frame: the renderer fades it toward its edge, so
 * what is drawn is a white disc with a corona that fades to black. The stage's own edge columns
 * are then read from a real screenshot: a clipped glow leaves them lit.
 */
import { expect, type Page, test } from '@playwright/test'
import sharp from 'sharp'

import { serveEarthFeeds } from './earthPayload'
import { gotoPreview } from './openingPayload'
import { waitForPanel } from './panelHelpers'

test.setTimeout(120_000)
test.use({ viewport: { width: 1440, height: 900 } })

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const panel = (page: Page) => page.locator('aside[data-destination]')

const FRAME_PATH =
  '/images/animations/suvi/primary/171/or_suvi-l2-ci171_g19_s20261107T022000Z_e20261107T022400Z_v1-0-2.png'
/** The edge columns of the stage may carry at most this much of the glow's last, faintest fade. */
const EDGE_MAX = 24

async function serveWhiteSun(page: Page): Promise<void> {
  const white = await sharp({
    create: { width: 1280, height: 1280, channels: 3, background: '#ffffff' },
  })
    .png()
    .toBuffer()
  await page.route(
    'https://services.swpc.noaa.gov/products/animations/suvi-primary-171.json',
    (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ url: FRAME_PATH }]),
      }),
  )
  await page.route(`https://services.swpc.noaa.gov${FRAME_PATH}`, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
      body: white,
    }),
  )
}

async function reading(page: Page, name: string): Promise<number[]> {
  const raw = (await canvas(page).getAttribute(name)) ?? ''
  return raw.split(',').map(Number)
}

/** The mean brightness (0 to 255) of a block of the screenshot. */
async function brightness(
  shot: Buffer,
  area: { left: number; top: number; width: number; height: number },
): Promise<number> {
  const { data } = await sharp(shot)
    .extract(area)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return data.reduce((sum, v) => sum + v, 0) / data.length
}

test('after Expand the Sun is whole with its corona, not only its disc', async ({ page }) => {
  await serveEarthFeeds(page)
  await serveWhiteSun(page)
  await gotoPreview(page)
  const pause = page.getByRole('button', { name: 'Pause motion' })
  if ((await pause.count()) > 0) await pause.click()
  await page.evaluate(() => {
    window.location.hash = '#place=sun'
  })
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Sun', { timeout: 60_000 })
  await expect(canvas(page)).toHaveAttribute('data-orrery-sun', 'live', { timeout: 30_000 })
  await waitForPanel(page)
  await panel(page).getByRole('button', { name: 'Expand' }).click()
  await expect(panel(page)).toHaveAttribute('data-expanded', '')
  await expect.poll(async () => (await reading(page, 'data-orrery-inset'))[0]).toBeGreaterThan(900)
  // The blend is done and the loop idle: the frame is the landed one.
  await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', { timeout: 30_000 })
  await page.waitForTimeout(600)

  const [x = 0, y = 0, r = 0] = await reading(page, 'data-orrery-focus-px')
  const [right = 0] = await reading(page, 'data-orrery-inset')
  const stageRight = Math.floor(1440 - right)
  const shot = await page.screenshot()

  // The glow is drawn: the middle of the disc is white.
  expect(
    await brightness(shot, {
      left: Math.round(x) - 4,
      top: Math.round(y) - 4,
      width: 8,
      height: 8,
    }),
  ).toBeGreaterThan(200)
  // The disc fits, and the glow's reach has not run into either edge of the stage.
  expect(x - r).toBeGreaterThan(0)
  expect(x + r).toBeLessThan(stageRight)
  const band = { top: Math.round(y) - 30, height: 60 }
  const left = await brightness(shot, { ...band, left: 0, width: 3 })
  const edge = await brightness(shot, { ...band, left: stageRight - 3, width: 3 })
  expect(left, 'the stage left edge').toBeLessThan(EDGE_MAX)
  expect(edge, 'the stage right edge').toBeLessThan(EDGE_MAX)
})

/**
 * Deselecting at the home (#265; rebuilt for #383 after the flip deleted the classic spec): a
 * click on empty space or Esc does what the destination panel's Close does; a drag does not.
 * "The stage shows its Guide button on desktop too (#266)" needs no test of its own: the Guide
 * button is a corner control now and `chrome.spec.ts` checks that it is there and opens the guide.
 */
import { expect, type Page, test } from '@playwright/test'

import { openHome } from './homeOpen'
import { moonPayload } from './moonPayload'
import { waitForPanel } from './panelHelpers'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(120_000)

async function openOn(page: Page, place: string, name: string) {
  await offlineSun(page)
  await page.route('**/api/orrery-bodies', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'X-Data-Age': '3600' },
      body: JSON.stringify(moonPayload()),
    }),
  )
  await openHome(page, `/#place=${place}&tab=now`, { controls: false })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
  await waitForPanel(page)
  await expect(title(page, name)).toBeVisible()
}

const title = (page: Page, name: string) =>
  page.locator('aside[data-destination]').getByRole('heading', { name, exact: true })

/** A point on the canvas, away from any body and any panel: half way down the left edge. */
async function emptySpot(page: Page) {
  const box = await page.locator('canvas[data-orrery-webgl]').boundingBox()
  if (!box) throw new Error('no canvas')
  const spot = { x: box.x + 40, y: box.y + box.height / 2 }
  // The corner's own controls and the labels sit above the canvas: find a spot that is the canvas.
  const tag = await page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.tagName, spot)
  expect(tag).toBe('CANVAS')
  return spot
}

test('a click on empty space deselects; the address drops the place', async ({ page }) => {
  await openOn(page, 'mars', 'Mars')
  const { x, y } = await emptySpot(page)
  await page.mouse.click(x, y)
  await expect(page.locator('aside[data-destination]')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => window.location.hash)).not.toContain('place=')
})

test('a drag on empty space turns the camera and keeps the selection', async ({ page }) => {
  await openOn(page, 'mars', 'Mars')
  const canvas = page.locator('canvas[data-orrery-webgl]')
  const before = await canvas.getAttribute('data-orrery-camera')
  const { x, y } = await emptySpot(page)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y + 10, { steps: 6 })
  await page.mouse.up()
  // The camera really turned, and the selection stayed.
  await expect.poll(() => canvas.getAttribute('data-orrery-camera')).not.toBe(before)
  await expect(title(page, 'Mars')).toBeVisible()
})

test('Esc deselects; with the guide open it only closes the guide', async ({ page }) => {
  await openOn(page, 'mars', 'Mars')
  const guide = page.getByRole('complementary', { name: 'Guide', exact: true })
  await page.getByRole('button', { name: 'Guide', exact: true }).first().click()
  await expect(guide).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(guide).toHaveCount(0)
  await expect(title(page, 'Mars')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(title(page, 'Mars')).toHaveCount(0)
})

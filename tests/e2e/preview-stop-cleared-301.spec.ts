/**
 * A frame preset is not a stop (#301 follow-up), behind the `?next=1` preview. The renderer keeps a
 * stop's arrival distance (`this.stop`) to refit it when the panel's width changes; a later pick of
 * a frame (the Moon is the Earth-Moon preset) must forget it, or Expand pulls the camera to the
 * previous stop's distance (Earth's) and out of the Moon's frame.
 */
import { expect, type Page, test } from '@playwright/test'

import { settled, watchCamera } from './cameraWatch'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

test.use({ viewport: { width: 1440, height: 900 } })

const panel = (page: Page) => page.locator('aside[data-destination]')

async function openHome(page: Page, url?: string): Promise<void> {
  await watchCamera(page)
  await offlineSun(page)
  await serveNearFeeds(page)
  await gotoPreview(page, url === undefined ? { craft: false } : { craft: false, url })
}

/** The camera's distance from its target once the Moon's panel is expanded and the camera rests. */
async function expandedMoonOffset(page: Page): Promise<number> {
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'naif:301', {
    timeout: 60_000,
  })
  await panel(page).getByRole('button', { name: 'Expand', exact: true }).click()
  await expect(panel(page)).toHaveAttribute('data-expanded', /.*/, { timeout: 10_000 })
  return (await settled(page)).offset
}

test('after Earth, picking the Moon and expanding keeps the Moon frame', async ({
  page,
  context,
}) => {
  // The Moon picked straight away: what its frame looks like expanded.
  const direct = await context.newPage()
  await openHome(direct, '/?next=1#place=moon')
  const expected = await expandedMoonOffset(direct)
  await direct.close()

  // Earth first (a stop with an arrival distance), then the Moon.
  await openHome(page)
  await page.evaluate(() => {
    window.location.hash = '#place=earth'
  })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
    timeout: 60_000,
  })
  await page.evaluate(() => {
    window.location.hash = '#place=moon'
  })
  const actual = await expandedMoonOffset(page)

  expect(Math.abs(actual - expected) / expected).toBeLessThan(0.02)
})

/**
 * A change to the stage while the fly-home runs re-aims the flight instead of cutting it (#336),
 * behind the `?next=1` preview. A window resize (or a view-inset change, which takes the same
 * `refitPreset` path) used to cut the camera straight to home: the visitor landed at home but
 * jumped instead of flying. Now the flight keeps drawing and ends framed for the stage as it is
 * then. The classic site's presets still cut on a refit (their flights are 0.9 s blends).
 */
import { expect, type Page, test } from '@playwright/test'

import {
  awayFrom,
  cameraNow,
  drawnPositions,
  gap,
  markDraws,
  settled,
  type Vec,
  watchCamera,
} from './cameraWatch'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const WIDE = { width: 1440, height: 900 }
const NARROW = { width: 1440, height: 560 }

test.use({ viewport: WIDE })

const panel = (page: Page) => page.locator('aside[data-destination]')

async function openHome(page: Page): Promise<void> {
  await offlineSun(page)
  await serveNearFeeds(page)
  await gotoPreview(page, { craft: false })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere', {
    timeout: 60_000,
  })
}

test('a resize mid-flight home re-aims the flight: it keeps drawing, and ends framed for the new stage', async ({
  page,
}) => {
  await watchCamera(page)
  await openHome(page)

  // What home looks like at each size, at rest: the framings to end in.
  const framedWide = (await settled(page)).offset
  await page.setViewportSize(NARROW)
  const framedNarrow = (await settled(page)).offset
  await page.setViewportSize(WIDE)
  await settled(page)
  // The sizes must frame home differently for this test to mean anything.
  expect(Math.abs(framedNarrow - framedWide) / framedWide).toBeGreaterThan(0.02)

  // Fly to Mars, then close it: the flight home.
  await page.evaluate(() => {
    window.location.hash = '#place=mars'
  })
  await expect(panel(page)).toBeVisible({ timeout: 60_000 })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Mars', {
    timeout: 60_000,
  })
  const atMars = (await settled(page)).position
  await panel(page).getByRole('button', { name: 'Back out to the solar system' }).click()
  await expect(panel(page)).toHaveCount(0)
  await expect.poll(() => awayFrom(page, atMars), { timeout: 30_000 }).toBeGreaterThan(10)

  // Mid-flight: the window shortens. Record what is drawn from the moment the stage has the new
  // size, so a draw before the resize reached the renderer cannot stand in for a flight.
  await page.setViewportSize(NARROW)
  await expect
    .poll(() => orreryCanvas(page).evaluate((c) => c.clientHeight), { intervals: [20] })
    .toBeLessThanOrEqual(NARROW.height)
  const here: Vec = (await cameraNow(page)).position
  await markDraws(page)
  const end = (await settled(page)).position
  const travelled = gap(here, end)
  expect(travelled).toBeGreaterThan(10)
  const drawn = (await drawnPositions(page)).map((d) => gap(here, d))
  const partWay = drawn.filter((d) => d > travelled * 0.1 && d < travelled * 0.9).length
  expect(partWay).toBeGreaterThan(0)

  // And it landed framed for the short stage, not for the tall one it set out with.
  expect(Math.abs((await cameraNow(page)).offset - framedNarrow) / framedNarrow).toBeLessThan(0.02)
})

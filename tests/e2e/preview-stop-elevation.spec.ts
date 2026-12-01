/**
 * A stop is seen from above (#348, ADR 0038 addendum 2026-11-30): on arrival the camera stands at
 * STOP_ELEVATION_DEG above the orbit plane, like the approved stills, so the other orbits and
 * labels do not cross the body. The classic /orrery/ fly-in keeps its own framing.
 *
 * The elevation is read from `data-orrery-camera` ("offset xyz, target xyz", scene units): the
 * scene's y is the ecliptic's normal, so the elevation is asin(y / |offset|).
 */
import { expect, type Page, test } from '@playwright/test'

import { STOP_ELEVATION_DEG } from '../../src/components/orrery/three/arrival'
import { serveEarthFeeds } from './earthPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

test.use({ viewport: { width: 1440, height: 900 } })

const TOLERANCE_DEG = 3

async function elevation(page: Page): Promise<number> {
  const raw = (await orreryCanvas(page).getAttribute('data-orrery-camera')) ?? ''
  const [x = 0, y = 0, z = 0] = raw.split(',').map(Number)
  return (Math.asin(y / Math.hypot(x, y, z)) * 180) / Math.PI
}

async function stopAt(page: Page, place: string, key: string) {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await gotoPreview(page)
  await page.evaluate((p) => {
    window.location.hash = `#place=${p}`
  }, place)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', key, { timeout: 60_000 })
  // Landed: the renderer says so once the flight is in (#349).
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', key, { timeout: 60_000 })
}

for (const [place, key] of [
  ['earth', 'Earth'],
  ['sun', 'Sun'],
  ['mars', 'Mars'],
] as const) {
  test(`${key} is seen from ${STOP_ELEVATION_DEG} degrees above the orbit plane`, async ({
    page,
  }) => {
    await stopAt(page, place, key)

    expect(Math.abs((await elevation(page)) - STOP_ELEVATION_DEG)).toBeLessThan(TOLERANCE_DEG)
  })
}

for (const [place, key] of [
  ['earth', 'Earth'],
  ['mars', 'Mars'],
] as const) {
  test(`${key} arrives with its sunlit hemisphere facing the camera`, async ({ page }) => {
    await stopAt(page, place, key)

    // The Sun is the scene's origin: the Sun is `-target` from the body, the camera `offset` from it.
    const raw = (await orreryCanvas(page).getAttribute('data-orrery-camera')) ?? ''
    const [ox = 0, oy = 0, oz = 0, tx = 0, ty = 0, tz = 0] = raw.split(',').map(Number)
    const dot = -(ox * tx + oy * ty + oz * tz) / (Math.hypot(ox, oy, oz) * Math.hypot(tx, ty, tz))
    expect(dot).toBeGreaterThan(0)
  })
}

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('the cut to a stop is at the same elevation', async ({ page }) => {
    await stopAt(page, 'earth', 'Earth')

    expect(Math.abs((await elevation(page)) - STOP_ELEVATION_DEG)).toBeLessThan(TOLERANCE_DEG)
  })
})

test('the classic /orrery/ keeps its own framing: no stop elevation there', async ({ page }) => {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await page.goto('/orrery/#focus=Earth')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', {
    timeout: 60_000,
  })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
    timeout: 60_000,
  })

  // The classic fly-in approaches Earth from its sunlit side in the orbit plane, not from above.
  expect(Math.abs((await elevation(page)) - STOP_ELEVATION_DEG)).toBeGreaterThan(TOLERANCE_DEG)
})

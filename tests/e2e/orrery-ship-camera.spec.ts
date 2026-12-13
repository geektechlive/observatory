/**
 * The ship camera (#279, ADR 0040): the `?next=1` preview turns then flies, orbits slowly on
 * arrival and drifts at home; input pauses the drift, reduced motion cuts it, and a hidden
 * page lets the frame loop go. The default `/orrery/` stays classic with no drift.
 */
import { expect, type Page, test } from '@playwright/test'

import { moonPayload } from './moonPayload'
import { mockApproach, serveNeo } from './neoPayload'
import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'

/** A close approach, as the near-focus framing spec makes one. */
const NEAR_FLAGS = { pha: true, riskListed: false }

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')

/** The camera's azimuth round its target, degrees, from `data-orrery-camera` (offset, target). */
async function azimuth(page: Page): Promise<number> {
  const raw = (await canvas(page).getAttribute('data-orrery-camera')) ?? '0,0,0,0,0,0'
  const [x = 0, , z = 0] = raw.split(',').map(Number)
  return (Math.atan2(z, x) * 180) / Math.PI
}

/** The camera's position (offset plus target) from `data-orrery-camera`. */
async function position(page: Page): Promise<[number, number, number]> {
  const raw = (await canvas(page).getAttribute('data-orrery-camera')) ?? '0,0,0,0,0,0'
  const [ox = 0, oy = 0, oz = 0, tx = 0, ty = 0, tz = 0] = raw.split(',').map(Number)
  return [ox + tx, oy + ty, oz + tz]
}

const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180

/** Degrees swept in `ms`, wall time. */
async function sweptIn(page: Page, ms: number): Promise<number> {
  const a = await azimuth(page)
  const t0 = Date.now()
  await page.waitForTimeout(ms)
  const b = await azimuth(page)
  return Math.abs(wrap(b - a)) / ((Date.now() - t0) / 1000)
}

test('/?next=1 is the ship style and drifts at home at about 1.2 degrees a second', async ({
  page,
}) => {
  await offlineSun(page)
  await gotoPreview(page)
  await expect(canvas(page)).toHaveAttribute('data-orrery-flight-style', 'ship', {
    timeout: 60_000,
  })
  await expect(canvas(page)).toHaveAttribute('data-orrery-drift', 'on')
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 30_000 })
  const rate = await sweptIn(page, 4000)
  // The exact rate is a unit test; a loaded runner's slow frames read a little low here.
  expect(rate).toBeGreaterThan(0.5)
  expect(rate).toBeLessThan(1.6)
})

for (const goes of ['hidden', 'removed'] as const) {
  test(`a label ${goes} from under the pointer lets the drift go on once the pointer moves (#399)`, async ({
    page,
  }) => {
    await offlineSun(page)
    await gotoPreview(page)
    await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 30_000 })
    // A label of our own, where the test can find it: the real ones move.
    await page.locator('[data-orrery-labels]').evaluate((layer) => {
      const label = document.createElement('button')
      label.id = 'test-label'
      label.style.cssText =
        'position:fixed;left:200px;top:400px;width:120px;height:60px;z-index:99;pointer-events:auto'
      layer.append(label)
    })
    await page.mouse.move(260, 430)
    await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'false')
    await page.locator('#test-label').evaluate((label, how) => {
      if (how === 'removed') label.remove()
      else label.style.display = 'none'
    }, goes)
    await page.mouse.move(300, 700)
    await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true')
  })
}

test('a key press pauses the home drift and lets the loop stop', async ({ page }) => {
  await offlineSun(page)
  await gotoPreview(page)
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 60_000 })
  await page.keyboard.press('Shift')
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'false', { timeout: 5000 })
  await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', { timeout: 10_000 })
  const before = await azimuth(page)
  await page.waitForTimeout(2000)
  expect(Math.abs(wrap((await azimuth(page)) - before))).toBeLessThan(0.05)
})

test('a hidden page stops requesting frames for the drift, and a visible one resumes', async ({
  page,
}) => {
  await offlineSun(page)
  await gotoPreview(page)
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 60_000 })
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'false', { timeout: 5000 })
  await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', { timeout: 10_000 })
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 5000 })
})

test('picking Saturn flies in, then orbits slowly, and a key press pauses the orbit', async ({
  page,
}) => {
  await offlineSun(page)
  await gotoPreview(page)
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 60_000 })
  // A drifting label never holds still for the click's stability wait: pause it first, as a
  // visitor reaching for it would (any input pauses the drift).
  await page.keyboard.press('Shift')
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'false', { timeout: 5000 })
  await page.getByRole('button', { name: 'Saturn', exact: true }).first().click()
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Saturn')
  // The flight (turn, then straight in) runs with no drift, then the arrival orbit starts.
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 20_000 })
  const rate = await sweptIn(page, 3000)
  // The exact rate is a unit test; a loaded runner's slow frames read a little low here.
  expect(rate).toBeGreaterThan(0.5)
  expect(rate).toBeLessThan(1.6)
  await page.keyboard.press('Shift')
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'false', { timeout: 5000 })
})

test('turning reduce motion on while the preview is open stops the drift at once', async ({
  page,
}) => {
  await offlineSun(page)
  await gotoPreview(page)
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 60_000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'false', { timeout: 5000 })
  await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', { timeout: 10_000 })
  const before = await azimuth(page)
  await page.waitForTimeout(2000)
  expect(Math.abs(wrap((await azimuth(page)) - before))).toBeLessThan(0.05)
})

test('the inspector closing during an arrival orbit flies the camera home (#304)', async ({
  page,
}) => {
  await offlineSun(page)
  await serveNeo(page, [mockApproach('2026 TZ9', [0.04, 0, 0.005], [0, 0, 0], 1, NEAR_FLAGS)])
  const payload = moonPayload()
  await page.route('**/api/orrery-bodies', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'X-Data-Age': '3600' },
      body: JSON.stringify(payload),
    }),
  )
  await gotoPreview(page, { craft: false })
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 60_000 })
  await page.keyboard.press('Shift')
  await page.getByRole('combobox', { name: 'Find a body' }).fill('2026 TZ9')
  await page
    .getByRole('option', { name: /^2026 TZ9/ })
    .first()
    .click()
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'sb:2026 TZ9')
  // The flight lands in the arrival orbit; let it turn about 10 degrees.
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 30_000 })
  const start = await azimuth(page)
  await page.waitForTimeout(8000)
  const before = await azimuth(page)
  const turned = Math.abs(wrap(before - start))
  expect(turned).toBeGreaterThan(3)
  const here = await position(page)
  await page.getByRole('button', { name: 'Back out to the solar system', exact: true }).click()
  // The preview's Close takes the camera back out to the home frame (ADR 0040), from where the
  // orbit left it. It used to leave the camera where it was; the classic /orrery/ still does.
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere', {
    timeout: 30_000,
  })
  // The focus is set when the flight is asked for: the camera really moves out to home.
  await expect
    .poll(
      async () => {
        const now = await position(page)
        return Math.hypot(now[0] - here[0], now[1] - here[1], now[2] - here[2])
      },
      { timeout: 30_000 },
    )
    .toBeGreaterThan(10)
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('cuts everything: no drift at all, and the loop stops', async ({ page }) => {
    await offlineSun(page)
    await gotoPreview(page)
    await expect(canvas(page)).toHaveAttribute('data-orrery-flight-style', 'ship', {
      timeout: 60_000,
    })
    await expect(canvas(page)).toHaveAttribute('data-orrery-drift', 'off')
    await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
      timeout: 30_000,
    })
    await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'false')
    const before = await azimuth(page)
    await page.waitForTimeout(2000)
    expect(Math.abs(wrap((await azimuth(page)) - before))).toBeLessThan(0.05)
  })
})

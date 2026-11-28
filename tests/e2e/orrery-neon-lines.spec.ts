/**
 * A1 orbit lines (#278, ADR 0040): the preview (`?next=1`) draws the orrery's orbits as neon
 * tubes, the default `/orrery/` keeps today's 1 px lines, the A1 shaders compile cleanly in
 * a real WebGL context, and a chosen line's brightening ends and lets the frame loop stop.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(90_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')

/** Shader or WebGL trouble shows as console errors; collect them for the A1 page. */
function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return errors
}

test('the default /orrery/ keeps the classic lines', async ({ page }) => {
  await offlineSun(page)
  await page.goto('/orrery/')
  await expect(canvas(page)).toHaveAttribute('data-orrery-lines', 'classic', { timeout: 60_000 })
})

test('/?next=1 draws the A1 lines, compiles cleanly, and settles', async ({ page }) => {
  const errors = watchErrors(page)
  await offlineSun(page)
  await gotoPreview(page)
  await expect(canvas(page)).toHaveAttribute('data-orrery-lines', 'a1', { timeout: 60_000 })
  // The preview drifts at home (#279); a key press pauses it, and then the loop settles.
  await page.keyboard.press('Shift')
  await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', { timeout: 30_000 })
  expect(errors.filter((e) => /shader|program|WebGL|GLSL/i.test(e))).toEqual([])
})

test('choosing a planet in the preview brightens its line once, then the loop stops', async ({
  page,
}) => {
  const errors = watchErrors(page)
  await offlineSun(page)
  await gotoPreview(page)
  await expect(canvas(page)).toHaveAttribute('data-orrery-lines', 'a1', { timeout: 60_000 })
  await page.keyboard.press('Shift')
  await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', { timeout: 60_000 })
  await page.getByRole('button', { name: 'Saturn', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Saturn' }).first()).toBeVisible()
  // The ship flies in, then the arrival orbit runs (#279); a key press after arrival pauses it.
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 30_000 })
  await page.keyboard.press('Shift')
  // The camera flight and the 0.6 s brightening run, then nothing is left running: within
  // 20 s there is a 3 s window with only the clock's own once-a-second redraw (three ticks
  // and a boundary frame at most; a live loop draws about 180 in that time).
  const drawn = async () => Number(await canvas(page).getAttribute('data-orrery-draws'))
  await expect
    .poll(
      async () => {
        const before = await drawn()
        await page.waitForTimeout(3000)
        return (await drawn()) - before
      },
      { timeout: 30_000, intervals: [0] },
    )
    .toBeLessThanOrEqual(5)
  // The chosen planet's orbit brightened, once, and holds at full.
  await expect(canvas(page)).toHaveAttribute('data-orrery-line-brighten', '1.00')
  expect(errors.filter((e) => /shader|program|WebGL|GLSL/i.test(e))).toEqual([])
})

/**
 * Panning with an object focused (#259). The renderer kept the camera on the focus every
 * frame, so a pan was undone on the next frame, and closing the inspector didn't stop it.
 * A pan now lets go of the focus: the view stays where the pan left it.
 */
import { expect, type Page, test } from '@playwright/test'

import { openHome } from './homeOpen'
import { closePanel, waitForPanel } from './panelHelpers'
import { offlineSun } from './swpc'

test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})

test.use({ viewport: { width: 1440, height: 900 } })

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')

/** Where the focus is drawn, canvas px. */
async function focusX(page: Page): Promise<number> {
  const px = (await canvas(page).getAttribute('data-orrery-focus-px')) ?? 'none'
  return px === 'none' ? Number.NaN : Number(px.split(',')[0])
}

/**
 * Waits until `read()` gives the same value (within half a pixel) twice, 300 ms apart. At the home
 * the canvas kept reporting `data-orrery-animating` true for 15 s after the camera had arrived (the
 * first run of these tests, with the drift held by a key press, and without), so a camera that has
 * stopped is judged by where it draws things, not by that flag. Resolves to the settled value.
 */
async function stillValue(page: Page, read: () => Promise<number>): Promise<number> {
  let last = Number.NaN
  await expect
    .poll(
      async () => {
        const a = await read()
        await page.waitForTimeout(300)
        const b = await read()
        last = b
        return !Number.isNaN(a) && Math.abs(a - b) < 0.5
      },
      { timeout: 20_000 },
    )
    .toBe(true)
  return last
}

async function settle(page: Page) {
  await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
    timeout: 15_000,
  })
}

/** A right-drag across the stage's middle: OrbitControls' pan. */
async function pan(page: Page, dx: number) {
  const box = await canvas(page).boundingBox()
  if (!box) throw new Error('no canvas')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(x + dx, y, { steps: 10 })
  await page.mouse.up({ button: 'right' })
}

test('a pan moves the view off a focused planet, and it stays moved', async ({ page }) => {
  await openHome(page, '/#place=mars&tab=now', { controls: false })
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Mars', { timeout: 30_000 })
  // The panel opens once the flight has landed (#349); then the focus holds still where it is drawn.
  await waitForPanel(page)
  const before = await stillValue(page, () => focusX(page))
  await pan(page, 200)
  // Held for a moment: the follow used to pull it straight back.
  const after = await stillValue(page, () => focusX(page))
  expect(Math.abs(after - before)).toBeGreaterThan(100)
})

test('after closing the panel, a pan still moves the view', async ({ page }) => {
  await openHome(page, '/#place=mars&tab=now', { controls: false })
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Mars', { timeout: 30_000 })
  await closePanel(page)
  // Closing flies the camera back out to the home frame: let that finish. What a pan moves is the
  // Sun's label, which is drawn at home.
  const sun = page.getByRole('button', { name: 'Sun', exact: true }).first()
  await expect(sun).toBeVisible()
  const x = async () => (await sun.boundingBox())?.x ?? Number.NaN
  const before = await stillValue(page, x)
  await pan(page, -200)
  const after = await stillValue(page, x)
  expect(Math.abs(after - before)).toBeGreaterThan(100)
})

test('with reduced motion (no damping), a pan still moves the view', async ({ page }) => {
  // Without damping, OrbitControls applies the whole pan inside its own pointer handler,
  // before the frame loop runs: a check made only in the frame loop never saw it.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openHome(page, '/orrery/#focus=Mars')
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Mars', { timeout: 20_000 })
  await settle(page)
  const before = await focusX(page)
  await pan(page, 200)
  await settle(page)
  await page.waitForTimeout(500)
  const after = await focusX(page)
  expect(Math.abs(after - before)).toBeGreaterThan(100)
})

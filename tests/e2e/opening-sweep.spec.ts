/**
 * The redesign's opening (#280, ADR 0040): behind `?next=1` the page opens on a poster, then
 * plays the Voyager 1977-to-now sweep and settles on LIVE with the home drift. Tap, any key or
 * the visible Skip button cuts it; reduced motion has none; the poster lifts when the renderer is
 * ready or fails (a failure message is never under it). Default visitors see none of it.
 */
import { expect, type Page, test } from '@playwright/test'

import { orreryCanvas, serveOpeningCraft } from './openingPayload'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(120_000)

const poster = (page: Page) => page.locator('[data-next-poster]')
const hud = (page: Page) => page.locator('[data-opening-hud]')
const skipButton = (page: Page) => page.getByRole('button', { name: 'Skip opening' })

async function openPreview(page: Page) {
  await offlineSun(page)
  await serveOpeningCraft(page)
  await page.goto('/?next=1')
}

const running = (page: Page) =>
  expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'running', { timeout: 60_000 })

test('the sweep runs from 1977, names the flybys, settles on LIVE, then the home drift runs', async ({
  page,
}) => {
  await openPreview(page)
  await running(page)
  await expect(hud(page)).toBeVisible()
  // It starts in the 1970s and the counter climbs.
  const year = page.locator('[data-hud="year"]')
  await expect(year).toHaveText(/^19[78]\d$/, { timeout: 5000 })
  // The three trails draw out (3 of them, with points drawn), and the screen reader hears each
  // caption once, in a polite live region.
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-trails', /^3:[1-9]\d*$/, {
    timeout: 10_000,
  })
  const live = page.locator('[role="status"].visually-hidden')
  await expect(live).toHaveText(/Voyager 1 passes Jupiter/, { timeout: 8000 })
  // No drift runs under the sweep, and the page's own chrome keeps out of its way.
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drifting', 'false')
  await expect(page.locator('[data-orrery-page]')).toHaveAttribute('data-opening', '')
  await expect(page.getByLabel('Simulation time')).toBeHidden()
  // The flybys are named as it passes them.
  const caption = page.locator('[data-hud="caption-text"]')
  await expect(caption).toHaveText(/Voyager 1 passes Jupiter/, { timeout: 8000 })
  await expect(caption).toHaveText(/Voyager 2 passes Neptune/, { timeout: 15_000 })
  // It settles.
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'done', { timeout: 30_000 })
  await expect(hud(page)).toHaveCount(0)
  // The trails go with the sweep, and "Live" is announced.
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-trails', '0:0')
  await expect(live).toHaveText('Live')
  await expect(page.locator('[data-orrery-page]')).not.toHaveAttribute('data-opening', '')
  await expect(page.getByLabel('Simulation time')).toBeVisible()
  // Settled: the home drift starts only now.
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drifting', 'true', {
    timeout: 15_000,
  })
  // And the loop is not left running by the sweep: a key press holds the drift, and it stops.
  await page.keyboard.press('Shift')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
    timeout: 10_000,
  })
  await expect(poster(page)).toHaveCount(0)
})

test('the Skip button cuts straight to LIVE, and the drift then runs', async ({ page }) => {
  await openPreview(page)
  await running(page)
  await expect(skipButton(page)).toBeVisible()
  await skipButton(page).click()
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')
  await expect(hud(page)).toHaveCount(0)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-trails', '0:0')
  await expect(page.getByLabel('Simulation time')).toBeVisible()
  // The clock is back on the wall clock: the readout is within two minutes of now.
  const readout = page.getByLabel('Simulation time').locator('output')
  await expect
    .poll(
      async () => {
        const text = (await readout.textContent()) ?? ''
        const at = Date.parse(`${text.replace(' UTC', '').replace(' ', 'T')}:00Z`)
        return Math.abs(Date.now() - at)
      },
      { timeout: 5000 },
    )
    .toBeLessThan(120_000)
  // Focus went to the stage, not to the page body.
  await expect(page.locator('[data-orrery-page] [aria-label="Orrery"]')).toBeFocused()
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drifting', 'true', {
    timeout: 15_000,
  })
})

test('any key skips it', async ({ page }) => {
  await openPreview(page)
  await running(page)
  await page.keyboard.press('a')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')
  await expect(hud(page)).toHaveCount(0)
})

test('a tap skips it', async ({ page }) => {
  await openPreview(page)
  await running(page)
  await page.mouse.click(700, 300)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')
  await expect(hud(page)).toHaveCount(0)
})

test('Tab and modifier keys do not skip, so the Skip button can be reached', async ({ page }) => {
  await openPreview(page)
  await running(page)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Shift')
  await page.keyboard.press('Control')
  await page.waitForTimeout(1200)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'running')
  await skipButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')
})

test('reduced motion turned on mid-sweep cuts it, and the drift stays off', async ({ page }) => {
  await openPreview(page)
  await running(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')
  await expect(hud(page)).toHaveCount(0)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-trails', '0:0')
  // Reduced motion also switches the home drift off (#279), and the loop stops.
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drift', 'off')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
    timeout: 10_000,
  })
})

test('a key before it starts means it never plays', async ({ page }) => {
  await offlineSun(page)
  await serveOpeningCraft(page)
  // Hold the orrery's code back so the poster is up, and press a key under it.
  await page.route('**/assets/OrreryPage-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500))
    await route.continue()
  })
  await page.goto('/?next=1')
  await expect(poster(page)).toBeVisible()
  await page.keyboard.press('a')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped', {
    timeout: 60_000,
  })
  await expect(hud(page)).toHaveCount(0)
  await expect(poster(page)).toHaveCount(0)
})

test('reduced motion skips the sweep', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openPreview(page)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped', {
    timeout: 60_000,
  })
  await expect(hud(page)).toHaveCount(0)
  await expect(poster(page)).toHaveCount(0)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drift', 'off')
})

test.describe('with no sweep to play the poster does not wait for the craft data', () => {
  // The feed answers after 12 s: far later than the renderer is up.
  const SLOW_FEED_MS = 12_000

  test('reduced motion: it lifts at ready, before the feed answers', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await offlineSun(page)
    let answered = false
    await serveOpeningCraft(page, {
      delayMs: SLOW_FEED_MS,
      onAnswer: () => {
        answered = true
      },
    })
    await page.goto('/?next=1')
    // The renderer is up; the poster goes within moments of that, not when the feed answers (the
    // sweep's own wait for craft data is up to 8 s).
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
      timeout: 30_000,
    })
    await expect(poster(page)).toHaveCount(0, { timeout: 3000 })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')
    expect(answered).toBe(false)
  })

  test('a key under the poster: it lifts at ready, before the feed answers', async ({ page }) => {
    await offlineSun(page)
    let answered = false
    await serveOpeningCraft(page, {
      delayMs: SLOW_FEED_MS,
      onAnswer: () => {
        answered = true
      },
    })
    await page.goto('/?next=1')
    await expect(poster(page)).toBeVisible()
    await page.keyboard.press('a')
    // The renderer is up; the poster goes within moments of that, not when the feed answers (the
    // sweep's own wait for craft data is up to 8 s).
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
      timeout: 30_000,
    })
    await expect(poster(page)).toHaveCount(0, { timeout: 3000 })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')
    expect(answered).toBe(false)
  })
})

test('the poster covers the load and lifts when the renderer is ready', async ({ page }) => {
  await offlineSun(page)
  await serveOpeningCraft(page)
  await page.route('**/assets/OrreryPage-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500))
    await route.continue()
  })
  await page.goto('/?next=1')
  await expect(poster(page)).toBeVisible()
  await expect(poster(page)).toContainText('Observatory')
  await expect(orreryCanvas(page)).toHaveCount(0)
  // Ready: the sweep starts and the poster goes.
  await running(page)
  await expect(poster(page)).toHaveCount(0, { timeout: 5000 })
})

test.describe('the poster never covers a failure', () => {
  test('the orrery page throwing while it renders: the poster lifts at once', async ({ page }) => {
    await offlineSun(page)
    await serveOpeningCraft(page)
    // The page's chunk is replaced by one whose component throws when it renders.
    await page.route('**/assets/OrreryPage-*.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        body: 'export function OrreryPage() { throw new Error("test: render error") }',
      }),
    )
    await page.goto('/?next=1')
    await expect(page.getByText('Data unavailable')).toBeVisible({ timeout: 30_000 })
    await expect(poster(page)).toHaveCount(0, { timeout: 4000 })
    await expect(hud(page)).toHaveCount(0)
  })

  test('no WebGL: the poster lifts and the message can be read', async ({ page }) => {
    await page.addInitScript(() => {
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called back with the canvas as `this`
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null
        return (original as (...a: unknown[]) => unknown).call(this, type, ...rest)
      } as typeof original
    })
    await openPreview(page)
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute(
      'data-orrery-mode',
      'unavailable',
      { timeout: 60_000 },
    )
    const message = page.getByText(/needs WebGL/)
    await expect(message).toBeVisible()
    await expect(poster(page)).toHaveCount(0, { timeout: 5000 })
    await expect(hud(page)).toHaveCount(0)
    // Nothing of the opening is left on the page, so nothing sits over the message.
    await expect(page.locator('[data-next-poster], [data-opening-hud]')).toHaveCount(0)
  })

  test('a context lost mid-sweep: the sweep ends, the poster is gone, the notice shows', async ({
    page,
  }) => {
    await openPreview(page)
    await running(page)
    await orreryCanvas(page).evaluate((c) => {
      const gl = (c as HTMLCanvasElement).getContext('webgl2')
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    })
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute(
      'data-orrery-mode',
      'unavailable',
    )
    const notice = page.getByRole('status').filter({ hasText: /lost its graphics/ })
    await expect(notice).toBeVisible()
    await expect(hud(page)).toHaveCount(0)
    await expect(poster(page)).toHaveCount(0)
    await expect(page.locator('[data-next-poster], [data-opening-hud]')).toHaveCount(0)
    // A restart gives a fresh view straight at home: the opening is not played again.
    await page.getByRole('button', { name: 'Restart the 3D view' }).click()
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped', {
      timeout: 30_000,
    })
    await expect(hud(page)).toHaveCount(0)
  })
})

test.describe('default visitors see none of it', () => {
  test('/orrery/?next=0 has no sweep and no poster', async ({ page }) => {
    await offlineSun(page)
    await serveOpeningCraft(page)
    await page.goto('/orrery/?next=0')
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-lines', 'classic', {
      timeout: 60_000,
    })
    await expect(orreryCanvas(page)).not.toHaveAttribute('data-orrery-sweep', /.*/)
    await expect(page.locator('[data-orrery-page]')).not.toHaveAttribute('data-opening', /.*/)
    await expect(poster(page)).toHaveCount(0)
    await expect(hud(page)).toHaveCount(0)
  })

  test('default / has no poster, no readout and no sweep', async ({ page }) => {
    await offlineSun(page)
    await page.goto('/?next=0')
    await expect(page.locator('main').first()).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(poster(page)).toHaveCount(0)
    await expect(hud(page)).toHaveCount(0)
    await expect(page.locator('[data-orrery-sweep]')).toHaveCount(0)
    await expect(page.locator('[data-preview-home]')).toHaveCount(0)
  })
})

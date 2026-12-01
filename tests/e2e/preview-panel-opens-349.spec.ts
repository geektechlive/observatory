/**
 * The destination panel opens once the flight lands (#349): while the camera flies to a pick the
 * panel is not on screen (it used to open at the pick and say "Loading..." through the flight); when
 * the canvas says it has landed (`data-orrery-landed`) the panel is there. Esc and Back mid-flight
 * still return home and never show it; reduced motion and a pick that has already landed open at once.
 */
import { expect, type Page, test } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { serveMoons } from './moonPayload'
import { gotoPreview, orreryCanvas, serveOpeningCraft } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const panel = (page: Page) => page.locator('aside[data-destination]')
const landed = (page: Page) => orreryCanvas(page).getAttribute('data-orrery-landed')
const hash = (page: Page) => page.evaluate(() => window.location.hash)

async function openHome(page: Page) {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await gotoPreview(page)
}

async function pickEarth(page: Page) {
  await page.evaluate(() => {
    window.location.hash = '#place=earth'
  })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', {
    timeout: 60_000,
  })
}

for (const [name, width, height] of [
  ['1440 px', 1440, 900],
  ['390 px', 390, 844],
] as const) {
  test.describe(`the panel waits for the flight (${name})`, () => {
    test.use({ viewport: { width, height } })

    test('the panel is hidden through the flight to Earth and visible once it lands', async ({
      page,
    }) => {
      await openHome(page)
      await pickEarth(page)

      expect(await landed(page)).toBeNull()
      await expect(panel(page)).toBeHidden()

      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
        timeout: 60_000,
      })
      await expect(panel(page)).toBeVisible()
      await expect(panel(page).getByRole('heading', { name: 'Earth' })).toBeVisible()
    })

    test('Esc mid-flight returns home and the panel never shows', async ({ page }) => {
      await openHome(page)
      await pickEarth(page)
      expect(await landed(page)).toBeNull()
      await expect(panel(page)).toBeHidden()

      await page.keyboard.press('Escape')

      await expect.poll(() => hash(page)).toBe('')
      await expect(panel(page)).toHaveCount(0)
      expect(await landed(page)).toBeNull()
    })

    test('Back mid-flight returns home and the panel never shows', async ({ page }) => {
      await openHome(page)
      await pickEarth(page)
      await expect(panel(page)).toBeHidden()

      await page.goBack()

      await expect.poll(() => hash(page)).toBe('')
      await expect(panel(page)).toHaveCount(0)
    })
  })
}

test.describe('the body moves aside when the panel appears (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('no inset through the flight, then the view inset follows the panel, with no second flight', async ({
    page,
  }) => {
    await openHome(page)
    await pickEarth(page)
    expect(await landed(page)).toBeNull()
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-inset', /^0,/)

    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
      timeout: 60_000,
    })
    await expect(panel(page)).toBeVisible()

    await expect(orreryCanvas(page)).not.toHaveAttribute('data-orrery-inset', /^0,/)
    // The refit is no new pick: the landed mark stays through it.
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth')
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Earth')
  })
})

test.describe('the panel opens at once when there is nothing to wait for', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('reduced motion shows the panel at the pick', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openHome(page)

    await page.evaluate(() => {
      window.location.hash = '#place=earth'
    })

    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth')
  })

  test('picking the body that is already landed keeps the panel', async ({ page }) => {
    await openHome(page)
    await pickEarth(page)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
      timeout: 60_000,
    })
    await expect(panel(page)).toBeVisible()

    // The address names Earth again (the same pick, a reload of the place): no flight, no wait.
    await page.evaluate(() => {
      window.location.hash = '#place=earth&tab=now'
    })

    await expect(panel(page)).toBeVisible()
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth')
  })
})

test.describe('picks that arrive another way (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('a moon picked in Find opens its panel once the camera lands', async ({ page }) => {
    await offlineSun(page)
    await serveMoons(page)
    await gotoPreview(page, { craft: false })

    await page.getByRole('combobox', { name: /find/i }).fill('Io')
    await page.getByRole('option', { name: /^Io/ }).first().click()

    // The camera frames Io's planet; the mark still names the pick, so the panel is Io's.
    await expect(panel(page).getByRole('heading', { name: 'Io' })).toBeVisible({ timeout: 60_000 })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'naif:501')
  })

  test('a deep link to a planet opens its panel on a cold load', async ({ page }) => {
    await offlineSun(page)
    await serveEarthFeeds(page)
    await gotoPreview(page, { url: '/?next=1#place=jupiter&tab=now' })

    await expect(panel(page).getByRole('heading', { name: 'Jupiter' })).toBeVisible({
      timeout: 60_000,
    })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Jupiter')
  })

  test('a pick made while the renderer is still loading opens its panel', async ({ page }) => {
    await offlineSun(page)
    await serveEarthFeeds(page)
    await page.goto('/?next=1')
    await page.evaluate(() => {
      window.location.hash = '#place=mars'
    })

    await expect(panel(page).getByRole('heading', { name: 'Mars', exact: true })).toBeVisible({
      timeout: 60_000,
    })
  })

  test('a pick made in Find while the opening sweep runs ends it and flies once to the pick', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveEarthFeeds(page)
    await serveOpeningCraft(page)
    await page.goto('/?next=1')
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'running', {
      timeout: 60_000,
    })

    await page.getByRole('combobox', { name: /find/i }).fill('Mars')
    await page.getByRole('option', { name: /^Mars/ }).first().click()

    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', /^(skipped|done)$/, {
      timeout: 30_000,
    })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Mars', {
      timeout: 60_000,
    })
    await expect(panel(page).getByRole('heading', { name: 'Mars', exact: true })).toBeVisible({
      timeout: 60_000,
    })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Mars')
  })

  test('a context loss and restart does not re-fly to a pick flown long ago', async ({ page }) => {
    await openHome(page)
    await pickEarth(page)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
      timeout: 60_000,
    })
    await expect(panel(page)).toBeVisible()

    await orreryCanvas(page).evaluate((c) => {
      const gl = (c as HTMLCanvasElement).getContext('webgl2')
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    })
    await page.getByRole('button', { name: 'Restart the 3D view' }).click()
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
      timeout: 20_000,
    })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', /^(skipped|done)$/, {
      timeout: 30_000,
    })

    // The new renderer starts where a fresh one does; nothing flies it back to Earth.
    await expect(orreryCanvas(page)).not.toHaveAttribute('data-orrery-focus', 'Earth')
    await expect(orreryCanvas(page)).not.toHaveAttribute('data-orrery-landed', 'Earth')
  })

  test('a pick made in Find before the renderer exists is flown to once it loads', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveEarthFeeds(page)
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(/\/assets\/OrreryRenderer-[^/]*\.js/, async (route) => {
      await held
      await route.continue()
    })
    await page.goto('/?next=1')

    await page.getByRole('combobox', { name: /find/i }).fill('Mars')
    await page.getByRole('option', { name: /^Mars/ }).first().click()
    await expect(orreryCanvas(page)).toHaveCount(0)
    release()

    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Mars', {
      timeout: 60_000,
    })
    await expect(panel(page).getByRole('heading', { name: 'Mars', exact: true })).toBeVisible({
      timeout: 60_000,
    })
  })

  test('a pre-renderer pick with the opening craft loaded still ends on the pick, panel open', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveEarthFeeds(page)
    await serveOpeningCraft(page)
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(/\/assets\/OrreryRenderer-[^/]*\.js/, async (route) => {
      await held
      await route.continue()
    })
    await page.goto('/?next=1')

    await page.getByRole('combobox', { name: /find/i }).fill('Mars')
    await page.getByRole('option', { name: /^Mars/ }).first().click()
    release()

    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', /^(skipped|done)$/, {
      timeout: 60_000,
    })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Mars', {
      timeout: 60_000,
    })
    await expect(panel(page).getByRole('heading', { name: 'Mars', exact: true })).toBeVisible()
  })

  test('the panel is announced when it appears, and focus does not move', async ({ page }) => {
    await openHome(page)
    await pickEarth(page)
    const status = page.getByRole('status').filter({ hasText: /Earth/ })
    await expect(status).toHaveCount(0)

    await expect(panel(page)).toBeVisible({ timeout: 60_000 })

    await expect(status).toHaveText(/Earth/)
    await expect(panel(page).getByRole('heading', { name: 'Earth' })).not.toBeFocused()
  })
})
